"""Model the approved Meerkat with the Panther's own workshop, on the Panther's own paint sheet.

`meerkat.cjs.in` is the trial's model and `meerkat_bake.cjs.in` its paint, light bake and pack. The pack supplies the
workshop's solids and the sheet's tiles, and the page the running gear and the belt it solves.
"""

from pathlib import Path
import subprocess
import tempfile

PACKS = ("vehicle",)
HERE = Path(__file__).resolve().parent
GAUGE = HERE.parents[1] / "client/src/mission/field/meerkatGauge.ts"


def derive(stage):
    """Keep Node's access restricted to the three files it reads and this invocation's scratch directory."""
    workshop = (stage / "vehicle/vehicle").resolve()
    sources = [workshop / "src/geometry.cjs", workshop / "build/Panther.json", GAUGE]
    script = b"\n".join((HERE / name).read_bytes() for name in ("meerkat_bake.cjs.in", "meerkat.cjs.in"))
    with tempfile.TemporaryDirectory() as folder:
        out = Path(folder).resolve() / "exterior.bin"
        command = ["node", "--permission", *(f"--allow-fs-read={path}" for path in sources),
                   f"--allow-fs-write={out}", "--input-type=commonjs", "-", *sources, out]
        subprocess.run(command, input=script, check=True)
        return {out.name: out.read_bytes()}
