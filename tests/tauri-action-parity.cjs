const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const electronMain = fs.readFileSync(path.join(root, 'electron/main.cjs'), 'utf8');
const tauriRust = fs.readFileSync(path.join(root, 'src-tauri/src/lib.rs'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const bridgeSource = fs.readFileSync(path.join(root, 'src/tauri-bridge.ts'), 'utf8');
const bootSource = fs.readFileSync(path.join(root, 'src/boot.ts'), 'utf8');
const indexSource = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const windowBarSource = fs.readFileSync(path.join(root, 'src/WindowBar.tsx'), 'utf8');
const tauriConfig = JSON.parse(fs.readFileSync(path.join(root, 'src-tauri/tauri.conf.json'), 'utf8'));
const tauriCapabilities = JSON.parse(fs.readFileSync(path.join(root, 'src-tauri/capabilities/default.json'), 'utf8'));

function frontendFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return frontendFiles(file);
    return /\.(?:tsx?|jsx?)$/.test(entry.name) ? [file] : [];
  });
}

function electronCommandCases() {
  const start = electronMain.indexOf("ipcMain.handle('talk:command'");
  assert.notEqual(start, -1, 'No se encontró el dispatcher Electron de referencia');
  const source = electronMain.slice(start);
  return [...source.matchAll(/case\s+['"]([^'"]+)['"]\s*:/g)].map(match => match[1]);
}

test('cada acción literal invocada por la interfaz tiene una ruta Tauri', () => {
  const actions = new Set();
  for (const file of frontendFiles(path.join(root, 'src'))) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/(?:call|invoke)(?:<[^>]+>)?\(\s*['"]([^'"]+)['"]/g)) {
      actions.add(match[1]);
    }
  }
  assert.ok(actions.size > 0, 'No se detectaron acciones del frontend');
  const missing = [...actions].filter(action => !tauriRust.includes(`"${action}"`));
  assert.deepEqual(missing, [], `Acciones frontend sin rama Tauri: ${missing.join(', ')}`);
});

test('la ventana muestra splash con controles y ejecuta acciones nativas sin animación personalizada', () => {
  assert.equal(tauriConfig.app.windows[0].visible, false);
  assert.equal(tauriConfig.app.windows[0].shadow, false);
  assert.match(indexSource, /rel="preload"[^>]+PaytoneOne-Regular\.ttf/);
  for (const action of ['close', 'minimize', 'maximize']) {
    assert.match(indexSource, new RegExp(`data-window-action="${action}"`));
    assert.match(bootSource, new RegExp(`window:${action}`));
  }
  assert.match(bootSource, /getCurrentWindow\(\)\.show\(\)/);
  assert.match(bootSource, /current\.close\(\)/);
  assert.match(bootSource, /current\.minimize\(\)/);
  assert.match(bootSource, /current\.toggleMaximize\(\)/);
  assert.doesNotMatch(bootSource, /tauriInvoke\('dispatch'/);
  assert.match(windowBarSource, /data-tauri-drag-region/);
  assert.ok(tauriCapabilities.permissions.includes('core:window:allow-show'));
  assert.match(tauriRust, /"window:minimize"\s*=>\s*\{\s*window\.minimize\(\)/);
  assert.match(tauriRust, /"window:maximize"\s*=>\s*\{[\s\S]*?window\.unmaximize\(\)[\s\S]*?window\.maximize\(\)/);
  assert.doesNotMatch(bootSource, /window-animation|window-entering|window-minimizing|window-maximizing/);
  assert.doesNotMatch(tauriRust, /talk:window-animation|AUX_CLOSE_PENDING/);
  assert.doesNotMatch(indexSource, /boot-window-open|boot-window-minimize/);
});

test('la ventana principal aplica esquinas nativas redondeadas en Windows y las quita al maximizar', () => {
  assert.match(tauriRust, /CreateRoundRectRgn/);
  assert.match(tauriRust, /SetWindowRgn/);
  assert.match(tauriRust, /window\.is_maximized\(\)/);
  assert.match(tauriRust, /WindowEvent::Resized/);
});

test('el estado conectado depende de un proceso Pi vivo, no de respuestas antiguas', () => {
  assert.match(tauriRust, /\.any\(\|\(_,\s*agent_id,\s*_\)\|\s*agent_id\s*==\s*chat_id\)/);
  assert.match(tauriRust, /let connected:\s*HashSet<String>\s*=\s*processes\s*\.values\(\)\s*\.map\(\|\(_,\s*agent_id,\s*_\)\|\s*agent_id\.clone\(\)\)/);
  assert.match(appSource, /function agentIsAvailable\(chat:Chat,idleSince:Record<string,number>,now:number\)\{return chat\.connected\|\|!!idleSince\[chat\.id\]&&now-idleSince\[chat\.id\]<AGENT_AVAILABLE_GRACE_MS;\}/);
  assert.match(appSource, /chat\.activity==='Conectando con Pi'/);
  assert.match(appSource, /connected\?:boolean;activity:string/);
  assert.match(tauriRust, /"Conectando con Pi"/);
  assert.match(appSource, /const canMessage=conversationGroup\?conversationGroup\.memberIds\.length>0:!!conversationSelected;/);
  assert.doesNotMatch(appSource, /AGENT_ONLINE_GRACE_MS/);
});

test('los badges de estado ocupado mantienen loaders cuadrados y anillos centrados', () => {
  const styles = fs.readFileSync(path.join(root, 'src/project-section-collapse.css'), 'utf8');
  assert.match(styles, /\.dm-contact \.dm-avatar i\{[^}]*width:16px;height:16px;aspect-ratio:1\/1;display:grid;place-items:center;padding:2px/);
  assert.match(styles, /\.dm-contact \.dm-avatar i\.busy::after\{[^}]*width:6px;height:6px;aspect-ratio:1\/1;border:1\.5px solid/);
  const sidebarStyles = fs.readFileSync(path.join(root, 'src/git-panel.css'), 'utf8');
  assert.match(sidebarStyles, /\.dm-activity-process-badge\{[^}]*width:15px;height:15px;min-width:15px;aspect-ratio:1\/1;display:grid;place-items:center;padding:2px/);
  assert.match(sidebarStyles, /\.dm-activity-process-badge::after\{[^}]*width:5px;height:5px;aspect-ratio:1\/1/);
  assert.match(styles, /\.dm-project-mini-avatar>i\.busy\{[^}]*width:12px;height:12px/);
  assert.match(styles, /\.dm-project-mini-avatar>i\.busy::after\{[^}]*width:6px;height:6px;border:1\.5px solid/);
});

test('la cola local despacha prompts en paralelo para conversaciones con agentes libres', () => {
  assert.match(appSource, /promptRunner=useRef\(new Set<string>\(\)\)/);
  assert.match(appSource, /for\(const item of localPromptQueue\).*promptRunner\.current\.has\(item\.conversationId\)/);
  assert.match(appSource, /promptRunner\.current\.add\(item\.conversationId\)/);
});

test('la página bloquea el menú contextual nativo y los isotipos no son arrastrables', () => {
  const discovery = fs.readFileSync(path.join(root, 'src/DiscoveryDashboard.tsx'), 'utf8');
  const files = fs.readFileSync(path.join(root, 'src/FilesWorkspace.tsx'), 'utf8');
  const git = fs.readFileSync(path.join(root, 'src/GitSourcePanel.tsx'), 'utf8');
  assert.match(appSource, /document\.addEventListener\('contextmenu',preventNativeContextMenu,true\)/);
  assert.match(appSource, /const preventNativeContextMenu=\(event:MouseEvent\)=>event\.preventDefault\(\)/);
  assert.match(appSource, /className="dm-logo"[^>]*draggable=\{false\}/);
  assert.match(discovery, /src=\{appLogo\}[^>]*draggable=\{false\}/);
  assert.match(files, /src=\{piIsotype\}[^>]*draggable=\{false\}/);
  assert.match(git, /src=\{piIsotype\}[^>]*draggable=\{false\}/);
});

test('el nombre del proyecto en el explorador maneja rutas Windows extendidas sin tooltip', () => {
  const files = fs.readFileSync(path.join(root, 'src/FilesWorkspace.tsx'), 'utf8');
  assert.match(files, /path\.startsWith\(.+\?path\.slice\(4\)/);
  assert.doesNotMatch(files, /className="files-project-name" title=\{project\}/);
  assert.match(files, /className="files-project-name"><FolderOpen/);
});

test('el explorador muestra skeletons de filas al cargar el árbol de archivos', () => {
  const files = fs.readFileSync(path.join(root, 'src/FilesWorkspace.tsx'), 'utf8');
  const styles = fs.readFileSync(path.join(root, 'src/files-workspace.css'), 'utf8');
  assert.match(files, /import piIsotype from '\.\/assets\/isotipo-pi-chat\.svg'/);
  assert.match(files, /useLayoutEffect\(\(\)=>\{treeRef\.current=\{\};setTree\(\{\}\);setExpanded\(\{\}\);if\(chatId&&project\)void refresh\('\'\);\},\[chatId,project,refresh\]\)/);
  assert.match(files, /listing&&!Object\.prototype\.hasOwnProperty\.call\(tree,''\)/);
  assert.match(files, /className="files-tree-skeleton" role="status" aria-label="Cargando archivos"/);
  assert.match(files, /files-tree-skeleton-row depth-\$\{index%4\}/);
  assert.match(files, /files-tree-skeleton-label">Cargando archivos…/);
  assert.match(files, /className="files-explorer files-explorer-empty"/);
  assert.match(files, /className="files-options-trigger"[^>]*disabled/);
  assert.match(files, /className="files-project-name files-project-name-skeleton"/);
  assert.match(files, /className="files-tree-skeleton files-empty-skeleton" aria-hidden="true"/);
  assert.doesNotMatch(files, /Sin proyecto asignado/);
  assert.match(files, /files-editor-placeholder"><img className="files-editor-brand" src=\{piIsotype\}[^>]*><strong>Elige un proyecto para explorar archivos/);
  assert.match(styles, /\.files-tree-skeleton-row\{[^}]*height:26px[^}]*display:flex/);
  assert.match(styles, /\.files-tree-skeleton-row i\{[^}]*animation:files-tree-skeleton-shimmer/);
  assert.match(styles, /\.files-project-name-skeleton>i\{[^}]*border-radius:999px/);
  assert.match(styles, /\.files-explorer-empty \.files-tree-skeleton-row i\.name\{[^}]*border-radius:999px\}/);
  assert.match(styles, /\.files-active\.files-git-open \.files-explorer\{display:none\}/);
  assert.match(styles, /\.files-tree-loading-art\{[^}]*width:88px[^}]*animation:files-tree-loader-bounce/);
  assert.match(styles, /@keyframes files-tree-loader-bounce[\s\S]*translateY\(-12px\)/);
  assert.match(styles, /prefers-reduced-motion:reduce\)\{\.files-tree-loading-art\{animation:none\}\}/);
});

test('las voces del programa quedan fijadas en Edge Neural y se quita el selector', () => {
  const rust = fs.readFileSync(path.join(root, 'src-tauri/src/lib.rs'), 'utf8');
  assert.match(appSource, /voiceEngine:'edge'/);
  assert.doesNotMatch(appSource, /id="voice-engine"|changeEngine\(/);
  assert.match(rust, /"voiceEngine":"edge"/);
  assert.match(rust, /loaded\["voiceEngine"\]=json!\("edge"\)/);
  assert.match(rust, /normalized\["voiceEngine"\] = json!\("edge"\)/);
});

test('Inicio actualiza las recomendaciones al arrancar y las ordena por fecha', () => {
  const dashboard = fs.readFileSync(path.join(root, 'src/DiscoveryDashboard.tsx'), 'utf8');
  assert.match(dashboard, /fetchItems\(interests,'refresh'\)/);
  assert.match(dashboard, /const orderedItems=\[\.\.\.items\]\.sort\(\(a,b\)=>\(b\.publishedAt\|\|0\)-\(a\.publishedAt\|\|0\)\)/);
  assert.match(dashboard, /orderedItems\.map\(\(item,index\)=>/);
});

test('elige un modelo real del primer proveedor vinculado si no hay preferencia guardada', () => {
  assert.match(appSource, /if\(status\.modelPreference\|\|initialModelSelectionInFlight\.current\)return/);
  assert.match(appSource, /providerAuth\.find\(item=>item\.status==='ready'\)/);
  assert.match(appSource, /modelPreference',\{model:`\$\{firstModel\.provider\}\/\$\{firstModel\.id\}`\}/);
});

test('Detalles muestra skeletons en vez de datos inventados si no hay agente seleccionado', () => {
  const styles = fs.readFileSync(path.join(root, 'src/dm.css'), 'utf8');
  assert.match(appSource, /!selected&&!group\?<div className="dm-details-skeleton"/);
  assert.match(appSource, /dm-details-skeleton-profile/);
  assert.match(styles, /\.dm-details-skeleton\{[^}]*display:flex/);
  assert.match(styles, /prefers-reduced-motion:reduce\)\{\.dm-details-skeleton i\{animation:none\}\}/);
});

test('el botón + del sidebar mantiene estilo ghost también al pasar el cursor', () => {
  const styles = fs.readFileSync(path.join(root, 'src/multi-agent.css'), 'utf8');
  assert.match(styles, /\.dm-add-chat:hover:not\(:disabled\)\{background:transparent;color:#e6d3fc\}/);
  assert.match(styles, /\.dm-add-chat\.is-empty:hover:not\(:disabled\)\{background:transparent;color:#e6d3fc\}/);
  assert.match(styles, /\.dm-add-chat\.is-empty::before\{[^}]*inset:0;width:17px;height:17px;margin:auto;[^}]*transform:scale/);
  assert.match(styles, /100%\{opacity:0;transform:scale\(2\.6\)\}/);
});

test('el chat sin agentes conserva el mensaje y muestra skeletons en cabecera y compositor', () => {
  const styles = fs.readFileSync(path.join(root, 'src/dm.css'), 'utf8');
  assert.match(appSource, /<header className=\{`dm-header \$\{!nativeStatusReady\|\|status\.chats\.length===0\?'is-loading':''\}`\}/);
  assert.match(appSource, /dm-chat-header-skeleton/);
  assert.match(appSource, /dm-composer-empty-skeleton/);
  assert.match(styles, /\.dm-conversation\.no-agents>\*:not\(\.dm-no-agent-placeholder\):not\(\.dm-composer-empty-skeleton\)/);
  assert.match(appSource, /Crea un agente para empezar/);
  assert.match(appSource, /className="dm-no-agent-create" onClick=\{\(\)=>void newChat\(\)\}/);
  assert.match(appSource, /className=\{`dm-composer \$\{queuedPrompts\.length\?'has-queue':''\} \$\{!nativeStatusReady\?'is-loading':''\}`\}/);
  assert.match(styles, /\.dm-no-agent-placeholder\{[^}]*justify-content:center/);
});

test('el loader inicial de Git reutiliza el isotipo con mensaje propio', () => {
  const gitPanel = fs.readFileSync(path.join(root, 'src/GitSourcePanel.tsx'), 'utf8');
  assert.match(gitPanel, /import piIsotype from '\.\/assets\/isotipo-pi-chat\.svg'/);
  assert.match(gitPanel, /git-status-loading files-tree-loading-state[\s\S]*files-tree-loading-art[\s\S]*Cargando repositorio…/);
});

test('el puente Tauri libera suscripciones tardías al desmontar componentes', () => {
  assert.match(bridgeSource, /listeners\.get\(name\) !== created \|\| !created\.callbacks\.size/);
  assert.match(bridgeSource, /stop\(\);\s*return;/);
  assert.match(bridgeSource, /active\.unlisten\?\.\(\)/);
  assert.match(bridgeSource, /\.catch\(error =>/);
});

test('las terminales Tauri tienen permisos, refrescan snapshots y controlan su propia ventana', () => {
  const projectTerminal = fs.readFileSync(path.join(root, 'src/ProjectTerminal.tsx'), 'utf8');
  assert.ok(tauriCapabilities.windows.includes('project-terminal-*'));
  assert.ok(tauriCapabilities.windows.includes('agent-terminal-*'));
  assert.match(projectTerminal, /setInterval\(\(\)=>void refresh\(\),5000\)/);
  assert.match(windowBarSource, /getCurrentWindow\(\)/);
  assert.match(windowBarSource, /current\.close\(\)/);
});

test('reintentar un prompt libera el lock global durante la espera del proceso Pi', () => {
  const start = tauriRust.indexOf('"retryPrompt" => {');
  const end = tauriRust.indexOf('"synthesizeMessage" => {', start);
  assert.notEqual(start, -1);
  const retry = tauriRust.slice(start, end);
  assert.ok(retry.indexOf('drop(state);') < retry.indexOf('run_pi('));
  assert.ok(retry.indexOf('run_pi(') < retry.indexOf('let mut state = app_state'));
});

test('las tareas de fondo dejan respirar el chat y acotan trabajo de archivos/recursos', () => {
  const files = fs.readFileSync(path.join(root, 'src/FilesWorkspace.tsx'), 'utf8');
  assert.match(files, /length:Math\.min\(3,paths\.length\)/);
  assert.match(files, /setInterval\(\(\)=>void sync\(\),10000\)/);
  assert.match(appSource, /if\(!active\|\|!expanded\)return/);
  assert.match(appSource, /window\.setInterval\(update,10000\)/);
  const avatarStart = tauriRust.indexOf('"chooseAgentAvatar" => {');
  const avatarEnd = tauriRust.indexOf('"getInterfaceScale" => {', avatarStart);
  const avatarAction = tauriRust.slice(avatarStart, avatarEnd);
  assert.ok(avatarAction.indexOf('drop(state);') < avatarAction.indexOf('fetch_agent_avatar('));
});

test('el gestor Tauri observa cambios CSS externos sin reescribir índice en lecturas normales', () => {
  assert.match(tauriRust, /notify::recommended_watcher/);
  assert.match(tauriRust, /app\s*\.emit\("talk:themes-changed",\s*themes\)/);
  const start = tauriRust.indexOf('fn list_themes(');
  const end = tauriRust.indexOf('fn import_theme(', start);
  assert.notEqual(start, -1);
  assert.match(tauriRust.slice(start, end), /entries\s*!=\s*original_entries/);
});

test('el cierre con Pi ocupado pide confirmación y no retiene el bloqueo de datos', () => {
  const close = tauriRust.indexOf('"window:close" =>');
  const confirm = tauriRust.indexOf('"window:confirm-close" =>');
  assert.notEqual(close, -1);
  assert.notEqual(confirm, -1);
  assert.match(tauriRust.slice(close, confirm), /drop\(state\);\s*window\.close\(/);
  assert.match(tauriRust.slice(confirm, tauriRust.indexOf('"window:cancel-close" =>')), /ALLOW_MAIN_CLOSE\.store\(true/);
  assert.match(tauriRust, /api\.prevent_close\(\)[\s\S]*window\.emit\("talk:confirm-close"/);
  assert.match(tauriRust, /"window:confirm-close"\s*=>\s*\{[\s\S]*?ALLOW_MAIN_CLOSE\.store\(true/);
});

test('el dock refleja el silencio de voces y enfoca TalkToPi al invitar', () => {
  assert.match(tauriRust, /"selfDeafened":profile\["selfDeafened"\]/);
  const start = tauriRust.indexOf('"callDockOpenInvite" =>');
  assert.notEqual(start, -1, 'Falta la acción de invitar desde el dock');
  const invite = tauriRust.slice(start, tauriRust.indexOf('"callDockCaptureScreen" =>', start));
  assert.match(invite, /main\.show\(\)[\s\S]*main\.unminimize\(\)[\s\S]*main\.set_focus\(\)/);
});

test('el sidebar Git anima su salida y entrada respetando movimiento reducido', () => {
  const styles = fs.readFileSync(path.join(root, 'src/files-workspace.css'), 'utf8');
  assert.match(appSource, /leavingGit=activityView==='git'\|\|\(activityView==='files'&&filesGitOpen\)/);
  assert.match(appSource, /function navigateActivityView\(view:typeof activityView\)[\s\S]*if\(showingGit\)animateSidebarSwap\(update\)/);
  assert.match(appSource, /onClick=\{\(\)=>navigateActivityView\('agents'\)\}/);
  assert.match(appSource, /onClick=\{\(\)=>navigateActivityView\('dashboard'\)\}/);
  assert.match(appSource, /setSidebarContentExiting\(true\)[\s\S]*210\);/);
  assert.match(appSource, /sidebarContentExiting\?'sidebar-content-exiting':''/);
  assert.match(styles, /\.sidebar-content-exiting \.git-source-panel\{animation:sidebar-content-exit 210ms/);
  assert.match(styles, /@keyframes sidebar-content-enter\{from\{opacity:0;transform:translate3d\(9px,0,0\) scale\(\.99\)\}/);
  assert.match(styles, /@keyframes sidebar-content-exit\{to\{opacity:0;transform:translate3d\(-9px,0,0\) scale\(\.99\)\}/);
  assert.match(styles, /sidebar-content-exiting \.git-source-panel\{pointer-events:auto\}/);
});

test('el sidebar Git adelanta su módulo y consulta estado con operaciones concurrentes', () => {
  const start = tauriRust.indexOf('fn git_status(');
  const end = tauriRust.indexOf('fn parse_git_commit(', start);
  const gitStatus = tauriRust.slice(start, end);
  assert.match(gitStatus, /std::thread::scope/);
  assert.equal((gitStatus.match(/\.spawn\(/g) || []).length, 7);
  assert.match(appSource, /loadGitSourcePanel\(\)\.catch\(\(\)=>\{\}\)/);
  assert.match(appSource, /Abriendo control de código/);
  const panel = fs.readFileSync(path.join(root, 'src/GitSourcePanel.tsx'), 'utf8');
  assert.match(panel, /Cargando repositorio…/);
  assert.doesNotMatch(panel, /git-skeleton/);
  assert.match(panel, /requestInFlight/);
  assert.match(panel, /setInterval\(sync,8000\)/);
  const dispatchStart = tauriRust.indexOf('fn git_dispatch(');
  const pendingStart = tauriRust.indexOf('if action == "gitPendingCount" {\n        let raw', dispatchStart);
  const pendingEnd = tauriRust.indexOf('if action == "gitDiff" {', pendingStart);
  assert.doesNotMatch(tauriRust.slice(pendingStart, pendingEnd), /git_status\(/);
});

test('historial Git se carga por separado del estado ligero del sidebar', () => {
  assert.match(tauriRust, /\|\s*"gitHistory"\s*=>\s*\{\s*let snapshot = state\.clone\(\);\s*drop\(state\);\s*git_dispatch/);
  assert.match(tauriRust, /if action == "gitHistory"\s*\{\s*return git_history\(app, &root, data\["offset"\]\.as_u64\(\)\.unwrap_or\(0\)\);/);
  assert.match(tauriRust, /"history":Vec::<Value>::new\(\)/);
  const gitPanel = fs.readFileSync(path.join(root, 'src/GitSourcePanel.tsx'), 'utf8');
  assert.match(gitPanel, /invoke\('gitHistory'/);
  assert.match(gitPanel, /status\?\.available/);
});

test('Git remoto y dock tienen rutas Tauri activas y validadas', () => {
  assert.match(tauriRust, /"checkoutRemote"\s*=>/);
  assert.match(tauriRust, /"callDockResize"\s*=>/);
  assert.match(tauriRust, /set_size\(tauri::LogicalSize::new\(width, height\)\)/);
  assert.match(tauriRust, /"electron:dev"/);
  assert.match(tauriRust, /"go\.mod"/);
  assert.match(tauriRust, /"installing"/);
  assert.match(tauriRust, /local_server_url/);
  assert.match(tauriRust, /project_error_counts/);
  assert.match(tauriRust, /"sha256:"/);
  assert.match(tauriRust, /set_overlay_icon/);
  assert.match(tauriRust, /unread_badge_image/);
  assert.match(tauriRust, /RunEvent::Reopen/);
});

test('restaurar una copia protege chats activos y normaliza datos compatibles', () => {
  const start = tauriRust.indexOf('"importDataBackup" =>');
  const end = tauriRust.indexOf('\n        "gitHubStatus" =>', start);
  const restore = tauriRust.slice(start, end);
  assert.match(restore, /ensure_data_import_allowed\(&app_state\)/);
  assert.match(restore, /normalize_imported_state/);
  assert.match(restore, /save\(&app, &imported\)/);
  assert.match(tauriRust, /fn ensure_data_import_allowed/);
  assert.match(tauriRust, /fn normalize_imported_state/);
});

test('la llamada expone problemas del worker de micrófono y el estado de preparación', () => {
  const callStart = tauriRust.slice(tauriRust.indexOf('fn call_start('), tauriRust.indexOf('\n#[tauri::command]', tauriRust.indexOf('fn call_start(')));
  assert.match(callStart, /event\["type"\] == "warning"/);
  assert.match(callStart, /talk:diagnostic/);
  assert.match(callStart, /child\.wait\(\)/);
  assert.match(appSource, /workerReady=\{status\.workerReady\} callError=\{status\.error\}/);
  assert.match(fs.readFileSync(path.join(root, 'src/CallStage.tsx'), 'utf8'), /!workerReady\?\(activity\|\|'Preparando micrófono…'\)/);
});

test('el estado nativo entrega al sidebar el último mensaje y emisor como en Electron', () => {
  const start = tauriRust.indexOf('fn status(state: &Value)');
  const end = tauriRust.indexOf('\nfn save(', start);
  const status = tauriRust.slice(start, end);
  assert.match(status, /"lastMessage":last\["text"\]\.as_str\(\)\.unwrap_or\(""\)/);
  assert.match(status, /"lastMessageSender":sender/);
  assert.doesNotMatch(status, /"lastMessage":""/);
  assert.match(appSource, /previewSender=m\.who==='you'\?'Tú'/);
  assert.match(appSource, /<SidebarMessagePreview text=\{chat\.lastMessage\}/);
});

test('los historiales de agentes se precargan en segundo plano y no se presentan como chats vacíos', () => {
  assert.match(appSource, /historyIdsKey/);
  assert.match(appSource, /Math\.min\(agentsVisible\?4:2,ids\.length\)/);
  assert.match(appSource, /agentsVisible\?0:350/);
  assert.match(appSource, /className="files-tree-loading-art" src=\{piIsotype\}/);
  assert.match(appSource, /Recuperando el historial guardado/);
  assert.match(appSource, /Tus conversaciones siguen guardadas/);
  assert.match(appSource, /dm-history-loading/);
  assert.match(appSource, /is-loading-history/);
  const dmCss = fs.readFileSync(path.join(root, 'src/dm.css'), 'utf8');
  assert.match(dmCss, /\.dm-messages\.is-loading-history\{display:flex;flex-direction:column\}/);
  const filesCss = fs.readFileSync(path.join(root, 'src/files-workspace.css'), 'utf8');
  assert.match(filesCss, /\.files-tree-loading-art\{[^}]*animation:files-tree-loader-bounce/);
});

test('el control del servidor cambia a detener y conserva la apertura independiente de terminal', () => {
  assert.match(appSource, /running\?<Square size=\{14\} fill="currentColor"\/>/);
  assert.match(appSource, /running\?'Detener proyecto':'Iniciar proyecto'/);
  assert.match(appSource, /call<Status>\('stopProjectServer'/);
  assert.match(appSource, /setStatus\(normalizeStatus\(updated,initial\)\)/);
  assert.match(appSource, /dm-project-terminal-open/);
});

test('la disponibilidad visual expira en cinco minutos sin alterar el estado real del proceso Pi', () => {
  assert.match(appSource, /AGENT_AVAILABLE_GRACE_MS=5\*60\*1000/);
  assert.match(appSource, /talktopi-agent-idle-since/);
  assert.match(appSource, /'Disponible':'Ausente'/);
  assert.match(appSource, /setTimeout\(\(\)=>setAgentStatusClock\(Date\.now\(\)\),Math\.max\(0,nextExpiry-now\)\)/);
  assert.match(tauriRust, /\.any\(\|\(_, agent_id, _\)\| agent_id == chat_id\)/);
});

test('el menú contextual puede sintetizar y reproducir mensajes con la voz asignada al agente', () => {
  assert.match(appSource, /Escuchar mensaje/);
  assert.match(appSource, /Volume2 size=\{15\}/);
  assert.match(appSource, /synthesizeMessage/);
  assert.match(tauriRust, /"synthesizeMessage"\s*=>/);
  assert.match(tauriRust, /synthesize_call_audios\(&app, &chat, &chunks\)/);
});

test('asignar proyecto conserva el selector elegido y aplica a uno o todos los agentes', () => {
  const prepare = tauriRust.slice(tauriRust.indexOf('"prepareProjectAssignment" =>'), tauriRust.indexOf('"assignProject" =>'));
  const assign = tauriRust.slice(tauriRust.indexOf('"assignProject" =>'), tauriRust.indexOf('\n        _ => Err(format!(', tauriRust.indexOf('"assignProject" =>')));
  assert.match(prepare, /blocking_pick_folder/);
  assert.match(prepare, /"project":folder\.to_string_lossy\(\)/);
  assert.match(assign, /data\["project"\]/);
  assert.match(assign, /data\["allAgents"\]/);
  assert.match(assign, /detect_project_launch_command/);
  assert.match(assign, /installCommand/);
  assert.match(assign, /validate_project_assignment/);
});

test('las imágenes adjuntas permanecen disponibles hasta que Pi termine de leerlas', () => {
  const start = tauriRust.indexOf('fn run_pi(');
  assert.ok(start >= 0);
  const end = tauriRust.indexOf('\nfn data_path(', start);
  const prompt = tauriRust.slice(start, end);
  const spawn = prompt.indexOf('.spawn();');
  const wait = prompt.indexOf('child.wait()');
  const cleanup = prompt.indexOf('for path in image_paths {');
  assert.ok(spawn >= 0 && wait > spawn && cleanup > wait);
});

test('el visor Tauri descarga imágenes remotas para copiarlas al portapapeles', () => {
  const start = tauriRust.indexOf('fn viewer_image_bytes(');
  const end = tauriRust.indexOf('\nfn uuid()', start);
  const helper = tauriRust.slice(start, end);
  assert.match(helper, /client\s*\.get\(source\)/);
  assert.match(helper, /CONTENT_TYPE[\s\S]*starts_with\("image\/"\)/);
  assert.match(helper, /20_000_000/);
});

test('Python embebido expone setuptools al backend de Moonshine pese a ignorar PYTHONPATH', () => {
  const start = tauriRust.indexOf('fn setup_whisper_runtime(');
  const setup = tauriRust.slice(start, tauriRust.indexOf('\n}', start));
  const sitecustomize = fs.readFileSync(path.join(root, 'runtime-assets/win/python/Lib/site-packages/sitecustomize.py'), 'utf8');
  assert.match(tauriRust, /TALKTOPI_PYTHON_PACKAGES/);
  assert.match(sitecustomize, /sys\.path\.insert\(0, _packages\)/);
  assert.match(setup, /args\(\["setuptools", "wheel", "packaging"\]\)/);
  assert.match(setup, /--no-build-isolation/);
  assert.match(setup, /"--target"/);
});

test('las acciones Electron no portadas literalmente tienen una sustitución documentada', () => {
  const cases = new Set(electronCommandCases());
  const rustActions = new Set([...tauriRust.matchAll(/"([A-Za-z][A-Za-z0-9]+)"\s*(?:=>|\|)/g)].map(match => match[1]));
  const migratedElsewhere = new Map([
    ['cancelQueuedPrompt', () => appSource.includes('function cancelPrompt(') && appSource.includes('replacePromptQueue(')],
    ['chooseProject', () => rustActions.has('prepareProjectAssignment') && rustActions.has('assignProject')],
    ['mute', () => rustActions.has('toggleMute')],
    ['quitForAppUpdate', () => rustActions.has('downloadAppUpdate')],
    // Electron's legacy action only returned status; Moonshine is selected by language now.
    ['whisperModel', () => rustActions.has('status') && !appSource.includes("call('whisperModel'")],
  ]);
  const nativeWindowApi = action => action.startsWith('window:');
  const missing = [...cases].filter(action => {
    if (rustActions.has(action) || nativeWindowApi(action)) return false;
    const migrated = migratedElsewhere.get(action);
    return !migrated || !migrated();
  });
  assert.deepEqual(missing, [], `Acciones Electron sin equivalente Tauri: ${missing.join(', ')}`);
});
