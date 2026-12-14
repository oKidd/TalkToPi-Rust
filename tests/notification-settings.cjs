const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'../src/App.tsx'),'utf8');
test('la configuración de notificaciones persiste volumen y silencio',()=>{
  assert.match(app,/talktopi-notification-volume/);
  assert.match(app,/talktopi-notifications-enabled/);
  assert.match(app,/notificationSettingsRef\.current\.volume\/100/);
  assert.match(app,/Math\.min\(200,value\)/);
  assert.match(app,/type="range" min="0" max="200"/);
  assert.match(app,/context\.createGain\(\)/);
  assert.match(app,/if\(!notificationSettingsRef\.current\.enabled\|\|notificationSettingsRef\.current\.volume===0\)return/);
});
test('Ajustes ofrece volumen y prueba de sonido para notificaciones',()=>{
  assert.match(app,/settingsTab==='notifications'/);
  assert.match(app,/id="notification-volume"/);
  assert.match(app,/onClick=\{playNotification\}/);
});
