"""Transcribe a short audio file with the local Moonshine Voice model."""
import os
import sys
from contextlib import redirect_stdout


def main():
    if len(sys.argv) < 2:
        raise ValueError("Falta el archivo de audio que se va a transcribir.")
    import soundfile as sf
    import numpy as np
    from moonshine_voice import Transcriber, get_model_for_language

    language = os.environ.get("TALKTOPI_DICTATION_LANGUAGE", "es").split("-")[0].lower()
    with redirect_stdout(sys.stderr):
        model_path, model_arch = get_model_for_language(language)
        model = Transcriber(model_path, model_arch)
    try:
        samples, sample_rate = sf.read(sys.argv[1], dtype="float32", always_2d=False)
        if samples.ndim > 1:
            samples = samples.mean(axis=1)
        if sample_rate != 16000:
            raise ValueError("El audio debe estar muestreado a 16 kHz.")
        transcript = model.transcribe_without_streaming(np.asarray(samples, dtype=np.float32).tolist(), sample_rate=sample_rate)
        print(" ".join(line.text.strip() for line in transcript.lines).strip())
    finally:
        model.close()


if __name__ == "__main__":
    main()
