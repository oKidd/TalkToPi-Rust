const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');

test('el dock Tauri no dibuja marco ni fondo de la ventana alrededor de la píldora',()=>{
  const rust=fs.readFileSync(path.join(root,'src-tauri/src/lib.rs'),'utf8');
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const start=rust.indexOf('WebviewUrl::App("index.html?call-dock=1"');
  assert.ok(start>0);
  const dock=rust.slice(start,rust.indexOf('.build()',start));
  assert.match(dock,/\.decorations\(false\)\s*\.shadow\(false\)\s*\.transparent\(true\)/);
  assert.match(html,/html\.dock-window,html\.dock-window body,html\.dock-window #root\{background:transparent!important/);
  assert.match(html,/URLSearchParams\(location.search\)\.has\('call-dock'\)/);
  const css=fs.readFileSync(path.join(root,'src/call-dock-native.css'),'utf8');
  assert.match(css,/\.tauri-dock-pill\{[^}]*border:1px solid/);
});
