"""Bake the original V3 Flicker calls at 44.1 kHz. The game only plays the resulting PCM."""
from pathlib import Path
import subprocess

PACKS = ()


def derive(stage):
    """The synthesizer is the source. There is no external audio pack to download."""
    script = Path(__file__).with_name("flickerVoice.cjs.in").read_bytes()
    cues = subprocess.check_output(["node", "--permission", "--input-type=commonjs", "-"], input=script)
    return {"cues.bin": cues}
