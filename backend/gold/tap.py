"""Measure how a piece rings when it is tapped.

This reports what was heard and nothing more. No data yet links the ring of a bangle to its purity,
so a tap never adds to an offer and never blocks one.
"""

import io
from dataclasses import dataclass

import numpy as np
import soundfile as sf

FRAME_S = 0.005
MIN_JUMP = 8  # a tap must be this many times louder than the rest of the recording


class NoTap(Exception):
    """There is no clear tap in the recording. The message is safe to show."""


@dataclass(frozen=True)
class Ring:
    pitch_hz: int
    ring_ms: int


def listen(data: bytes) -> Ring:
    try:
        sound, rate = sf.read(io.BytesIO(data), dtype="float32", always_2d=True, frames=60 * 48_000)
    except Exception:
        raise NoTap("This file could not be opened. Use WAV, FLAC, OGG or MP3.") from None
    sound = np.nan_to_num(sound.mean(axis=1))
    size = max(1, int(FRAME_S * rate))
    count = len(sound) // size
    if count < 20:
        raise NoTap("The recording is too short. Record about one second.")
    loud = np.sqrt((sound[: count * size].reshape(count, size) ** 2).mean(axis=1))
    peak = int(loud.argmax())
    quiet = float(np.percentile(loud, 20))
    if loud[peak] < 1e-4 or loud[peak] < MIN_JUMP * quiet:
        raise NoTap("No clear tap was heard. Record in a quiet room and leave silence after the tap.")

    after = loud[peak:]
    done = np.flatnonzero(after < after[0] / 10)  # 20 dB down
    if not len(done):
        raise NoTap("The sound did not fade. Leave silence after the tap.")

    # Skip the knock itself, then find the strongest pitch in what is left.
    start = (peak + 1) * size
    part = sound[start : start + max(1024, int(done[0]) * size)]
    power = np.abs(np.fft.rfft(part * np.hanning(len(part)), n=max(len(part), 16_384)))
    pitch = np.fft.rfftfreq(max(len(part), 16_384), 1 / rate)
    power[pitch < 150] = 0  # room rumble and mains hum
    return Ring(pitch_hz=int(round(pitch[power.argmax()])), ring_ms=int(round(done[0] * FRAME_S * 1000)))
