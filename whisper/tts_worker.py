"""Long-lived local Kokoro TTS worker. Requests and responses use JSON Lines on stdio."""
import base64
import contextlib
import io
import json
import re
import sys

KOKORO_VOICES = {
    'es-MX-DaliaNeural': 'ef_dora',
    'es-MX-JorgeNeural': 'em_alex',
    'es-ES-ElviraNeural': 'ef_dora',
    'es-ES-AlvaroNeural': 'em_santa',
    'es-AR-ElenaNeural': 'ef_dora',
    'es-AR-TomasNeural': 'em_alex',
    'es-CO-SalomeNeural': 'ef_dora',
    'es-CO-GonzaloNeural': 'em_santa',
}
_pipeline = None


def kokoro_audio(voice, text):
    global _pipeline
    import numpy as np
    import soundfile as sf
    if _pipeline is None:
        from kokoro import KPipeline
        with contextlib.redirect_stdout(sys.stderr):
            _pipeline = KPipeline(lang_code='e')
    voice_name = KOKORO_VOICES.get(voice, 'ef_dora')
    chunks = []
    sentences = [part.strip() for part in re.split(r'(?<=[.!?;:])\s+|\n+', text.strip()) if part.strip()]
    with contextlib.redirect_stdout(sys.stderr):
        for sentence in sentences or [text]:
            for _graphemes, _phonemes, audio in _pipeline(sentence, voice=voice_name, speed=1.0):
                if audio is None:
                    continue
                if hasattr(audio, 'detach'):
                    audio = audio.detach().cpu().numpy()
                chunks.append(np.asarray(audio, dtype=np.float32).reshape(-1))
    if not chunks:
        raise ValueError('Kokoro no generó audio')
    samples = np.concatenate(chunks) if len(chunks) > 1 else chunks[0]
    output = io.BytesIO()
    sf.write(output, samples, 24000, format='WAV', subtype='PCM_16')
    return output.getvalue()


def main():
    for line in sys.stdin:
        request = {}
        try:
            request = json.loads(line)
            text = request.get('text', '')
            if not isinstance(text, str) or not text.strip() or len(text) > 450:
                raise ValueError('Texto inválido')
            audio = kokoro_audio(request.get('voice', ''), text)
            if not audio:
                raise ValueError('Kokoro no devolvió audio')
            response = {'id': request['id'], 'audio': base64.b64encode(audio).decode('ascii')}
        except Exception as error:
            response = {'id': request.get('id'), 'error': str(error)}
        sys.stdout.write(json.dumps(response, ensure_ascii=False) + '\n')
        sys.stdout.flush()


if __name__ == '__main__':
    main()
