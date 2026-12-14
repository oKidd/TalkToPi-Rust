"""TalkToPi microphone: JSONL commands in, JSONL events out. Audio never leaves memory."""
import json
import os
import queue
import sys
import threading
import time

for stream in (sys.stdin, sys.stdout, sys.stderr):
    if hasattr(stream, 'reconfigure'):
        stream.reconfigure(encoding='utf-8', errors='replace')

output_lock = threading.Lock()
def emit(kind, **data):
    with output_lock:
        print(json.dumps({'type': kind, **data}, ensure_ascii=False), flush=True)

def main():
    try:
        import numpy as np
        import sounddevice as sd
        from audio_devices import list_input_devices
        from moonshine_voice import Transcriber, get_model_for_language, supported_languages
        from contextlib import redirect_stdout
        language = os.environ.get('TALKTOPI_TRANSCRIPTION_LANGUAGE', 'es').split('-')[0].lower()
        if language not in supported_languages():
            language = 'es'
        with redirect_stdout(sys.stderr):
            model_path, model_arch = get_model_for_language(language, on_progress=lambda fraction, filename: None)
            model = Transcriber(model_path, model_arch, update_interval=0.5)
        try:
            names = json.loads(os.environ.get('TALKTOPI_AGENT_NAMES', '[]'))
            names = [str(name).strip() for name in names if isinstance(name, str) and name.strip()]
            if names: model.set_context(', '.join(names), max_terms=min(64, len(names)))
        except (TypeError, ValueError):
            pass
    except Exception as exc:
        emit('error', message=f'Moonshine Voice: {exc}')
        return 2
    commands = queue.Queue()
    def receive():
        for line in sys.stdin:
            try: commands.put(json.loads(line))
            except ValueError: pass
        commands.put({'type':'stop'})
    threading.Thread(target=receive, daemon=True).start()
    # Keep up to one minute buffered while Moonshine performs synchronous inference.
    frames = queue.Queue(maxsize=600)
    stream = None
    enabled = True
    device = int(os.environ['TALKTOPI_INPUT_DEVICE']) if os.environ.get('TALKTOPI_INPUT_DEVICE') else None
    voice = []
    silence = 0
    voiced = 0
    noise_floor = .001
    level_lock = threading.Lock()
    latest_level = [0.0, 0.0]
    level_stop = threading.Event()
    def capture(data, count, timing, status):
        if enabled:
            block = data[:, 0]
            rms = float(np.sqrt(np.mean(np.square(block))))
            with level_lock:
                latest_level[0] = rms
                latest_level[1] = time.monotonic()
            try: frames.put_nowait(block.copy())
            except queue.Full: pass
    def publish_level():
        speaking = False
        above = below = 0
        while not level_stop.wait(.1):
            with level_lock:
                rms, captured_at = latest_level
            if not enabled or time.monotonic() - captured_at > .25:
                rms = 0.0
            if rms >= .012:
                above += 1; below = 0
                if above >= 2: speaking = True
            elif rms < .007:
                below += 1; above = 0
                if below >= 2: speaking = False
            else:
                above = below = 0
            emit('level', rms=round(rms, 4) if speaking and enabled else 0.0)
    def clear():
        nonlocal voice, silence, voiced
        voice = []
        silence = voiced = 0
        while True:
            try: frames.get_nowait()
            except queue.Empty: break
    def open_mic():
        nonlocal stream
        try:
            stream = sd.InputStream(device=device, samplerate=16000, channels=1, dtype='float32', blocksize=1600, callback=capture)
            stream.start()
            emit('ready', device=str(sd.query_devices(device, 'input')['name']), model='small', language=os.environ.get('TALKTOPI_TRANSCRIPTION_LANGUAGE', 'es'))
        except Exception as exc:
            emit('error', message=f'Micrófono: {exc}')
            stream = None
    emit('model_ready', model='small', language=os.environ.get('TALKTOPI_TRANSCRIPTION_LANGUAGE', 'es'))
    emit('devices', items=list_input_devices(sd))
    threading.Thread(target=publish_level, daemon=True).start()
    retry = 0
    while True:
        try:
            while True:
                cmd = commands.get_nowait()
                kind = cmd.get('type')
                if kind == 'stop':
                    level_stop.set()
                    if stream: stream.close()
                    model.close()
                    return 0
                if kind in ('pause','mute'):
                    enabled = False
                    with level_lock: latest_level[0] = 0.0
                    emit('level', rms=0.0)
                    clear()
                    # Stop capture without destroying the device handle. Closing and
                    # immediately reopening it can fail on Windows after unmuting.
                    if stream and stream.active:
                        try: stream.stop()
                        except Exception as exc:
                            emit('warning', message=f'Micrófono: no se pudo pausar: {exc}')
                            try: stream.close()
                            except Exception: pass
                            stream = None
                if kind == 'resume':
                    clear()
                    with level_lock: latest_level[0] = 0.0
                    enabled = True
                    retry = 0
                    if stream and not stream.active:
                        try:
                            stream.start()
                            emit('state', value='Escuchando')
                        except Exception as exc:
                            emit('warning', message=f'Micrófono: reintentando activar: {exc}')
                            try: stream.close()
                            except Exception: pass
                            stream = None
                if kind == 'device':
                    device = cmd.get('id')
                    if stream: stream.close(); stream = None
                    retry = 0
        except queue.Empty: pass
        if enabled and stream is None and time.monotonic() >= retry:
            open_mic()
            retry = time.monotonic() + 5
        try: block = frames.get(timeout=.1)
        except queue.Empty: continue
        if not enabled: continue
        rms = float(np.sqrt(np.mean(np.square(block))))
        threshold = max(.004, noise_floor * 3)
        if not voice and rms < threshold:
            noise_floor = .98 * noise_floor + .02 * rms
            continue
        voice.append(block)
        if rms >= threshold:
            voiced += 1
            silence = 0
        else: silence += 1
        # Blocks are ~100 ms: wait 2.2 s of silence before sending, and let
        # longer uninterrupted turns run up to 60 s before forcing a segment.
        if len(voice) >= 600 or silence >= 22:
            if voiced >= 4 and enabled:
                emit('state', value='Transcribiendo')
                try:
                    samples = np.concatenate(voice).astype(np.float32)
                    transcript = model.transcribe_without_streaming(samples.tolist(), sample_rate=16000)
                    text = ' '.join(line.text.strip() for line in transcript.lines).strip()
                    if text and enabled: emit('transcript', text=text)
                except Exception as exc: emit('error', message=f'Transcripción: {exc}')
            clear()
            emit('state', value='Escuchando')
        elif voiced >= 4: emit('state', value='Detectando voz')

if __name__ == '__main__':
    try: raise SystemExit(main())
    except Exception as exc:
        emit('error', message=str(exc))
        raise
