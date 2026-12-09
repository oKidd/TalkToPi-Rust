const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function requireFile(file, description) {
  if (!fs.existsSync(file)) throw new Error(`Falta ${description} en el paquete: ${file}`);
}

module.exports = async function verifyWindowsPackage(context) {
  const resources = path.join(context.appOutDir, 'resources');
  const python = path.join(resources, 'runtime', 'python', 'python.exe');
  const git = path.join(resources, 'runtime', 'git', 'cmd', 'git.exe');
  const unpacked = path.join(resources, 'app.asar.unpacked');
  const piCli = path.join(unpacked, 'node_modules', '@earendil-works', 'pi-coding-agent', 'dist', 'bundle', 'cli.js');

  requireFile(python, 'Python portátil');
  requireFile(git, 'Git portátil');
  requireFile(piCli, 'CLI empaquetado de Pi');
  for (const file of ['dictation_worker.py', 'worker.py', 'tts.py', 'requirements.txt']) {
    requireFile(path.join(unpacked, 'whisper', file), `archivo de voz ${file}`);
  }

  const imports = spawnSync(python, ['-c', 'import numpy, sounddevice, soundfile, moonshine_voice, gtts, edge_tts, kokoro; from pycaw.pycaw import AudioUtilities'], { encoding: 'utf8', windowsHide: true });
  if (imports.error || imports.status !== 0) {
    throw new Error(`Falló la prueba de dependencias de voz en el runtime empaquetado: ${imports.stderr || imports.error || imports.status}`);
  }
  const gitCheck = spawnSync(git, ['--version'], { encoding: 'utf8', windowsHide: true });
  if (gitCheck.error || gitCheck.status !== 0) {
    throw new Error(`Falló la prueba de Git portátil: ${gitCheck.stderr || gitCheck.error || gitCheck.status}`);
  }
  console.log(`Paquete autónomo verificado: Python/voz, Git portátil y Pi (${gitCheck.stdout.trim()}).`);
};
