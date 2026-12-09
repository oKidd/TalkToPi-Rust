"""Persistent Edge Neural TTS worker. JSON Lines input, length-prefixed binary output."""
import asyncio
import json
import struct
import sys

_tasks = {}


def emit(request_id, event, data=b'', error=None):
    header = {'id': request_id, 'event': event, 'length': len(data)}
    if error is not None:
        header['error'] = str(error)[:500]
    encoded = json.dumps(header, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    sys.stdout.buffer.write(struct.pack('>I', len(encoded)))
    sys.stdout.buffer.write(encoded)
    if data:
        sys.stdout.buffer.write(data)
    sys.stdout.buffer.flush()


async def speak(request):
    request_id = request.get('id')
    try:
        text = request.get('text')
        voice = request.get('voice')
        if not isinstance(text, str) or not text.strip() or len(text) > 450:
            raise ValueError('Texto inválido')
        if not isinstance(voice, str) or not voice:
            raise ValueError('Voz no válida')
        import edge_tts
        communicate = edge_tts.Communicate(text, voice=voice)
        emit(request_id, 'started')
        async for chunk in communicate.stream():
            if chunk.get('type') == 'audio' and chunk.get('data'):
                emit(request_id, 'audio', chunk['data'])
        emit(request_id, 'done')
    except asyncio.CancelledError:
        emit(request_id, 'cancelled')
        raise
    except Exception as error:
        emit(request_id, 'error', error=error)


async def read_requests():
    while True:
        line = await asyncio.to_thread(sys.stdin.buffer.readline)
        if not line:
            return
        try:
            request = json.loads(line)
            request_id = request.get('id')
            if request.get('op') == 'cancel':
                task = _tasks.get(request_id)
                if task:
                    task.cancel()
                continue
            if request.get('op') != 'speak' or request_id is None:
                emit(request_id, 'error', error='Solicitud no válida')
                continue
            old = _tasks.get(request_id)
            if old:
                old.cancel()
            _tasks[request_id] = asyncio.create_task(speak(request))
            _tasks[request_id].add_done_callback(lambda _task, key=request_id: _tasks.pop(key, None))
        except Exception as error:
            emit(None, 'error', error=error)


async def main():
    await read_requests()
    tasks = list(_tasks.values())
    for task in tasks:
        task.cancel()
    if tasks:
        await asyncio.gather(*tasks, return_exceptions=True)


if __name__ == '__main__':
    asyncio.run(main())
