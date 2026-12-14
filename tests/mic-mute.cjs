const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const worker=fs.readFileSync(path.join(__dirname,'../whisper/worker.py'),'utf8');
test('el botón del micrófono envía el estado explícito y actualiza la interfaz al instante',()=>{
  const app=fs.readFileSync(path.join(__dirname,'../src/App.tsx'),'utf8');
  const electron=fs.readFileSync(path.join(__dirname,'../electron/main.cjs'),'utf8');
  const native=fs.readFileSync(path.join(__dirname,'../src-tauri/src/lib.rs'),'utf8');
  assert.match(app,/call<Status>\('mute',\{muted\}\)/);
  assert.match(app,/setStatus\(current=>\(\{\.\.\.current,muted\}\)\)/);
  assert.match(electron,/case 'mute':muted=!!data\?\.muted/);
  assert.match(native,/"toggleMute" \| "mute"/);
});

test('silenciar detiene captura y reactivar reutiliza el dispositivo sin volver a abrirlo',()=>{
  const pause=worker.slice(worker.indexOf("if kind in ('pause','mute'):"),worker.indexOf("if kind == 'resume':"));
  const resume=worker.slice(worker.indexOf("if kind == 'resume':"),worker.indexOf("if kind == 'device':"));
  assert.match(pause,/if stream and stream\.active:[\s\S]*?stream\.stop\(\)/);
  assert.match(resume,/if stream and not stream\.active:[\s\S]*?stream\.start\(\)/);
  assert.match(resume,/enabled = True/);
});
