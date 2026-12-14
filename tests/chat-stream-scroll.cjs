const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');

test('el botón de volver abajo sigue la posición real y el streaming respeta esa misma posición',()=>{
  const app=fs.readFileSync(path.join(root,'src/App.tsx'),'utf8');
  const css=fs.readFileSync(path.join(root,'src/dm.css'),'utf8');
  assert.match(app,/,atBottom=element\.scrollHeight-element\.scrollTop-element\.clientHeight<=16;chatScrollAtBottom\.current=atBottom;setShowScrollToLatest\(!atBottom\)/);
  assert.match(app,/onClick=\{scrollToLatestMessage\}/);
  assert.match(app,/container\.scrollTop=container\.scrollHeight/);
  assert.doesNotMatch(app,/userScrollingUp|onWheelCapture|onTouchMove/);
  assert.match(app,/followScroll=\{chatScrollAtBottom\}/);
  assert.match(app,/container&&followScroll\.current\)container\.scrollTop=container\.scrollHeight/);
  assert.match(css,/\.dm-messages\{[^}]*overflow-anchor:none/);
});
