const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { AsyncLocalStorage } = require('node:async_hooks');
const { promisify } = require('node:util');
const run=promisify(execFile);
const gitChildTracker=new AsyncLocalStorage();
function withGitChildTracker(tracker,action){return gitChildTracker.run(tracker,action);}
function trackGitChild(child){try{gitChildTracker.getStore()?.(child,'git');}catch(error){console.warn('No se pudo registrar el proceso Git:',error);}}

function gitRuntime(){
  if(process.env.TALKTOPI_GIT_PATH)return {command:process.env.TALKTOPI_GIT_PATH,env:process.env};
  const bundled=process.resourcesPath&&path.join(process.resourcesPath,'runtime','git','cmd','git.exe');
  if(bundled&&fs.existsSync(bundled)){
    const root=path.dirname(path.dirname(bundled));
    const platform=fs.existsSync(path.join(root,'ucrt64','libexec','git-core','git-remote-https.exe'))?'ucrt64':'mingw64';
    const bin=path.join(root,platform,'bin');
    return {command:bundled,env:{...process.env,PATH:[path.dirname(bundled),bin,process.env.PATH||''].join(path.delimiter),GIT_EXEC_PATH:path.join(root,platform,'libexec','git-core')}};
  }
  return {command:'git',env:process.env};
}

async function git(cwd, args, timeout = 8000) {
  const runtime=gitRuntime(),transport=['push','pull','fetch','ls-remote'].includes(args[0]),duration=transport?Math.max(timeout,45000):timeout;
  const bundled=transport&&process.resourcesPath&&runtime.command===path.join(process.resourcesPath,'runtime','git','cmd','git.exe');
  const env=transport?{...runtime.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never',...(bundled?{GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_COUNT:'2',GIT_CONFIG_KEY_0:'credential.helper',GIT_CONFIG_VALUE_0:'',GIT_CONFIG_KEY_1:'credential.helper',GIT_CONFIG_VALUE_1:'manager'}:{})}:runtime.env;
  const result=run(runtime.command,['-C',cwd,...args],{encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024,timeout:duration,env});
  trackGitChild(result.child);
  try{const {stdout}=await result;return stdout;}
  catch(error){
    if(transport&&error.killed)throw Error('Git tardó demasiado en responder. Comprueba tu conexión o conecta tu cuenta de GitHub y vuelve a intentarlo.');
    if(!transport||!String(error.stderr||'').includes('error occurred while reading the configuration files'))throw error;
    const retry=run(runtime.command,['-C',cwd,...args],{encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024,timeout:duration,env:{...env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_COUNT:'2',GIT_CONFIG_KEY_0:'credential.helper',GIT_CONFIG_VALUE_0:'',GIT_CONFIG_KEY_1:'credential.helper',GIT_CONFIG_VALUE_1:'manager'}});
    trackGitChild(retry.child);
    try{const {stdout}=await retry;return stdout;}
    catch(retryError){if(retryError.killed)throw Error('Git tardó demasiado en responder. Comprueba tu conexión o conecta tu cuenta de GitHub y vuelve a intentarlo.');throw retryError;}
  }
}
async function gitManager(args,timeout=30000){const runtime=gitRuntime(),result=run(runtime.command,['credential-manager',...args],{encoding:'utf8',windowsHide:true,maxBuffer:1024*1024,timeout,env:runtime.env});trackGitChild(result.child);const {stdout}=await result;return stdout.trim();}
async function githubAccounts(){try{return {available:true,accounts:(await gitManager(['github','list'])).split(/\r?\n/).map(value=>value.trim()).filter(Boolean)};}catch(error){return {available:false,accounts:[],error:String(error.stderr||error.message||'Git Credential Manager no está disponible').trim()};}}
async function githubLogin(force=false){const args=['github','login','--browser'];if(force)args.push('--force');await gitManager(args,5*60*1000);return githubAccounts();}
async function gitHubCredential(cwd){const runtime=gitRuntime(),task=run(runtime.command,['-C',cwd,'credential','fill'],{encoding:'utf8',windowsHide:true,maxBuffer:1024*1024,timeout:45000,env:{...runtime.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'}});trackGitChild(task.child);task.child.stdin.end('protocol=https\nhost=github.com\n\n');const {stdout}=await task,credentials=Object.fromEntries(stdout.trim().split(/\r?\n/).map(line=>{const separator=line.indexOf('=');return separator<0?[line,'']:[line.slice(0,separator),line.slice(separator+1)];}));if(!credentials.password)throw Error('No se encontró una sesión de GitHub. Conecta tu cuenta e inténtalo de nuevo.');return credentials.password;}
async function githubRequest(token,endpoint,options={}){const response=await fetch(`https://api.github.com${endpoint}`,{...options,signal:AbortSignal.timeout(30000),headers:{accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','user-agent':'TalkToPi',authorization:`Bearer ${token}`,...options.headers}});let result={};try{result=await response.json();}catch{}if(!response.ok)throw Error(String(result.message||`GitHub respondió ${response.status}`).slice(0,300));return result;}

async function repositoryRoot(projectPath) {
  try { return (await git(projectPath, ['rev-parse', '--show-toplevel'])).trim(); }
  catch (error) {
    if (error.code === 'ENOENT') throw new Error('No se encontró Git en este equipo. Instala Git para usar Control de código.');
    if (String(error.stderr || '').includes('not a git repository')) return null;
    throw new Error(String(error.stderr || error.message || 'No se pudo consultar Git').trim());
  }
}

const parseCommit = line => {
  const [hash, subject, author, date] = line.split('\x1f');
  return { hash, subject, author, date };
};
const parseHistoryCommit = line => {
  const [hash, shortHash, subject, author, date, decorations] = line.split('\x1f');
  return { hash, shortHash, subject, author, date, decorations };
};

async function readGitHistory(projectPath, offset=0) {
  const root=await repositoryRoot(projectPath);
  if(!root)return [];
  const skip=Number.isSafeInteger(offset)&&offset>=0?offset:0;
  const output=await git(root,['log','--all','--date-order',`--skip=${skip}`,'-40','--format=%H%x1f%h%x1f%s%x1f%an%x1f%aI%x1f%D']).catch(error=>{
    if(String(error.stderr||'').includes('does not have any commits yet'))return '';
    throw error;
  });
  return output.trim().split(/\r?\n/).filter(Boolean).map(parseHistoryCommit);
}

async function readGitPendingCount(projectPath) {
  const root=await repositoryRoot(projectPath);
  if(!root)return {available:false,count:0,changes:0,ahead:0};
  const output=await git(root,['status','--porcelain=v1','--branch','--untracked-files=all','-z']);
  const entries=output.split('\0').filter(Boolean),header=entries[0]||'';
  let changes=0;
  for(let i=1;i<entries.length;i++){
    const code=entries[i].slice(0,2);changes++;
    if(code.includes('R')||code.includes('C'))i++;
  }
  const ahead=Number(header.match(/ahead (\d+)/)?.[1]||0);
  return {available:true,count:changes+ahead,changes,ahead};
}

async function readGitStatus(projectPath) {
  const root = await repositoryRoot(projectPath);
  if (!root) return { available: false, reason: 'Este proyecto todavía no tiene un repositorio Git.' };
  const [branchName, statusOutput, logOutput, branchOutput, remoteBranchesOutput, remotesOutput, stashOutput, graphOutput, historyOutput] = await Promise.all([
    git(root, ['branch', '--show-current']),
    git(root, ['status', '--porcelain=v1', '--branch', '--untracked-files=all', '-z']),
    git(root, ['log', '-8', '--format=%h%x1f%s%x1f%an%x1f%aI']).catch(error => {
      if (String(error.stderr || '').includes('does not have any commits yet')) return '';
      throw error;
    }),
    git(root, ['branch', '--format=%(refname:short)']).catch(() => ''),
    git(root, ['branch', '-r', '--format=%(refname:short)']).catch(() => ''),
    git(root, ['remote']).catch(() => ''),
    git(root, ['stash', 'list', '--format=%gd%x1f%gs']).catch(() => ''),
    git(root, ['log', '--all', '--graph', '--decorate', '--oneline', '-30']).catch(error => {
      if (String(error.stderr || '').includes('does not have any commits yet')) return '';
      throw error;
    }),
    git(root, ['log', '--all', '--date-order', '-40', '--format=%H%x1f%h%x1f%s%x1f%an%x1f%aI%x1f%D']).catch(error => {
      if (String(error.stderr || '').includes('does not have any commits yet')) return '';
      throw error;
    }),
  ]);
  const entries = statusOutput.split('\0').filter(Boolean);
  const changes=[];
  for(let i=1;i<entries.length;i++){
    const entry=entries[i],code=entry.slice(0,2),file=entry.slice(3);
    const kind=code.includes('?')?'untracked':code.includes('A')?'added':code.includes('D')?'deleted':code.includes('R')||code.includes('C')?'renamed':'modified';
    changes.push({path:file,code,kind,staged:code[0]!==' '&&code[0]!=='?',unstaged:code[1]!==' '});
    if(code.includes('R')||code.includes('C'))i++;
  }
  const commits = logOutput.trim().split(/\r?\n/).filter(Boolean).map(parseCommit);
  const history = historyOutput.trim().split(/\r?\n/).filter(Boolean).map(parseHistoryCommit);
  const header = entries[0] || '';
  const ahead = Number(header.match(/ahead (\d+)/)?.[1] || 0), behind = Number(header.match(/behind (\d+)/)?.[1] || 0);
  return {
    available: true, root, branch: branchName.trim() || '(HEAD separado)', branches: branchOutput.trim().split(/\r?\n/).filter(Boolean),
    remoteBranches: remoteBranchesOutput.trim().split(/\r?\n/).filter(line=>line&&!line.endsWith('/HEAD')), remotes: remotesOutput.trim().split(/\r?\n/).filter(Boolean),
    stashes: stashOutput.trim().split(/\r?\n/).filter(Boolean).map(line=>{const [ref,message]=line.split('\x1f');return {ref,message};}),
    ahead, behind, head: commits[0] || null, changes, commits, history, graph: graphOutput.trim().split(/\r?\n/).filter(Boolean),
  };
}

async function runGitAction(projectPath, action, payload = {}) {
  const root = await repositoryRoot(projectPath);
  if (!root) throw new Error('Este proyecto todavía no tiene un repositorio Git.');
  const status = await readGitStatus(root);
  const changedPaths = new Set(status.changes.map(change => change.path));
  const paths = Array.isArray(payload.paths) ? payload.paths : [];
  const validatePaths = () => {
    if (!paths.length || paths.length > 200 || paths.some(file => typeof file !== 'string' || file.length > 4096 || !changedPaths.has(file)))
      throw new Error('La selección de archivos cambió. Actualiza los cambios e inténtalo de nuevo.');
  };
  switch (action) {
    case 'stage': validatePaths(); await git(root, ['add', '--', ...paths], 30000); break;
    case 'stageAll': await git(root, ['add', '--all', '--', '.', ':(exclude,icase)NUL'], 30000); break;
    case 'unstage':
      validatePaths();
      if (paths.some(file => !status.changes.find(change => change.path === file)?.staged)) throw new Error('Solo puedes quitar del stage archivos preparados.');
      await git(root, ['restore', '--staged', '--', ...paths], 30000); break;
    case 'unstageAll': await git(root, ['restore', '--staged', '--', '.'], 30000).catch(async error => {
      if (!String(error.stderr || '').includes('could not resolve HEAD')&&!String(error.stderr || '').includes('ambiguous argument')) throw error;
      await git(root, ['rm', '--cached', '-r', '--ignore-unmatch', '.'], 30000);
    }); break;
    case 'commit': {
      const message = String(payload.message || '').trim();
      if (!message || message.length > 500) throw new Error('Escribe un mensaje de commit (máximo 500 caracteres).');
      if (!status.changes.some(change => change.staged)) throw new Error('Prepara al menos un archivo antes de confirmar el commit.');
      await git(root, ['commit', '-m', message], 60000); break;
    }
    case 'checkout': {
      const branch = String(payload.branch || '');
      if (!status.branches.includes(branch)) throw new Error('La rama ya no está disponible. Actualiza la lista de ramas.');
      await git(root, ['switch', branch], 30000); break;
    }
    case 'checkoutRemote': {
      const remoteBranch=String(payload.branch||'');
      if(!status.remoteBranches.includes(remoteBranch))throw new Error('La rama remota ya no está disponible. Ejecuta Fetch y vuelve a intentarlo.');
      const separator=remoteBranch.indexOf('/'),localBranch=remoteBranch.slice(separator+1);
      if(!localBranch)throw new Error('Nombre de rama remota no válido.');
      if(status.branches.includes(localBranch))await git(root,['switch',localBranch],30000);
      else await git(root,['switch','--track','-c',localBranch,remoteBranch],30000);
      break;
    }
    case 'createBranch': {
      const branch=String(payload.branch||'').trim();
      if(!branch||branch.length>120)throw new Error('Escribe un nombre de rama (máximo 120 caracteres).');
      await git(root,['check-ref-format','--branch',branch]);
      if(status.branches.includes(branch))throw new Error('Ya existe una rama con ese nombre.');
      await git(root,['switch','-c',branch],30000);break;
    }
    case 'commitAll': {
      const message=String(payload.message||'').trim();
      if(!message||message.length>500)throw new Error('Escribe un mensaje de commit (máximo 500 caracteres).');
      if(!status.changes.length)throw new Error('No hay cambios para confirmar.');
      await git(root,['add','--all','--','.',':(exclude,icase)NUL'],30000);
      await git(root,['commit','-m',message],60000);break;
    }
    case 'stash':
      await git(root,['stash','push','--include-untracked','-m',String(payload.message||`TalkToPi · ${new Date().toLocaleString()}`)],60000);break;
    case 'stashPop':
      if(!status.stashes?.length)throw new Error('No hay cambios guardados en stash.');
      await git(root,['stash','pop'],60000);break;
    case 'addRemote': {
      const name=String(payload.name||'origin').trim(),url=String(payload.url||'').trim();
      if(!/^[\w.-]{1,64}$/.test(name))throw new Error('Nombre de remoto no válido.');
      if(!url||url.length>2048||/[\r\n]/.test(url))throw new Error('URL de remoto no válida.');
      if(status.remotes.includes(name))throw new Error(`Ya existe el remoto «${name}».`);
      await git(root,['remote','add',name,url],30000);break;
    }
    case 'fetch':
      if (!status.remotes.length) throw new Error('Este repositorio no tiene un remoto configurado.');
      await git(root, ['fetch', '--all', '--prune'], 120000); break;
    case 'pull':
      if (!status.remotes.length) throw new Error('Este repositorio no tiene un remoto configurado.');
      await git(root, ['pull', '--ff-only'], 120000); break;
    case 'push':
      if (!status.remotes.length) throw new Error('Este repositorio no tiene un remoto configurado.');
      await git(root, ['push'], 120000); break;
    default: throw new Error('Operación de Git no permitida.');
  }
  return readGitStatus(root);
}

function splitDiffPatchesByPath(output){
  const patches=new Map(),sections=output.split(/(?=^diff --git )/m);
  for(const patch of sections){
    if(!patch.startsWith('diff --git '))continue;
    const newPath=patch.match(/^\+\+\+ b\/(.+)$/m)?.[1],oldPath=patch.match(/^--- a\/(.+)$/m)?.[1],filePath=newPath||oldPath;
    if(filePath)patches.set(filePath.replace(/\\/g,'/'),patch);
  }
  return patches;
}

function validateGitHubRepositoryName(value){const name=String(value||'').trim();if(!/^[A-Za-z0-9_.-]{1,100}$/.test(name)||name==='.'||name==='..')throw Error('Nombre de repositorio no válido (usa letras, números, puntos, guiones o guiones bajos).');return name;}
async function publishGitHubRepository(projectPath,payload={}){
  const name=validateGitHubRepositoryName(payload.name),isPrivate=payload.private!==false;
  if(!fs.existsSync(projectPath)||!fs.statSync(projectPath).isDirectory())throw Error('La carpeta del proyecto ya no existe.');
  let root=await repositoryRoot(projectPath),createdLocalRepository=!root;
  const accounts=await githubAccounts();if(!accounts.available)throw Error('No se pudo comprobar GitHub. Verifica que Git Credential Manager esté disponible.');
  if(!accounts.accounts.length)throw Error('Conecta primero tu cuenta de GitHub.');
  const token=await gitHubCredential(projectPath),user=await githubRequest(token,'/user');
  if(!root){await git(projectPath,['init','-b','main'],30000);root=await repositoryRoot(projectPath);if(!root)throw Error('Git no pudo inicializar el proyecto.');}
  let status=await readGitStatus(root);
  if(status.remotes.length)throw Error('Este repositorio ya tiene un remoto.');
  if(!status.head){
    const currentName=await git(root,['config','user.name']).catch(()=>''),currentEmail=await git(root,['config','user.email']).catch(()=>'');
    if(!currentName.trim())await git(root,['config','user.name',String(user.name||user.login||'GitHub User').slice(0,200)],10000);
    if(!currentEmail.trim()){const email=String(user.email||`${user.id}+${user.login}@users.noreply.github.com`).slice(0,254);await git(root,['config','user.email',email],10000);}
    await git(root,['add','--all'],120000);
    status=await readGitStatus(root);
    if(status.changes.length)await git(root,['commit','-m','Initial commit'],120000);
  }
  const repository=await githubRequest(token,'/user/repos',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,private:isPrivate,auto_init:false})});
  await git(root,['remote','add','origin',repository.clone_url],30000);
  status=await readGitStatus(root);
  if(status.head){if(status.branch==='(HEAD separado)')throw Error(`El repositorio ${repository.html_url} ya fue creado, pero debes cambiar a una rama para publicarlo.`);await git(root,['push','--set-upstream','origin',status.branch],300000);status=await readGitStatus(root);}
  return {...status,githubUrl:repository.html_url,uploaded:!!status.head,createdLocalRepository};
}

async function readGitChangeSummary(projectPath) {
  const root = await repositoryRoot(projectPath);
  if (!root) throw new Error('Este proyecto todavía no tiene un repositorio Git.');
  const status = await readGitStatus(root);
  if (!status.changes.length) throw new Error('No hay cambios para resumir.');
  const changes=status.changes;
  const [stagedDiff,workingDiff]=await Promise.all([
    git(root,['-c','core.quotepath=false','diff','--cached','--no-ext-diff','--no-color','--unified=0']),
    git(root,['-c','core.quotepath=false','diff','--no-ext-diff','--no-color','--unified=0']),
  ]);
  const stagedPatches=splitDiffPatchesByPath(stagedDiff),workingPatches=splitDiffPatchesByPath(workingDiff);
  const manifest=changes.map(change=>`${change.kind==='untracked'?'Nuevo':change.kind==='deleted'?'Eliminado':change.kind==='added'?'Añadido':change.kind==='renamed'?'Renombrado':'Modificado'} · ${change.path}${change.staged&&change.unstaged?' (preparado y sin preparar)':change.staged?' (preparado)':change.unstaged?' (sin preparar)':''}`).join('\n');
  const maxChars=28000,header=`Rama: ${status.branch}\nArchivos cambiados (${changes.length}):\n${manifest}\n\nDiff compacto, separado por archivo (solo líneas modificadas):\n`;
  const budgetPerFile=Math.max(0,Math.floor((maxChars-header.length-500)/changes.length)-70);
  const details=changes.map(change=>{
    let detail='';
    if(change.kind==='untracked'){
      const absolute=path.resolve(root,change.path),relative=path.relative(root,absolute);
      if(!relative.startsWith('..')&&!path.isAbsolute(relative))try{
        const stat=fs.lstatSync(absolute);
        if(stat.isSymbolicLink())detail=`Enlace simbólico a: ${fs.readlinkSync(absolute)}`;
        else if(!stat.isFile()||stat.size>12000)detail='[Contenido omitido: archivo binario o mayor a 12 KB]';
        else {const data=fs.readFileSync(absolute);detail=data.includes(0)?'[Contenido binario omitido]':data.toString('utf8');}
      }catch{detail='[No se pudo leer el contenido del archivo]';}
    }else{
      detail=[change.staged?stagedPatches.get(change.path):'',change.unstaged?workingPatches.get(change.path):''].filter(Boolean).join('\n');
    }
    const label=`\n### ${change.path}\n`;
    return label+(detail?detail.slice(0,budgetPerFile):'[Sin diff textual disponible]')+(detail.length>budgetPerFile?'\n[Detalle de este archivo resumido por límite de contexto]':'');
  });
  const summary=(header+details.join('\n')).slice(0,maxChars);
  return {root,branch:status.branch,files:changes.map(change=>({path:change.path,kind:change.kind,staged:change.staged,unstaged:change.unstaged})),diff:summary};
}

async function readGitDiff(projectPath, filePath) {
  const root = await repositoryRoot(projectPath);
  if (!root) throw new Error('Este proyecto todavía no tiene un repositorio Git.');
  const status = await readGitStatus(root);
  const change = status.changes.find(item => item.path === filePath);
  if (!change) throw new Error('El archivo ya no tiene cambios. Actualiza la lista.');
  const [working, staged] = await Promise.all([
    change.unstaged ? git(root, ['diff', '--no-ext-diff', '--no-color', '--', filePath]).catch(error => { throw new Error(String(error.stderr || error.message)); }) : Promise.resolve(''),
    change.staged ? git(root, ['diff', '--cached', '--no-ext-diff', '--no-color', '--', filePath]).catch(error => { throw new Error(String(error.stderr || error.message)); }) : Promise.resolve(''),
  ]);
  return { path: filePath, working, staged, untracked: change.kind === 'untracked' };
}

module.exports = { readGitStatus, readGitHistory, readGitPendingCount, runGitAction, readGitDiff, readGitChangeSummary, publishGitHubRepository, validateGitHubRepositoryName, githubAccounts, githubLogin, withGitChildTracker };
