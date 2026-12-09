"""Return PortAudio microphone names and IDs without loading Whisper."""
import json
import os
import sys

# Embedded Python's python312._pth may omit the script directory from sys.path.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import sounddevice as sd
from audio_devices import list_input_devices
# Keep stdout ASCII: Windows Python may use a legacy console code page.
print(json.dumps({'default': int(sd.default.device[0]), 'items': list_input_devices(sd)}, ensure_ascii=True))
