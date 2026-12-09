const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { PassThrough, Writable } = require('node:stream');
const harnessClosers=new Set();after(async()=>{await Promise.all([...harnessClosers].map(close=>close().catch(()=>{})));harnessClosers.clear();});

function harness(userData,projectPaths=[],workerNeverReady=false,workerNeverModelReady=false,assignAllProjects=false,fetchType='text/html',environment={}) {
  let handler,activeWorker,copiedText='',beforeQuit,quitCalls=0;const openedExternal=[];
  const commands=[],prompts=[],starts=[],speechEvents=[],projectChildren=[],windows=[];
  const ipcMain={handle:(name,callback)=>{if(name==='talk:command')handler=callback;}};
  const autoUpdater=new EventEmitter();Object.assign(autoUpdater,{checkForUpdates:async()=>{},downloadUpdate:async()=>{},quitAndInstall:()=>{}});
  let resolveTestQuit;const app={getPath:()=>userData,getAppPath:()=>path.resolve(__dirname,'..'),getAppMetrics:()=>[],isPackaged:false,whenReady:()=>Promise.resolve(),on:(name,callback)=>{if(name==='before-quit')beforeQuit=callback;return app;},quit:()=>{quitCalls++;resolveTestQuit?.();if(quitCalls>1)beforeQuit?.({preventDefault(){}});}};
  const runtimeProcess=new Proxy(process,{get:(target,key)=>key==='env'?{...target.env,TALKTOPI_DISABLE_PROCESS_TREE_SCAN:'1',...environment}:Reflect.get(target,key,target)});
  class BrowserWindow extends EventEmitter {constructor(){super();this.destroyed=false;windows.push(this);this.webContents={send:(name,value)=>{if(name==='talk:speech'&&value.type==='play'){speechEvents.push(value);queueMicrotask(()=>handler({},'playbackComplete',{id:value.id,simultaneous:!!value.simultaneous}));}},once:()=>{},setZoomFactor:()=>{}};}loadURL(){}loadFile(){}show(){}focus(){}close(){this.destroyed=true;this.emit('closed');}isDestroyed(){return this.destroyed;}}
  function spawn(_exe,args,options){
    commands.push(args);starts.push({args,cwd:options?.cwd,env:options?.env});
    const child=new EventEmitter();child.exitCode=null;child.killed=false;
    child.stdout=new PassThrough();child.stderr=new PassThrough();if(options?.shell)projectChildren.push(child);
    child.kill=()=>{if(child.exitCode!==null)return;child.killed=true;child.exitCode=0;child.emit('exit',0);};
    if(args.some(a=>String(a).endsWith('tts_worker.py'))){
      child.stdin=new Writable({write(buffer,_encoding,callback){const {id}=JSON.parse(String(buffer));queueMicrotask(()=>child.stdout.write(JSON.stringify({id,audio:Buffer.from('fake audio').toString('base64')})+'\n'));callback();}});
      return child;
    }
    if(args.some(a=>String(a).endsWith('tts.py'))){
      queueMicrotask(()=>{child.stdout.write(Buffer.from('fake audio'));child.emit('close',0);});
      child.stdin=new Writable({write(_b,_e,cb){cb();}});
      return child;
    }
    if(args.some(a=>String(a).endsWith('worker.py'))){
      activeWorker=child;
      child.stdin=new Writable({write(buffer,_encoding,callback){if(JSON.parse(String(buffer)).type==='stop')queueMicrotask(()=>child.kill());callback();}});
      if(!workerNeverModelReady)queueMicrotask(()=>child.stdout.write(JSON.stringify({type:'model_ready',model:'small'})+'\n'));
      if(!workerNeverReady)queueMicrotask(()=>child.stdout.write(JSON.stringify({type:'ready',model:'small',device:'fake mic'})+'\n'));
      return child;
    }
    child.stdin=new Writable({write(buffer,_encoding,callback){
      const record=JSON.parse(String(buffer));
      const reply=(type,value)=>child.stdout.write(JSON.stringify(value)+'\n');
      if(record.type==='get_state')queueMicrotask(()=>reply('state',{type:'response',id:record.id,success:true,data:{model:{provider:'openai-codex',id:'test-model'}}}));
      if(record.type==='get_messages')queueMicrotask(()=>reply('messages',{type:'response',id:record.id,success:true,data:{messages:[]}}));
      if(record.type==='prompt'){prompts.push({args,text:record.message});queueMicrotask(()=>{
        reply('prompt',{type:'response',id:record.id,success:true,data:{disposition:'started'}});
        reply('message',{type:'message_end',message:{role:'assistant',content:[{type:'text',text:'Respuesta real de Pi'}]}});
        reply('settled',{type:'agent_settled',aborted:false});
      });}
      callback();
    }});
    return child;
  }
  const source=fs.readFileSync(path.join(__dirname,'../electron/main.cjs'),'utf8');
  vm.runInNewContext(source,{require:name=>name==='electron'?{app,BrowserWindow,ipcMain,clipboard:{writeText:value=>{copiedText=value;}},shell:{openExternal:async url=>{openedExternal.push(url);}},dialog:{showOpenDialog:async()=>({canceled:false,filePaths:[projectPaths.shift()||process.cwd()]}),showMessageBox:async()=>({response:assignAllProjects?1:0})}}:name==='electron-updater'?{autoUpdater}:name==='node:child_process'?{spawn}:name==='./pi-runtime.cjs'?require('../electron/pi-runtime.cjs'):name==='./git-status.cjs'?require('../electron/git-status.cjs'):require(name),__dirname:path.join(__dirname,'../electron'),process:runtimeProcess,console,Buffer,URL,AbortSignal,fetch:async()=>({ok:true,headers:{get:name=>name==='content-type'?fetchType:null},body:{cancel:async()=>{}},arrayBuffer:async()=>Buffer.from('avatar bytes')}),setTimeout,clearTimeout,queueMicrotask});
  const closeForTest=()=>new Promise(resolve=>{if(quitCalls||!beforeQuit)return resolve();resolveTestQuit=resolve;beforeQuit({preventDefault(){}});});harnessClosers.add(closeForTest);
  return {ready:async()=>{for(let i=0;i<20&&!handler;i++)await new Promise(r=>setTimeout(r,0));assert.ok(handler);},triggerBeforeQuit:event=>beforeQuit?.(event),get quitCalls(){return quitCalls;},invoke:async(action,data)=>{if(action==='chooseProject'){const assignment=await handler({},'chooseProject',data);return assignment?handler({},'assignProject',{...assignment,allAgents:assignAllProjects}):handler({},'status');}return handler({},action,data);},commands,prompts,starts,speechEvents,projectChildren,windows,get copiedText(){return copiedText;},openedExternal,say:text=>activeWorker.stdout.write(JSON.stringify({type:'transcript',text})+'\n')};
}

test('chats aislados: ID de sesión y mensajes conservados al reiniciar, sin llamar',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-test-'));
  try{
    const otherProject=path.join(dir,'otro-proyecto');fs.mkdirSync(otherProject);
    const first=harness(dir,[process.cwd(),otherProject]);await first.ready();
    const starting=await first.invoke('status');
    const initialChat=starting.chats[0];assert.ok(initialChat.sessionId);assert.ok(Number.isFinite(initialChat.createdAt));assert.equal(initialChat.compactionCount,0);assert.equal(initialChat.messageCount,0);
    await first.invoke('chooseProject',{id:initialChat.id});
    await first.invoke('prompt',{chatId:initialChat.id,text:'Hola sin llamada'});
    await new Promise(r=>setTimeout(r,30));
    const messages=await first.invoke('history',{id:initialChat.id});
    assert.equal(messages[0].text,'Hola sin llamada');
    assert.equal(messages[1].text,'Respuesta real de Pi');
    assert.equal((await first.invoke('status')).connected,false);
    await first.invoke('chooseProject',{id:initialChat.id});
    assert.equal((await first.invoke('status')).chats[0].project,otherProject);
    assert.equal((await first.invoke('status')).chats[0].sessionId,initialChat.sessionId);
    assert.equal((await first.invoke('history',{id:initialChat.id})).length,2);
    await first.invoke('prompt',{chatId:initialChat.id,text:'Seguimos en otro proyecto'});
    await new Promise(r=>setTimeout(r,20));
    assert.ok(first.starts.some(s=>s.cwd===otherProject&&s.args.includes(initialChat.sessionId)));
    const newState=await first.invoke('createChat');
    const another=newState.chats.find(c=>c.id!==initialChat.id);
    assert.ok(another);assert.notEqual(another.sessionId,initialChat.sessionId);
    await first.invoke('prompt',{chatId:another.id,text:'Otro chat'});
    await new Promise(r=>setTimeout(r,30));
    assert.equal((await first.invoke('history',{id:initialChat.id})).length,4);
    assert.equal((await first.invoke('history',{id:another.id}))[0].text,'Otro chat');
    assert.ok(first.commands.some(args=>args.includes(initialChat.sessionId)));
    assert.ok(first.commands.some(args=>args.includes(another.sessionId)&&args.includes('--session-dir')));
    const second=harness(dir);await second.ready();
    const restored=await second.invoke('status');
    assert.equal(restored.chats.length,2);assert.equal(restored.selectedId,another.id);
    assert.equal(restored.chats[0].sessionId,initialChat.sessionId);
    assert.equal((await second.invoke('history',{id:initialChat.id}))[1].text,'Respuesta real de Pi');
    assert.equal(restored.chats[0].project,otherProject);
    assert.equal((await second.invoke('history',{id:another.id}))[0].text,'Otro chat');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('la acción de publicar en GitHub reconoce la ruta y valida el nombre antes de autenticar',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-github-publish-'));
  try{
    const project=path.join(dir,'project');fs.mkdirSync(project);
    const app=harness(dir,[project]);await app.ready();
    const chat=(await app.invoke('status')).chats[0];await app.invoke('chooseProject',{id:chat.id});
    await assert.rejects(app.invoke('gitPublishGithub',{id:chat.id,name:'../invalid'}),/Nombre de repositorio no válido/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('Kokoro es el motor predeterminado y Edge/Google siguen seleccionables',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-tts-'));
  try{
    const app=harness(dir);await app.ready();
    assert.equal((await app.invoke('status')).voiceEngine,'kokoro');
    assert.equal((await app.invoke('voiceEngine',{engine:'edge'})).voiceEngine,'edge');
    assert.equal((await app.invoke('voiceEngine',{engine:'google'})).voiceEngine,'google');
    assert.equal((await app.invoke('voiceEngine',{engine:'kokoro'})).voiceEngine,'kokoro');
    await new Promise(resolve=>setTimeout(resolve,90));
    const restarted=harness(dir);await restarted.ready();
    assert.equal((await restarted.invoke('status')).voiceEngine,'kokoro');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('migra el ajuste guardado de Pocket TTS a Kokoro',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-pocket-migration-'));
  try{fs.writeFileSync(path.join(dir,'chats.json'),JSON.stringify({chats:[],voiceEngine:'pocket'}));const app=harness(dir);await app.ready();assert.equal((await app.invoke('status')).voiceEngine,'kokoro');}finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('el inventario distingue procesos Pi, configura inactividad y cierra hijos al salir',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-processes-'));
  try{
    const project=path.join(dir,'project');fs.mkdirSync(project);fs.writeFileSync(path.join(project,'package.json'),JSON.stringify({scripts:{dev:'vite'}}));
    const app=harness(dir,[project],false,false,false,'text/html',{TALKTOPI_PI_IDLE_TIMEOUT_MS:'30000',TALKTOPI_TTS_IDLE_TIMEOUT_MS:'45000'});await app.ready();
    const initial=await app.invoke('resources');assert.deepEqual({...initial.processes},{pi:0,projects:0,moonshine:0,tts:0,auxiliary:0});assert.deepEqual({...initial.idleTimeouts},{pi:30000,tts:45000});assert.match(initial.memoryScope,/child-process RAM is not included/);
    const chat=(await app.invoke('status')).chats[0];await app.invoke('chooseProject',{id:chat.id});
    await app.invoke('prompt',{chatId:chat.id,text:'iniciar agente'});await new Promise(resolve=>setTimeout(resolve,30));
    await app.invoke('join');await app.invoke('startProjectServer',{id:chat.id});
    const running=await app.invoke('resources');assert.deepEqual({...running.processes},{pi:1,projects:1,moonshine:1,tts:1,auxiliary:0});assert.equal(running.children.filter(child=>child.kind==='pi').length,1);assert.ok(running.children.every(child=>child.pid===null||Number.isInteger(child.pid)));
    let prevented=false;app.triggerBeforeQuit({preventDefault(){prevented=true;}});for(let i=0;i<100&&app.quitCalls===0;i++)await new Promise(resolve=>setTimeout(resolve,30));
    assert.equal(prevented,true);assert.equal(app.quitCalls,1);assert.equal((await app.invoke('resources')).children.length,0);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('copiar mensaje conserva literalmente el formato Markdown',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-copy-'));
  try{const app=harness(dir);await app.ready();const markdown='# Título\n\n- **Negrita**\n- `código`\n\n> cita';await app.invoke('copyText',{text:markdown});assert.equal(app.copiedText,markdown);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('los enlaces de imagen se convierten en previsualizaciones y el resto abre en navegador',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-links-'));
  try{
    const imageApp=harness(dir,[],false,false,false,'image/png');await imageApp.ready();const image=await imageApp.invoke('openMessageLink',{url:'https://example.test/picture'});assert.equal(image.type,'image');assert.equal(image.path,'https://example.test/picture');assert.match(image.src,/^data:image\/png;base64,/);
    const pageApp=harness(dir);await pageApp.ready();const page=await pageApp.invoke('openMessageLink',{url:'https://example.test/article'});assert.equal(page.type,'external');assert.deepEqual(pageApp.openedExternal,['https://example.test/article']);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('crear grupo seleccionando agentes sin iniciar una llamada',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-create-group-'));
  try{
    const projectOne=path.join(dir,'proyecto-uno'),projectTwo=path.join(dir,'proyecto-dos');fs.mkdirSync(projectOne);fs.mkdirSync(projectTwo);
    const app=harness(dir,[projectOne,projectTwo]);await app.ready();
    const first=(await app.invoke('status')).chats[0];await app.invoke('chooseProject',{id:first.id});
    const second=(await app.invoke('createChat')).chats.find(chat=>chat.id!==first.id);assert.ok(second);await app.invoke('chooseProject',{id:second.id});
    assert.equal((await app.invoke('status')).connected,false);
    const created=await app.invoke('createGroup',{memberIds:[first.id,second.id],name:'Diseño'});
    assert.equal(created.connected,false);assert.equal(created.groups.length,1);assert.equal(created.selectedId,created.groups[0].id);assert.equal(created.groups[0].name,'Diseño');
    assert.deepEqual(Array.from(created.groups[0].memberIds),[first.id,second.id]);assert.ok(created.groups[0].sessionIds[first.id]);assert.ok(created.groups[0].sessionIds[second.id]);
    await assert.rejects(app.invoke('createGroup',{memberIds:[first.id]}),/al menos dos agentes/);
    const third=(await app.invoke('createChat')).chats.find(chat=>![first.id,second.id].includes(chat.id));assert.ok(third);
    const expanded=await app.invoke('addGroupMembers',{id:created.groups[0].id,memberIds:[third.id]});
    assert.deepEqual(Array.from(expanded.groups[0].memberIds),[first.id,second.id,third.id]);assert.ok(expanded.groups[0].sessionIds[third.id]);
    await assert.rejects(app.invoke('addGroupMembers',{id:created.groups[0].id,memberIds:[third.id]}),/al menos un agente nuevo/);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('el chat heredado cambia de proyecto sin borrar mensajes, con nueva sesión Pi',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-legacy-project-'));
  try{
    const oldProject=path.join(dir,'antes'),newProject=path.join(dir,'despues');
    fs.mkdirSync(oldProject);fs.mkdirSync(newProject);
    fs.writeFileSync(path.join(dir,'settings.json'),JSON.stringify({project:oldProject}));
    const app=harness(dir,[newProject]);await app.ready();
    const old=(await app.invoke('status')).chats[0];assert.equal(old.sessionId,'talktopi-primary');
    await app.invoke('prompt',{chatId:old.id,text:'Mensaje antiguo'});
    await new Promise(r=>setTimeout(r,20));
    await app.invoke('chooseProject',{id:old.id});
    const updated=(await app.invoke('status')).chats[0];
    assert.equal(updated.project,newProject);assert.notEqual(updated.sessionId,old.sessionId);
    assert.equal((await app.invoke('history',{id:old.id}))[0].text,'Mensaje antiguo');
    await app.invoke('prompt',{chatId:old.id,text:'Mensaje nuevo'});
    assert.ok(app.starts.some(s=>s.cwd===newProject&&s.args.includes(updated.sessionId)&&s.args.includes('--session-dir')));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('perfiles guardados: voces distintas primero y tono único al reutilizarlas',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-voices-'));
  try{
    const app=harness(dir);await app.ready();
    for(let i=1;i<8;i++)await app.invoke('createChat');
    const firstEight=(await app.invoke('status')).chats;
    assert.equal(new Set(firstEight.map(c=>c.voice)).size,8);
    for(let i=8;i<20;i++)await app.invoke('createChat');
    const chats=(await app.invoke('status')).chats;
    assert.equal(chats.length,20);
    assert.equal(new Set(chats.map(c=>c.name)).size,20);
    assert.ok(chats.every(c=>c.name.length<=8));
    assert.equal(new Set(chats.map(c=>`${c.voice}:${c.pitch}`)).size,20);
    assert.equal(new Set(chats.map(c=>`${c.accent}:${c.pitch}`)).size,20);
    assert.ok(chats.every(c=>c.pitch>=.96&&c.pitch<=1.04));
    await assert.rejects(app.invoke('createChat'),/combinaciones de voz y tono/);
    const restored=harness(dir);await restored.ready();
    for(const chat of chats){
      const saved=(await restored.invoke('status')).chats.find(c=>c.id===chat.id);
      assert.deepEqual({name:saved.name,voice:saved.voice,pitch:saved.pitch,sessionId:saved.sessionId},{name:chat.name,voice:chat.voice,pitch:chat.pitch,sessionId:chat.sessionId});
    }
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('asignar proyecto a todos detecta comando y permite iniciar y detener el servidor',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-project-server-'));
  try{
    const firstProject=path.join(dir,'first'),sharedProject=path.join(dir,'shared');fs.mkdirSync(firstProject);fs.mkdirSync(sharedProject);fs.writeFileSync(path.join(sharedProject,'package.json'),JSON.stringify({scripts:{dev:'vite'}}));
    const app=harness(dir,[firstProject,sharedProject],false,false,true);await app.ready();
    const first=(await app.invoke('status')).chats[0];await app.invoke('chooseProject',{id:first.id});
    const second=(await app.invoke('createChat')).chats.find(chat=>chat.id!==first.id);assert.ok(second);
    const assigned=await app.invoke('chooseProject',{id:second.id});
    assert.ok(assigned.chats.every(chat=>chat.project===sharedProject));
    assert.ok(assigned.chats.every(chat=>chat.launchCommand==='npm run dev'));
    await app.invoke('openProjectTerminal',{id:second.id});
    await app.invoke('startProjectServer',{id:second.id});
    assert.ok((await app.invoke('status')).runningProjectIds.includes(second.id));
    assert.equal((await app.invoke('projectTerminalState',{id:second.id})).errorCount,0);app.projectChildren[0].stderr.write('npm error code ETEST: simulated failure\\n');await new Promise(resolve=>setImmediate(resolve));
    app.projectChildren[0].stdout.write('\u001b[36mLocal: http://localhost:5173/\u001b[39m');await new Promise(resolve=>setTimeout(resolve,20));assert.deepEqual(app.openedExternal,['http://localhost:5173/']);
    const activeTerminal=await app.invoke('projectTerminalState',{id:second.id});assert.equal(activeTerminal.running,true);assert.equal(activeTerminal.errorCount,1);assert.ok(activeTerminal.logs.some(entry=>entry.text.includes('npm run dev')));
    await app.invoke('stopProjectServer',{id:second.id});
    assert.ok(!(await app.invoke('status')).runningProjectIds.includes(second.id));
    const stoppedTerminal=await app.invoke('projectTerminalState',{id:second.id});assert.equal(stoppedTerminal.running,false);assert.ok(stoppedTerminal.logs.some(entry=>entry.text.includes('detención del proceso')));
    app.windows.at(-1).close();const cleared=await app.invoke('projectTerminalState',{id:second.id});assert.equal(cleared.logs.length,0);assert.equal(cleared.errorCount,0);assert.ok(!(await app.invoke('status')).projectTerminalIds.includes(second.id));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('instalación de dependencias opcional antes de iniciar un proyecto',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-project-install-'));
  try{
    const project=path.join(dir,'app');fs.mkdirSync(project);fs.writeFileSync(path.join(project,'package.json'),JSON.stringify({scripts:{dev:'vite'}}));
    const app=harness(dir,[project]);await app.ready();const chat=(await app.invoke('status')).chats[0];await app.invoke('chooseProject',{id:chat.id});
    await app.invoke('setProjectInstallCommand',{id:chat.id,command:'npm ci'});await app.invoke('openProjectTerminal',{id:chat.id});
    await app.invoke('startProjectServer',{id:chat.id,installDependencies:true});
    assert.equal((await app.invoke('projectTerminalState',{id:chat.id})).phase,'installing');assert.equal(app.projectChildren.length,1);
    app.projectChildren[0].exitCode=0;app.projectChildren[0].emit('close',0);
    const running=await app.invoke('projectTerminalState',{id:chat.id});assert.equal(running.phase,'running');assert.equal(running.command,'npm run dev');assert.equal(app.projectChildren.length,2);
    await app.invoke('stopProjectServer',{id:chat.id});
    await app.invoke('startProjectServer',{id:chat.id,installDependencies:true});app.projectChildren[2].exitCode=1;app.projectChildren[2].emit('close',1);
    const failed=await app.invoke('projectTerminalState',{id:chat.id});assert.equal(failed.running,false);assert.ok(failed.logs.some(entry=>entry.text.includes('no se inició el proyecto')));assert.equal(app.projectChildren.length,3);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('una @mención con nombre único solo despierta al agente mencionado',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-mentions-'));
  try{
    const app=harness(dir);await app.ready();
    const initial=(await app.invoke('status')).chats[0];
    await app.invoke('chooseProject',{id:initial.id});
    for(let i=1;i<10;i++)await app.invoke('createChat');
    const contacts=(await app.invoke('status')).chats;
    const mentioned=contacts.at(-1),other=contacts[0];
    assert.ok(mentioned&&other&&mentioned.name!==other.name);
    await app.invoke('selectChat',{id:other.id});await app.invoke('join');await app.invoke('invite',{id:mentioned.id});
    const group=(await app.invoke('status')).groups[0];
    await app.invoke('prompt',{chatId:group.id,text:`@${mentioned.name} prueba`});
    await new Promise(r=>setTimeout(r,20));
    assert.ok(app.prompts.some(p=>p.args.includes(group.sessionIds[mentioned.id])));
    assert.ok(!app.prompts.some(p=>p.args.includes(group.sessionIds[other.id])));
    await app.invoke('leave');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('el destino de una llamada grupal no cambia al seleccionar otro chat durante la conexión',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-call-target-'));
  try{
    const app=harness(dir);await app.ready();
    const one=(await app.invoke('status')).chats[0];await app.invoke('chooseProject',{id:one.id});
    const two=(await app.invoke('createChat')).chats.find(chat=>chat.id!==one.id);
    await app.invoke('createGroup',{memberIds:[one.id,two.id],name:'Grupo de prueba'});
    const group=(await app.invoke('status')).groups.find(item=>item.name==='Grupo de prueba');assert.ok(group);
    const joining=app.invoke('join',{language:'en'});
    assert.equal((await app.invoke('status')).dialingTargetId,group.id);
    await app.invoke('selectChat',{id:one.id});
    assert.equal((await app.invoke('status')).dialingTargetId,group.id);
    await joining;
    assert.equal(app.starts.find(item=>item.args.some(arg=>path.basename(String(arg))==='worker.py'))?.env?.TALKTOPI_TRANSCRIPTION_LANGUAGE,'en');
    assert.equal((await app.invoke('status')).activeGroupId,group.id);
    await app.invoke('leave');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('la llamada conecta sin esperar a Moonshine Voice ni a que el micrófono se abra',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-call-mic-'));
  try{
    const app=harness(dir,[],true,true);await app.ready();
    const chat=(await app.invoke('status')).chats[0];
    await app.invoke('chooseProject',{id:chat.id});
    const status=await app.invoke('join',{language:'fr'});
    assert.equal(status.connected,true);
    assert.match(status.error,/no admite francés; se usará español/i);
    assert.equal(app.starts.find(item=>item.args.some(arg=>path.basename(String(arg))==='worker.py'))?.env?.TALKTOPI_TRANSCRIPTION_LANGUAGE,'es');
    assert.deepEqual(Array.from(status.participantIds),[chat.id]);
    assert.equal(status.workerReady,false);
    let callEvent=(await app.invoke('history',{id:chat.id})).find(message=>message.who==='call');
    assert.equal(callEvent.call.endedAt,null);
    assert.equal(callEvent.call.initiator,'Tú');
    await app.invoke('leave');
    callEvent=(await app.invoke('history',{id:chat.id})).find(message=>message.who==='call');
    assert.ok(Number.isFinite(callEvent.call.endedAt));
    assert.equal(callEvent.time,callEvent.call.endedAt);
    assert.ok(callEvent.call.durationMs>=0);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('llamada con dos agentes reales: invitar, dirigir voz y salir sin perder chats',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'talktopi-call-'));
  try{
    const app=harness(dir);await app.ready();
    const one=(await app.invoke('status')).chats[0];
    await app.invoke('chooseProject',{id:one.id});
    const two=(await app.invoke('createChat')).chats.find(c=>c.id!==one.id);
    assert.ok(two);
    await app.invoke('selectChat',{id:one.id});
    await app.invoke('join');
    await new Promise(r=>setTimeout(r,20));
    assert.ok(app.speechEvents.length>=1&&app.speechEvents.every(event=>event.simultaneous===true));
    assert.deepEqual(Array.from((await app.invoke('status')).participantIds),[one.id]);
    await app.invoke('invite',{id:two.id});
    await new Promise(r=>setTimeout(r,20));
    assert.ok(app.speechEvents.length>=2&&app.speechEvents.every(event=>event.simultaneous===true));
    assert.deepEqual(Array.from((await app.invoke('status')).participantIds),[one.id,two.id]);
    const group=(await app.invoke('status')).groups[0];
    assert.ok(group?.id);assert.equal((await app.invoke('status')).selectedId,group.id);
    assert.notEqual(group.sessionIds[one.id],one.sessionId);
    assert.notEqual(group.sessionIds[two.id],two.sessionId);
    assert.notEqual(group.sessionIds[one.id],group.sessionIds[two.id]);
    assert.ok(app.commands.some(args=>args.includes(one.sessionId)&&args.includes('--append-system-prompt')&&args.some(arg=>arg.includes(`te llamas ${one.name}`))));
    assert.ok(app.commands.some(args=>args.includes(two.sessionId)&&args.some(arg=>arg.includes(`te llamas ${two.name}`))));
    await app.invoke('focusParticipant',{id:two.id});
    assert.equal((await app.invoke('status')).focusedId,two.id);
    await new Promise(r=>setTimeout(r,20));
    await app.invoke('toggleDeaf',{id:two.id});
    assert.deepEqual(Array.from((await app.invoke('status')).deafenedIds),[two.id]);
    app.say(`Oye ${two.name}, no deberías oírme`);
    await new Promise(r=>setTimeout(r,10));
    assert.ok(!(await app.invoke('history',{id:group.id})).some(m=>m.text.includes('no deberías oírme')));
    await app.invoke('toggleDeaf',{id:two.id});
    app.say(`Oye ${two.name}, instrucción por voz`);
    await new Promise(r=>setTimeout(r,100));
    assert.ok((await app.invoke('history',{id:group.id})).some(m=>m.text===`@${two.name} instrucción por voz`&&m.source==='voice'));
    assert.ok(!(await app.invoke('history',{id:two.id})).some(m=>m.source==='voice'));
    await app.invoke('prompt',{chatId:group.id,text:`@${one.name} Solo para el primero`});
    await new Promise(r=>setTimeout(r,30));
    assert.ok((await app.invoke('history',{id:group.id})).some(m=>m.text===`@${one.name} Solo para el primero`));
    assert.ok(app.prompts.some(p=>p.args.includes(group.sessionIds[one.id])&&p.text.includes(`@${two.name} instrucción por voz`)));
    assert.ok(!(await app.invoke('history',{id:one.id})).some(m=>m.text.includes('Solo para el primero')));
    await assert.rejects(app.invoke('prompt',{chatId:group.id,text:'@Desconocido hola'}),/@mención/);
    await app.invoke('removeParticipant',{id:two.id});
    assert.deepEqual(Array.from((await app.invoke('status')).participantIds),[one.id]);
    await app.invoke('leave');
    assert.equal((await app.invoke('status')).connected,false);
    assert.ok((await app.invoke('history',{id:group.id})).some(m=>m.name===one.name&&m.text==='Respuesta real de Pi'));
    const otherProject=path.join(dir,'grupo-otro-proyecto');fs.mkdirSync(otherProject);
    const again=harness(dir,[otherProject]);await again.ready();
    assert.equal((await again.invoke('status')).groups[0].sessionIds[two.id],group.sessionIds[two.id]);
    assert.ok((await again.invoke('history',{id:group.id})).some(m=>m.text===`@${one.name} Solo para el primero`));
    await again.invoke('prompt',{chatId:group.id,text:`@${two.name} Seguimos por chat sin llamar`});
    await new Promise(r=>setTimeout(r,20));
    assert.equal((await again.invoke('status')).connected,false);
    assert.ok(again.prompts.some(p=>p.args.includes(group.sessionIds[two.id])&&p.text.includes(`@${one.name} Solo para el primero`)));
    await again.invoke('chooseProject',{id:two.id});
    assert.equal((await again.invoke('status')).chats.find(c=>c.id===two.id).project,otherProject);
    await again.invoke('prompt',{chatId:group.id,text:`@${two.name} Ahora desde otra carpeta`});
    assert.ok(again.starts.some(s=>s.cwd===otherProject&&s.args.includes(group.sessionIds[two.id])));
    await again.invoke('join');
    await assert.rejects(again.invoke('chooseProject',{id:two.id}),/salga de la llamada/);
    assert.deepEqual(Array.from((await again.invoke('status')).participantIds),[one.id,two.id]);
    await again.invoke('leave');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
