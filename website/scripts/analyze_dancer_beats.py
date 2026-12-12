"""
finds the beat in each dancers-view clip and writes it to data/dancerBeats.json, so the
display can speed each clip up or slow it down to land its dance moves on the live beat.

the clips on the site are silent, so this reads the audio of the same stretch of each
clip's source in input/disco/ (the song the dancers are dancing to). every clip holds one
steady tempo, so a clip's beat is just a bpm and the time of its first beat: librosa's
beat tracker gives a rough grid, then a fine search over tempo and phase moves it onto the
onset peaks. a source with no audio (attire1) has no beat, and the display plays it at its
own speed.

needs librosa (pip install librosa, on a python librosa supports) and ffmpeg on the path.

usage (from anywhere): python website/scripts/analyze_dancer_beats.py
"""

import json
import subprocess
from pathlib import Path

import librosa
import numpy as np

REPO_DIR = Path(__file__).resolve().parent.parent.parent
SOURCE_DIR = REPO_DIR / "input" / "disco"
OUTPUT_PATH = REPO_DIR / "website" / "data" / "dancerBeats.json"

# clip name -> (source file, start s, end s); None for a clip cut from its whole source.
# must match the cuts in the dancers table in website/docs/DISPLAY.md
CLIPS: dict[str, tuple[str, float | None, float | None]] = {
    "attire1": ("attire1.mp4", None, None),
    "attire2": ("attire2.mp4", None, None),
    "attire3": ("attire3.mp4", None, None),
    "soul-train-purple": ("soul train.mp4", 1.2, 13.0),
    "soul-train-yellow-suits": ("soul train.mp4", 33.0, 39.2),
    "soul-train-splits": ("soul train.mp4", 64.1, 74.2),
    "soul-train-green-shirt": ("soul train.mp4", 108.5, 118.3),
    "soul-train-floor": ("soul train.mp4", 118.6, 125.9),
    "kid-dancing": ("kid_dancing.mp4", None, None),
    "john": ("john.mp4", None, None),
    "pulp3": ("pulp3.mp4", None, None),
    "pulp4": ("pulp4.mp4", None, None),
    "nathan": ("nathan.mp4", None, None),
    "crip-walk": ("crip_walk.mp4", None, None),
    "dawg": ("dawg.mp4", None, None),
    "viking": ("viking.mp4", None, None),
}

SAMPLE_RATE_HZ = 22050
# ~6 ms onset frames, so the phase search can place a beat finer than librosa's default hop
HOP_SAMPLES = 128
# rms below this is a silent track
SILENCE_RMS = 1e-3
# the fine search tries tempos this far either side of librosa's, in this many steps
TEMPO_SEARCH_FRACTION = 0.02
TEMPO_SEARCH_STEPS = 81
SECONDS_PER_MINUTE = 60.0


def load_audio(source: str, start_s: float | None, end_s: float | None) -> np.ndarray:
    """decodes a stretch of a source's audio to mono float samples."""
    trim = ["-ss", str(start_s), "-to", str(end_s)] if start_s is not None else []
    command = ["ffmpeg", "-v", "error", *trim, "-i", str(SOURCE_DIR / source)]
    command += ["-ac", "1", "-ar", str(SAMPLE_RATE_HZ), "-f", "f32le", "-"]
    result = subprocess.run(command, capture_output=True, check=True)
    return np.frombuffer(result.stdout, dtype=np.float32)


def grid_score(onsets: np.ndarray, period_frames: float, first_frame: float) -> float:
    """mean onset strength at the beats of a grid that runs the length of the clip."""
    beats = np.arange(first_frame, onsets.size - 1, period_frames)
    return float(np.interp(beats, np.arange(onsets.size), onsets).mean())


def find_beat(samples: np.ndarray) -> tuple[float, float]:
    """finds a clip's tempo and first beat.

    returns:
        (bpm, first beat s), the first beat within one beat of the clip's start.
    """
    # the tracker's tempo is only sound at its own hop, so the rough grid comes from that
    # and only the fine search uses the short-hop onsets
    beat_times = librosa.beat.beat_track(y=samples, sr=SAMPLE_RATE_HZ, units="time", trim=False)[1]
    # the tracker's beats at either end are the least sure, so the rough grid leaves them out
    inner = beat_times[1:-1]
    rough_period_s, _ = np.polyfit(np.arange(inner.size), inner, 1)
    frame_s = HOP_SAMPLES / SAMPLE_RATE_HZ
    rough_period = rough_period_s / frame_s
    onsets = librosa.onset.onset_strength(y=samples, sr=SAMPLE_RATE_HZ, hop_length=HOP_SAMPLES)

    best = (0.0, rough_period, 0.0)
    for period in rough_period * np.linspace(1 - TEMPO_SEARCH_FRACTION, 1 + TEMPO_SEARCH_FRACTION, TEMPO_SEARCH_STEPS):
        for first in np.arange(0, period, 1.0):
            score = grid_score(onsets, period, first)
            if score > best[0]:
                best = (score, period, first)
    _, period_frames, first_frame = best
    return SECONDS_PER_MINUTE / (period_frames * frame_s), first_frame * frame_s


def main() -> None:
    beats = {}
    for name, (source, start_s, end_s) in CLIPS.items():
        samples = load_audio(source, start_s, end_s)
        if np.sqrt(np.mean(samples**2)) < SILENCE_RMS:
            print(f"{name}: silent, no beat")
            continue
        bpm, first_beat_s = find_beat(samples)
        beats[name] = {"bpm": round(bpm, 2), "first_beat_s": round(first_beat_s, 3)}
        print(f"{name}: {bpm:.1f} bpm, first beat {first_beat_s:.3f} s")
    OUTPUT_PATH.write_text(json.dumps(beats, indent=2) + "\n")


if __name__ == "__main__":
    main()
