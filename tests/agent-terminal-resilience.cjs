const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
test('la terminal del agente limita el historial tanto recibido como restaurado',()=>{
  const terminal=read('src/AgentTerminal.tsx'),window=read('src/TerminalWindow.tsx');
  assert.match(terminal,/\.slice\(-500\)/);
  assert.match(window,/logs\.slice\(-300\)/);
});
test('Pi limita las líneas JSONL, el stderr y el tiempo sin actividad',()=>{
  const rust=read('src-tauri/src/lib.rs');
  assert.match(rust,/read_pi_json_line\(&mut reader, 8_000_000\)/);
  assert.match(rust,/text\.len\(\) > 16_384/);
  assert.match(rust,/Duration::from_secs\(15 \* 60\)/);
  assert.match(rust,/taskkill.*"\/T", "\/F"/s);
});
test('el streaming Electron transmite solo deltas, no retransmite el texto completo',()=>{
  const main=read('electron/main.cjs');
  assert.match(main,/send\('assistant-stream',\{[^}]*delta,time:client\.streamTime\}\)/);
  assert.doesNotMatch(main,/send\('assistant-stream',\{[^}]*text:client\.lastStreamText/);
});
