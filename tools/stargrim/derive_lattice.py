"""Rebuild seeded native-scale campaign cells from the approved source rigs, never from a preview."""

from pathlib import Path
import subprocess
import tempfile
import zlib

if __package__:
    from . import derive_hostiles
else:
    import derive_hostiles

PACKS = ("mission", "husk", "skitterling")
RIGS = ("husk/Stargrim-Husk-v3", "skitterling/Stargrim-Skitterling-v2")


def derive(stage):
    """Keep Node's access restricted to the verified packs and this invocation's scratch directory."""
    rigs = [(stage / path).resolve() for path in RIGS]
    script = (stage / derive_hostiles.SOURCE).read_text(encoding="utf-8")
    with tempfile.TemporaryDirectory() as folder:
        out = Path(folder).resolve()
        table = out / "hostiles.json"
        table.write_bytes(derive_hostiles.files(script)["hostiles.json"])
        command = ["node", "--permission", *(f"--allow-fs-read={path}" for path in [*rigs, table]),
                   f"--allow-fs-write={out}", "--input-type=commonjs", "-", *rigs, table, out]
        subprocess.run(command, input=Path(__file__).with_name("lattice.cjs.in").read_bytes(), check=True)
        return {name: zlib.compress((out / name).read_bytes(), 6) for name in ("husk.bin", "skitter.bin")}
