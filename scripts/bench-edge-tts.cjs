const { spawn } = require('node:child_process');
const { resolve } = require('node:path');
const { performance } = require('node:perf_hooks');

const root = resolve(__dirname, '..');
const options = Object.fromEntries(process.argv.slice(2).map((arg) => {
  const index = arg.indexOf('=');
  return index < 0 ? [arg.replace(/^--/, ''), 'true'] : [arg.slice(2, index), arg.slice(index + 1)];
}));
const python = options.python || process.env.TALKTOPI_PYTHON || 'python';
const voice = options.voice || 'es-ES-ElviraNeural';
const text = options.text || 'Hola. Esta es una prueba de latencia de la síntesis de voz Edge Neural.';
const runs = Math.max(1, Math.min(10, Number(options.runs) || 3));

function oneShot() {
  return new Promise((resolveRun, reject) => {
    const start = performance.now();
    let firstByteAt = 0;
    let bytes = 0;
    let stderr = '';
    const child = spawn(python, ['-u', resolve(root, 'whisper/tts.py'), 'edge', voice, 'es', text], {
      cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', (chunk) => {
      if (!firstByteAt) firstByteAt = performance.now();
      bytes += chunk.length;
    });
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk.toString()).slice(-2000); });
    child.once('error', reject);
    child.once('close', (code) => code === 0
      ? resolveRun({ firstByteMs: Math.round(firstByteAt - start), totalMs: Math.round(performance.now() - start), bytes })
      : reject(Error(stderr.trim() || `tts.py salió con código ${code}`)));
  });
}

function persistentWorker() {
  const child = spawn(python, ['-u', resolve(root, 'whisper/edge_tts_worker.py')], {
    cwd: root, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
  });
  let buffer = Buffer.alloc(0);
  let stderr = '';
  let nextId = 0;
  const pending = new Map();
  child.stderr.on('data', (chunk) => { stderr = (stderr + chunk.toString()).slice(-2000); });
  child.once('error', (error) => {
    for (const item of pending.values()) item.reject(error);
    pending.clear();
  });
  child.stdout.on('data', (chunk) => {
    buffer = buffer.length ? Buffer.concat([buffer, chunk]) : Buffer.from(chunk);
    for (;;) {
      if (buffer.length < 4) return;
      const headerLength = buffer.readUInt32BE(0);
      if (headerLength < 2 || headerLength > 65536) return child.kill();
      if (buffer.length < 4 + headerLength) return;
      let header;
      try { header = JSON.parse(buffer.toString('utf8', 4, 4 + headerLength)); }
      catch { return child.kill(); }
      const dataLength = Number(header.length) || 0;
      const frameLength = 4 + headerLength + dataLength;
      if (buffer.length < frameLength) return;
      const data = dataLength ? Buffer.from(buffer.subarray(4 + headerLength, frameLength)) : Buffer.alloc(0);
      buffer = buffer.subarray(frameLength);
      const item = pending.get(String(header.id));
      if (!item) continue;
      if (header.event === 'audio') {
        if (!item.firstByteAt) item.firstByteAt = performance.now();
        item.chunks.push(data);
        item.bytes += data.length;
      } else if (header.event === 'error') {
        pending.delete(String(header.id));
        item.reject(Error(header.error || stderr || 'Edge TTS falló'));
      } else if (header.event === 'done') {
        pending.delete(String(header.id));
        item.resolve({
          firstByteMs: Math.round(item.firstByteAt - item.start),
          totalMs: Math.round(performance.now() - item.start),
          bytes: item.bytes,
          audio: Buffer.concat(item.chunks, item.bytes),
        });
      }
    }
  });
  return {
    child,
    request() {
      const id = String(++nextId);
      return new Promise((resolveRun, reject) => {
        pending.set(id, { start: performance.now(), firstByteAt: 0, chunks: [], bytes: 0, resolve: resolveRun, reject });
        child.stdin.write(JSON.stringify({ op: 'speak', id, voice, text }) + '\n');
      });
    },
  };
}

(async () => {
  const worker = persistentWorker();
  await new Promise((resolveRun, reject) => {
    worker.child.once('spawn', resolveRun);
    worker.child.once('error', reject);
  });
  try {
    const before = [];
    for (let i = 0; i < runs; i++) before.push(await oneShot());
    const after = [];
    for (let i = 0; i < runs; i++) {
      const result = await worker.request();
      after.push({ firstByteMs: result.firstByteMs, totalMs: result.totalMs, bytes: result.bytes });
    }
    const median = (rows) => {
      const values = (key) => rows.map((row) => row[key]).sort((a, b) => a - b);
      const pick = (items) => items.length % 2 ? items[Math.floor(items.length / 2)] : Math.round((items[items.length / 2 - 1] + items[items.length / 2]) / 2);
      return { firstByteMs: pick(values('firstByteMs')), totalMs: pick(values('totalMs')) };
    };
    const beforeMedian = median(before);
    const afterMedian = median(after);
    console.log(JSON.stringify({
      voice, runs, text, before, after,
      median: {
        before: beforeMedian,
        persistentWorker: afterMedian,
        improvementPercent: {
          firstByte: Math.round((1 - afterMedian.firstByteMs / beforeMedian.firstByteMs) * 100),
          total: Math.round((1 - afterMedian.totalMs / beforeMedian.totalMs) * 100),
        },
      },
      note: 'Prueba real contra edge-tts/Microsoft; el worker persistente ya está iniciado. No incluye TTFT del LLM ni tiempo hasta sonido audible en Chromium.',
    }, null, 2));
  } finally {
    worker.child.stdin.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
