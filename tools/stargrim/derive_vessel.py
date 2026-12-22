"""Compose the vessel's own theme. The game only plays the resulting PCM."""
from pathlib import Path
import subprocess

PACKS = ()


def derive(stage):
    """The score is the source. There is no external audio pack to download."""
    script = Path(__file__).with_name("vesselTheme.cjs.in").read_bytes()
    theme = subprocess.check_output(["node", "--permission", "--input-type=commonjs", "-"], input=script)
    return {"theme.wav": theme}
