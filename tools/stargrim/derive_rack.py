"""Extract the original Traversal v5 passive Boost Pack overlays for the mission."""

from hashlib import sha256
from pathlib import Path
import struct
import subprocess
import zlib

from derive_raum import PNG, chunk

PACKS = ("motion",)
SOURCE = "motion/Shared/Traversal"
MODULES = (
    "gait gait-rigs rig equipment pixels weapons packs loadout first aim low-first "
    "travel runtime actions low sequence skid stage load"
).split()
ASSETS = (
    "factions.json Crimson.bin Jovian.bin Saturnian.bin Dorset.bin "
    "First/views.json First/views.bin LowFirst/combat.json LowFirst/combat.bin"
).split()
SHA256 = "a75bb64a1a742911260cd9b8b710dfa7060bc044e84c9473535649de6fcaddc3"

# Keep only the transparent equipment plane. The original drawGear runs
# the spine mount, arm and helmet depth tests, and the pack painter itself.
# Remove empty margins after projection, keeping every pixel at native scale.
RENDER = b"""
const {gait, motions} = require('./Source/gait.cjs');
const {create} = require('./Source/runtime.cjs');
const data = require('./Source/load.cjs').load();
const pitch = 4 * 8 * 48 * 4 + 1;
const image = Buffer.alloc(pitch * 54 * 48);
function cell(row, faction, d, overlay) {
  for (let i = 0; i < overlay.length; ++i) {
    if (!overlay[i]) continue;
    const x = i % 96 - 24, y = Math.floor(i / 96) - 16;
    if (x < 0 || x >= 48 || y < 0 || y >= 48) throw Error('Clipped native pack');
    image.writeUInt32LE(overlay[i], 1 + pitch * (row * 48 + y) + 4 * ((8 * faction + d) * 48 + x));
  }
}
for (let faction = 0; faction < 4; ++faction) {
  const options = {faction, pack:'boost', armed:false, helmet:0};
  const draw = gait(data, options);
  for (let d = 0; d < 8; ++d) {
    let row = 0;
    for (const id of ['idle', 'walk', 'sprint'])
      for (let f = 0; f < motions[id].frames; ++f)
        cell(row++, faction, d, draw(id, f, d).overlay);
    if (row !== 29) throw Error('Unexpected Traversal gait');
    const clip = create(data, {...options, d});
    cell(row++, faction, d, clip('low').raw(0).overlay);
    // The armed body uses this same spine. A normal jump has no jets, but the mount must
    // follow compression and landing as well as flight, including the first tap of a boost.
    const jump = clip('jump');
    if (jump.frames !== 24) throw Error('Unexpected Traversal jump');
    for (let f = 0; f < jump.frames; ++f) cell(row++, faction, d, jump.raw(f).overlay);
  }
}
process.stdout.write(image);
"""


def bake(base: Path) -> dict[str, bytes]:
    files = [base / "Source" / (name + ".cjs") for name in MODULES]
    files.extend(base / "Assets" / name for name in ASSETS)
    if sha256(b"".join(sha256(f.read_bytes()).digest() for f in files)).hexdigest() != SHA256:
        raise ValueError("Expected the original Traversal v5 equipment renderer and layers")
    rows = subprocess.check_output(
        ["node", "--permission", "--allow-fs-read=.", "--input-type=commonjs", "-"], cwd=base, input=RENDER
    )
    width, height = 32 * 48, 54 * 48
    if len(rows) != (4 * width + 1) * height:
        raise ValueError("Incomplete Boost Pack atlas")
    header = struct.pack(">II5B", width, height, 8, 6, 0, 0, 0)
    image = PNG + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b"")
    return {"boost.png": image}


def derive(stage: Path) -> dict[str, bytes]:
    return bake(stage / SOURCE)
