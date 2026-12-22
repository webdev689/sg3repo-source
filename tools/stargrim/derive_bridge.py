"""Bake the Conquest bridge and the view through its windows from the original volume 4 packs."""

from pathlib import Path
import tempfile

if __package__:
    from . import render_env
else:
    import render_env

PACKS = ("keel", "conquest")
PINS = ("Pillow==13.0.0",)
HERE = Path(__file__).resolve().parent


def derive(stage: Path) -> dict[str, bytes]:
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        output = root / "bridge"
        render_env.run(root, PINS,
                       (HERE / "bake_conquest_bridge.py", stage / "keel", output),
                       (HERE / "bake_conquest_worlds.py", stage / "conquest/Stargrim-Conquest-v3", output / "worlds.png"))
        return {file: (output / file).read_bytes() for file in ("bridge.bin", "bridge.png", "worlds.png")}
