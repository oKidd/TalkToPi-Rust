"""List PortAudio microphones that are active Windows capture endpoints."""
import os
import re


def _normalize(name):
    return re.sub(r'\s+', ' ', str(name or '')).strip().casefold()


def active_capture_names():
    """Return active Core Audio capture endpoint names, or None if unavailable."""
    if os.name != 'nt':
        return None
    try:
        from pycaw.pycaw import AudioDevice, AudioUtilities
        endpoints = AudioUtilities.GetDeviceEnumerator().EnumAudioEndpoints(1, 1)  # eCapture, DEVICE_STATE_ACTIVE
        return {
            _normalize(AudioDevice(endpoints.Item(index)).FriendlyName)
            for index in range(endpoints.GetCount())
        }
    except Exception:
        return None


def list_input_devices(sounddevice):
    """Return original PortAudio IDs, filtering inactive Windows endpoints and duplicate names."""
    active_names = active_capture_names()
    devices = sounddevice.query_devices()
    hostapis = sounddevice.query_hostapis()
    wasapi_ids = {index for index, api in enumerate(hostapis) if 'wasapi' in api['name'].casefold()}
    if active_names is not None and not any(
        device['max_input_channels'] > 0 and _normalize(device['name']) in active_names
        for device in devices
    ):
        active_names = None  # PortAudio and Core Audio may format endpoint names differently.
    result = []
    seen = set()
    for index, device in enumerate(devices):
        if device['max_input_channels'] <= 0:
            continue
        # PortAudio also exposes inactive endpoints through MME/DirectSound; WASAPI
        # enumerates the active Windows capture endpoints when Core Audio is unavailable.
        if os.name == 'nt' and active_names is None and wasapi_ids and device['hostapi'] not in wasapi_ids:
            continue
        name = str(device['name'])
        normalized = _normalize(name)
        if active_names is not None and normalized not in active_names:
            continue
        if normalized in seen:
            continue
        seen.add(normalized)
        # PortAudio may return undecodable device-name bytes as lone surrogates.
        # JSON cannot represent those code points (serde_json rejects them).
        safe_name = re.sub(r'[\ud800-\udfff]', '\ufffd', name)
        result.append({'id': index, 'name': safe_name})
    return result
