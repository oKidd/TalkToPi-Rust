const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const isolatedSettingsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'talktopi-permission-suite-'));
process.env.TALKTOPI_APP_SETTINGS_FILE = path.join(isolatedSettingsDir, 'settings.json');
fs.writeFileSync(process.env.TALKTOPI_APP_SETTINGS_FILE, '{}');
process.once('exit', () => fs.rmSync(isolatedSettingsDir, { recursive: true, force: true }));

async function captureHandler() {
  const { default: register } = await import('../electron/permission-gate.mjs');
  let handler;
  register({ on: (name, callback) => { if (name === 'tool_call') handler = callback; } });
  return input => handler(input.event, input.context);
}

test('permission gate pide confirmación y bloquea por defecto una acción destructiva', async () => {
  const check = await captureHandler();
  let shown = '';
  const result = await check({
    event: { toolName: 'bash', input: { command: 'Remove-Item -Recurse C:\\important' } },
    context: { cwd: 'C:\\project', hasUI: true, ui: { confirm: async (title, message) => { shown = `${title}\n${message}`; return false; } } },
  });
  assert.match(shown, /Remove-Item/);
  assert.equal(result.block, true);
});

test('permission gate confirma escrituras fuera del proyecto y no interrumpe comandos normales', async () => {
  const check = await captureHandler();
  let confirmations = 0;
  const context = { cwd: 'C:\\project', hasUI: true, ui: { confirm: async () => { confirmations++; return true; } } };
  const normal = await check({ event: { toolName: 'bash', input: { command: 'git status --short' } }, context });
  assert.equal(normal, undefined);
  const outside = await check({ event: { toolName: 'write', input: { path: '..\\notes.txt' } }, context });
  assert.equal(outside, undefined);
  assert.equal(confirmations, 1);
});

test('Permitir siempre evita confirmaciones sensibles y lee el ajuste persistido', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'talktopi-permission-'));
  const settingsPath = path.join(directory, 'settings.json');
  try {
    fs.writeFileSync(settingsPath, JSON.stringify({ allowSensitiveActionsAlways: true }));
    const moduleUrl = pathToFileURL(path.resolve(__dirname, '../electron/permission-gate.mjs')).href;
    const script = `import register from ${JSON.stringify(moduleUrl)}; let handler; register({on:(name,callback)=>{if(name==='tool_call')handler=callback;}}); const result=await handler({toolName:'bash',input:{command:'sudo reboot'}},{cwd:'/project',hasUI:true,ui:{confirm:async()=>{throw Error('should not prompt');}}}); process.stdout.write(JSON.stringify(result??null));`;
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', env: { ...process.env, TALKTOPI_APP_SETTINGS_FILE: settingsPath } });
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stdout, 'null');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('sin una interfaz para aprobar, la acción peligrosa se bloquea', async () => {
  const check = await captureHandler();
  const result = await check({ event: { toolName: 'bash', input: { command: 'sudo reboot' } }, context: { cwd: '/project', hasUI: false } });
  assert.equal(result.block, true);
});
