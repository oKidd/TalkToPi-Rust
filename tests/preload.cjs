const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('preload permite todos los eventos que escucha la interfaz', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/App.tsx'), 'utf8');
  const events = [...source.matchAll(/window\.talk\.on\('([^']+)'/g)].map(match => match[1]);
  assert.ok(events.length > 0);
  let bridge;
  const registered = new Set();
  const electron = {
    contextBridge: { exposeInMainWorld: (_name, api) => { bridge = api; } },
    ipcRenderer: {
      on: (name) => { registered.add(name); },
      removeListener: (name) => { registered.delete(name); }
    }
  };
  const preload = fs.readFileSync(path.join(__dirname, '../electron/preload.cjs'), 'utf8');
  vm.runInNewContext(preload, { require: name => name === 'electron' ? electron : require(name) });
  for (const event of events) {
    const unsubscribe = bridge.on(event, () => {});
    assert.ok(registered.has(`talk:${event}`), `${event} no fue registrado`);
    unsubscribe();
    assert.ok(!registered.has(`talk:${event}`));
  }
  assert.throws(() => bridge.on('evento-desconocido', () => {}), /Evento no permitido/);
});
