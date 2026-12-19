"""Shared workspace for the offline renderers."""

import os
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]


def workspace(path):
    root = Path(path).expanduser().resolve()
    if root.is_relative_to(REPO):
        raise ValueError("Choose an audio output directory outside the checkout")
    for name in ("masters", "qa", "compose"):
        (root / name).mkdir(parents=True, exist_ok=True)
    return root


ROOT = workspace(os.environ.get("STARGRIM_STUDIO", REPO.parent / "stargrim-studio-v15"))
