const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Cuentas desvinculadas solo se conectan desde el selector y las vinculadas pueden desconectarse', () => {
  const electron = read('electron/main.cjs');
  const tauri = read('src-tauri/src/lib.rs');
  const ui = read('src/App.tsx');
  assert.match(electron, /knownPiProviders\.some\(\(\[id\]\)=>id===provider\)/);
  assert.match(electron, /piInvocation\(\['auth','login',provider\]\)/);
  assert.match(electron, /Start-Process -FilePath/);
  assert.match(electron, /case 'piLogout'/);
  assert.match(electron, /send\('pi-login-finished',\{provider,/);
  assert.match(tauri, /auth login \{provider\}/);
  assert.match(tauri, /Start-Process -FilePath/);
  assert.match(tauri, /"piLogout" =>/);
  assert.match(tauri, /emit\("talk:pi-login-finished", json!\(\{"provider":provider/);
  assert.match(ui, /provider\.status==='ready'&&<button/);
  assert.match(ui, /onClick=\{\(\)=>void disconnectPiProvider\(provider\)\}/);
  assert.match(ui, /availableToConnect\.map\(item=>/);
  assert.match(ui, /startPiLogin\(connectTarget\)/);
  assert.match(ui, /window\.talk\.on\('pi-login-finished'/);
  assert.match(ui, /void refreshProviderAuth\(\)/);
  assert.match(read('electron/preload.cjs'), /'pi-login-finished'/);
});

test('Cuentas Vinculadas se comprueba cada dos segundos solo mientras está visible', () => {
  const ui = read('src/App.tsx');
  assert.match(ui, /if\(!settingsOpen\|\|settingsTab!=='providers'\)return/);
  assert.match(ui, /setInterval\(\(\)=>\{if\(!document.hidden\)void refreshProviderAuth\(\);\},2000\)/);
  assert.match(ui, /if\(providerCheckInFlight.current\)return/);
  assert.doesNotMatch(ui, /Actualizar estado/);
});

test('Modelos ofrece proveedor vinculado primero y solo sus modelos reales', () => {
  const ui = read('src/App.tsx');
  assert.match(ui, /providerAuth.filter\(item=>item.status==='ready'\)/);
  assert.match(ui, /piModels.filter\(model=>model.provider===modelProvider\)/);
  assert.match(ui, /id="pi-provider"/);
  assert.match(ui, /id="pi-model"/);
  assert.match(ui, /function changeModelProvider\(provider:string\)\{setChosenModelProvider\(provider\);\}/);
  assert.match(ui, /Modelo actual: \{status.modelPreference\}/);
  assert.doesNotMatch(ui, /Modelo predeterminado de Pi/);
  const translations=read('src/i18n.ts');
  assert.match(translations, /piAgents:'PROVEEDORES',piModel:'Modelos',piAccounts:'Cuentas Vinculadas'/);
});
