const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createWriteStream } = require('node:fs');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { path7za } = require('7zip-bin');

const ROOT = path.resolve(__dirname, '..');
const DEST = path.join(ROOT, 'runtime-assets', 'win');
const PYTHON_VERSION = '3.12.10';
const TEMP = path.join(ROOT, '.runtime-downloads');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', windowsHide: true, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${path.basename(command)} terminó con código ${result.status}`);
}

async function download(url, file) {
  console.log(`Descargando ${url}`);
  const response = await fetch(url, { headers: { 'User-Agent': 'TalkToPi-runtime-builder' } });
  if (!response.ok || !response.body) throw new Error(`Descarga fallida (${response.status}): ${url}`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(file));
}

function extract(archive, destination) {
  fs.mkdirSync(destination, { recursive: true });
  run(path7za, ['x', '-y', `-o${destination}`, archive]);
}

async function preparePython() {
  const destination = path.join(DEST, 'python');
  const stamp = path.join(destination, '.talktopi-runtime.json');
  const requirementsHash = require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'whisper', 'requirements.txt'))).digest('hex');
  try {
    const prepared = JSON.parse(fs.readFileSync(stamp, 'utf8'));
    if (prepared.python === PYTHON_VERSION && prepared.requirementsHash === requirementsHash && fs.existsSync(path.join(destination, 'python.exe')) && fs.existsSync(path.join(destination, 'Lib', 'site-packages', 'moonshine_voice')) && fs.existsSync(path.join(destination, 'Lib', 'site-packages', 'kokoro'))) {
      console.log('Python portátil ya está preparado.');
      return;
    }
  } catch {}
  fs.rmSync(destination, { recursive: true, force: true });
  const archive = path.join(TEMP, `python-${PYTHON_VERSION}-embed-amd64.zip`);
  const bootstrap = path.join(TEMP, 'get-pip.py');
  fs.mkdirSync(TEMP, { recursive: true });
  await download(`https://www.python.org/ftp/python/${PYTHON_VERSION}/python-${PYTHON_VERSION}-embed-amd64.zip`, archive);
  extract(archive, destination);

  const pth = path.join(destination, 'python312._pth');
  if (!fs.existsSync(pth)) throw new Error('El paquete embebible de Python no contiene python312._pth.');
  fs.writeFileSync(pth, 'python312.zip\n.\nLib\\site-packages\nimport site\n', 'utf8');
  await download('https://bootstrap.pypa.io/get-pip.py', bootstrap);
  const python = path.join(destination, 'python.exe');
  run(python, [bootstrap, '--disable-pip-version-check']);
  run(python, ['-m', 'pip', 'install', '--disable-pip-version-check', '--no-cache-dir', '--only-binary=:all:', '--target', path.join(destination, 'Lib', 'site-packages'), '-r', path.join(ROOT, 'whisper', 'requirements.txt')]);
  run(python, ['-c', 'import numpy, sounddevice, soundfile, moonshine_voice, gtts, edge_tts, kokoro; from pycaw.pycaw import AudioUtilities; print("Python y dependencias de TalkToPi listas")']);
  fs.writeFileSync(path.join(destination, '.talktopi-runtime.json'), JSON.stringify({python:PYTHON_VERSION,requirementsHash},null,2));
  fs.rmSync(archive, { force: true });
  fs.rmSync(bootstrap, { force: true });
}

async function prepareGit() {
  const destination = path.join(DEST, 'git');
  fs.mkdirSync(TEMP, { recursive: true });
  const releaseResponse = await fetch('https://api.github.com/repos/git-for-windows/git/releases/latest', {headers:{'User-Agent':'TalkToPi-runtime-builder','Accept':'application/vnd.github+json'}});
  if (!releaseResponse.ok) throw new Error(`No se pudo consultar la versión de Git portátil (${releaseResponse.status}).`);
  const release = await releaseResponse.json();
  const asset = release.assets?.find(item => /^PortableGit-[0-9.]+-64-bit\.7z\.exe$/.test(item.name));
  if (!asset) throw new Error(`La versión ${release.tag_name} no publica el instalador portátil esperado.`);
  const stamp = path.join(destination, '.talktopi-runtime.json');
  try {
    const prepared = JSON.parse(fs.readFileSync(stamp, 'utf8'));
    if (prepared.tag === release.tag_name && fs.existsSync(path.join(destination, 'cmd', 'git.exe'))) {
      console.log(`Git portátil ${release.tag_name} ya está preparado.`);
      return;
    }
  } catch {}
  fs.rmSync(destination, { recursive: true, force: true });
  const archive = path.join(TEMP, asset.name);
  await download(asset.browser_download_url, archive);
  extract(archive, destination);
  if (!fs.existsSync(path.join(destination, 'cmd', 'git.exe'))) {
    throw new Error('No se encontró cmd/git.exe en Git portátil extraído.');
  }
  run(path.join(destination, 'cmd', 'git.exe'), ['--version']);
  fs.writeFileSync(stamp, JSON.stringify({tag:release.tag_name,version:asset.name},null,2));
  fs.rmSync(archive, { force: true });
}

async function main() {
  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw new Error('La preparación de runtimes está configurada para compilar el instalador Windows x64 desde Windows x64.');
  }
  fs.mkdirSync(DEST, { recursive: true });
  await preparePython();
  await prepareGit();
  fs.rmSync(TEMP, { recursive: true, force: true });
  console.log('Runtimes portátiles listos en runtime-assets/win.');
}

main().catch(error => {
  console.error(`No se pudieron preparar los runtimes portátiles: ${error.stack || error}`);
  process.exitCode = 1;
});
