const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

test('las esquinas usan el recorte CSS suavizado, no una máscara nativa escalonada',()=>{
  const main=fs.readFileSync(path.join(__dirname,'../electron/main.cjs'),'utf8');
  const style=fs.readFileSync(path.join(__dirname,'../src/style.css'),'utf8');
  assert.doesNotMatch(main,/setShape\(|applyRoundedWindowShape/);
  assert.match(style,/\.app-shell\{[^}]*border-radius:12px;clip-path:inset\(0 round 12px\)/);
});
