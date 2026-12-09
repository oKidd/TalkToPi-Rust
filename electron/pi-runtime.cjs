const fs = require('node:fs');
const path = require('node:path');

const packageRelativeCli = path.join('node_modules', '@earendil-works', 'pi-coding-agent', 'dist', 'bundle', 'cli.js');

function resolvePiInvocation({ args = [], env = process.env, appRoot, resourcesPath, packaged = false, electronPath = process.execPath }) {
  // Explicit override is useful for development and diagnostics, but packaged builds
  // work without it by resolving the CLI shipped in app.asar.unpacked.
  if (env.PI_EXE_PATH) return { command: env.PI_EXE_PATH, args, env };

  const candidates = packaged
    ? [
        resourcesPath && path.join(resourcesPath, 'app.asar.unpacked', packageRelativeCli),
        appRoot && path.join(path.dirname(appRoot), 'app.asar.unpacked', packageRelativeCli),
        appRoot && path.join(appRoot, packageRelativeCli),
      ]
    : [appRoot && path.join(appRoot, packageRelativeCli)];
  const cli = candidates.find(candidate => candidate && fs.existsSync(candidate));
  if (!cli) {
    throw new Error('No se encontró Pi en la distribución de TalkToPi. Reinstala la aplicación o configura PI_EXE_PATH.');
  }

  return {
    command: electronPath,
    args: [cli, ...args],
    env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
  };
}

module.exports = { resolvePiInvocation };
