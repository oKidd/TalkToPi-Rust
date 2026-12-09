const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { resolvePiInvocation } = require('../electron/pi-runtime.cjs');

function putCli(root) {
  const cli = path.join(root, 'node_modules', '@earendil-works', 'pi-coding-agent', 'dist', 'bundle', 'cli.js');
  fs.mkdirSync(path.dirname(cli), { recursive: true });
  fs.writeFileSync(cli, '// bundled Pi CLI');
  return cli;
}

test('Pi se resuelve desde node_modules en desarrollo y hereda los argumentos', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'talktopi-dev-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cli = putCli(root);
  const invocation = resolvePiInvocation({ args: ['--mode', 'rpc'], env: {}, appRoot: root, electronPath: '/electron' });
  assert.equal(invocation.command, '/electron');
  assert.deepEqual(invocation.args, [cli, '--mode', 'rpc']);
  assert.equal(invocation.env.ELECTRON_RUN_AS_NODE, '1');
});

test('Pi empaquetado se resuelve desde resources/app.asar.unpacked sin PATH', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'talktopi-package-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const resources = path.join(root, 'resources');
  const appRoot = path.join(resources, 'app.asar');
  const cli = putCli(path.join(resources, 'app.asar.unpacked'));
  const invocation = resolvePiInvocation({ args: ['--list-models'], env: {}, appRoot, resourcesPath: resources, packaged: true, electronPath: '/installed/TalkToPi.exe' });
  assert.equal(invocation.command, '/installed/TalkToPi.exe');
  assert.deepEqual(invocation.args, [cli, '--list-models']);
  assert.equal(invocation.env.ELECTRON_RUN_AS_NODE, '1');
});

test('PI_EXE_PATH conserva prioridad como override explícito', () => {
  const env = { PI_EXE_PATH: '/custom/pi', KEEP: 'yes' };
  const invocation = resolvePiInvocation({ args: ['--version'], env, appRoot: '/missing', packaged: true });
  assert.equal(invocation.command, '/custom/pi');
  assert.deepEqual(invocation.args, ['--version']);
  assert.equal(invocation.env.KEEP, 'yes');
});

test('si falta el CLI empaquetado, informa el problema en vez de intentar usar Pi del PATH', () => {
  assert.throws(() => resolvePiInvocation({ env: {}, appRoot: '/missing/app.asar', resourcesPath: '/missing', packaged: true }), /No se encontró Pi en la distribución/);
});
