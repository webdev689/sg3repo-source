"""Build the native Flicker v3 cells using Husk v3's shared anatomy and wardrobe."""

from pathlib import Path
import shutil
import subprocess
import tempfile
import zlib

PACKS = ("husk",)
SOURCE = Path(__file__).with_name("flicker")


def derive(stage):
    """Only the approved rig and the source modules here are visible to Node."""
    husk = stage / "husk/Stargrim-Husk-v3/src"
    with tempfile.TemporaryDirectory() as folder:
        out = Path(folder).resolve()
        for name in ("pixel.cjs", "cuts.cjs", "field.cjs", "wardrobe.json"):
            shutil.copyfile(husk / name, out / name)
        for path in SOURCE.glob("*.cjs.in"):
            shutil.copyfile(path, out / path.stem)

        # The V3 rigs share falls and the base skeleton. Flicker has a wider,
        # braced stance and uses the same joint solvers for its fused forearms.
        base = (husk / "pose.cjs").read_text(encoding="utf-8")
        base = base.replace("r*5.48,4.1,main?2.05:-3.02", "r*6.67,4.1,main?5.32:-5.84")
        base += "\nmodule.exports={pose,falls,ease,ramp,pulse,blend,armIK,articulateBody,hinge}\n"
        (out / "base.cjs").write_text(base, encoding="utf-8")
        fall = (husk / "fall.cjs").read_text(encoding="utf-8")
        (out / "fall.cjs").write_text(fall.replace("'./husk.cjs'", "'./flicker.cjs'"), encoding="utf-8")

        command = ["node", "--permission", f"--allow-fs-read={out}", out / "bake.cjs"]
        raw = subprocess.run(command, stdout=subprocess.PIPE, check=True).stdout
        return {"flicker.bin": zlib.compress(raw, 6)}
