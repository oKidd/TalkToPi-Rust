const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
test('el splash oculta el sidebar hasta que comienza la transición de salida',()=>{
  assert.match(html,/body:has\(#boot-splash:not\(\.fade\)\) #root\{visibility:hidden\}/);
  assert.match(html,/#boot-splash\{position:fixed;inset:0;z-index:2147483647;/);
});
