"""Generate Spanish TTS audio on stdout; engines: edge (distinct voices), google (accents)."""
import asyncio
import sys

ACCENTS = {'com', 'es', 'com.mx', 'com.ar'}
VOICES = {
    'es-ES-ElviraNeural', 'es-ES-AlvaroNeural',
    'es-MX-DaliaNeural', 'es-MX-JorgeNeural',
    'es-AR-ElenaNeural', 'es-AR-TomasNeural',
    'es-CO-SalomeNeural', 'es-CO-GonzaloNeural',
}

async def edge_speech(voice, text):
    import edge_tts
    async for chunk in edge_tts.Communicate(text, voice=voice).stream():
        if chunk['type'] == 'audio':
            sys.stdout.buffer.write(chunk['data'])
            sys.stdout.buffer.flush()

if __name__ == '__main__':
    engine, voice, accent, text = sys.argv[1:5]
    if not text.strip() or len(text) > 450:
        raise SystemExit('Texto inválido')
    if engine == 'edge' and voice in VOICES:
        asyncio.run(edge_speech(voice, text))
    elif engine == 'google' and accent in ACCENTS:
        from gtts import gTTS
        gTTS(text=text, lang='es', tld=accent, slow=False).write_to_fp(sys.stdout.buffer)
    else:
        raise SystemExit('Voz o motor no admitido')
