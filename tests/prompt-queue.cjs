const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

test('el prompt permanece visible en la cola hasta que el backend confirma la recepción',()=>{
  const app=fs.readFileSync(path.join(__dirname,'../src/App.tsx'),'utf8');
  const electron=fs.readFileSync(path.join(__dirname,'../electron/main.cjs'),'utf8');
  const native=fs.readFileSync(path.join(__dirname,'../src-tauri/src/lib.rs'),'utf8');
  const dispatch=app.slice(app.indexOf('for(const item of localPromptQueue)'),app.indexOf('},[localPromptQueue,status,promptQueueLoaded'));
  assert.ok(dispatch.indexOf("call('prompt'")>=0);
  assert.ok(dispatch.indexOf("call('prompt'")<dispatch.indexOf('replacePromptQueue(promptQueueRef.current.filter'));
  assert.match(dispatch,/No se pudo enviar el prompt; sigue en la cola/);
  assert.match(electron,/client\.activePromptMessageId===id\|\|queue\.some\(item=>item\.id===id\)/);
  assert.match(native,/messages\.iter\(\)\.any\(\|message\| message\["id"\] == user_id\)/);
});
