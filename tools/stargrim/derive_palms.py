"""Bake the open and cupped palms from the original Jovian reload painter.

Each 128×108 cell has its palm at (96, 20). The open hand comes first.
Rows follow the six weapon appearances, then the original steel relief.
"""

from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import struct
import subprocess
import zlib

from derive_raum import PNG, chunk

PACKS = ("master",)
SOURCE = Path("master/Stargrim-Assets-v1.84.0/Shared/Weapons")
PAINTER = "6c6ccf2437960627d4b8b920b07ba7beed80e6660c7eb3651c0eb62d85d138b8"
REACH = "a40a4b8974e3f618f81fff5611a8767f803386cca1016315216bbc04a95b150c"
MANIFEST = "ee18c3c7d4d739a5c98694c486720f910143245eac108272633747d2e1d72a01"
WIDTH, HEIGHT = 2 * 128, 7 * 108

RENDER = b"""
const pitch = 256 * 4 + 1;
const page = Buffer.alloc(pitch * 7 * 108);
for (const [column, pose] of [3, 2].entries()) {
  const skin = new Uint8Array(192 * 108), alloy = new Uint8Array(192 * 108);
  stamp({skin, alloy}, -1, pose, 96, 20, .135, 0);
  for (const [row, ramp] of ramps.entries()) {
    const indices = row === 6 ? alloy : skin;
    for (let y = 0; y < 108; y++) {
      const start = (row * 108 + y) * pitch + 1 + column * 128 * 4;
      for (let x = 0; x < 128; x++) {
        const index = indices[y * 192 + x];
        if (!index) continue;
        page.set(ramp[index - 1], start + x * 4);
        page[start + x * 4 + 3] = 255;
      }
    }
  }
}
process.stdout.write(page);
"""


def checked(path: Path, expected: str) -> bytes:
    data = path.read_bytes()
    if sha256(data).hexdigest() != expected:
        raise ValueError(f"Expected the original Jovian 1.84.0 master at {path}")
    return data


def derive(stage: Path) -> dict[str, bytes]:
    base = stage / SOURCE
    source = checked(base / "Jovian/Source/art.cjs", PAINTER)
    reach = checked(base / "Jovian/Art/Reach.png", REACH)
    materials = json.loads(checked(base / "manifest.json", MANIFEST))["handMaterials"]["appearances"]
    ramps = [materials[name] for name in ("01", "02", "03", "04", "05", "06", "Bionic")]

    # Reuse the release worker's RGBA decoder with the actual width of the Reach master.
    decoder = Path(__file__).with_name("rescue.cjs.in").read_bytes().split(b"function rgb(")[0]
    decoder = decoder.replace(b"768 * 4", b"png.readUInt32BE(16) * 4")
    # The original stamp handles coverage, skin indices, steel relief and extension
    # from the wrist cut. Widen its work bounds to keep the full forearm at this height.
    anchors = source[source.index(b"const open="):source.index(b"const borders=")]
    stamp = source[source.index(b"function stamp("):source.index(b"function apply(")]
    stamp = stamp.replace(b"unheld?72:87", b"unheld?96:87")
    program = b"\n".join((
        decoder,
        b"const free = {width:1774, data:new Uint8Array(unpack('" + b64encode(reach) + b"').buffer)};",
        b"const ramps = " + json.dumps(ramps).encode() + b";",
        b"const {cos,sin,round,max,min,floor} = Math, clamp = (x,a,b) => min(b,max(x,a));",
        anchors, stamp, RENDER,
    ))
    rows = subprocess.check_output(["node", "--permission", "--input-type=commonjs", "-"], input=program)
    if len(rows) != (WIDTH * 4 + 1) * HEIGHT:
        raise ValueError("Incomplete palm atlas")
    header = struct.pack(">II5B", WIDTH, HEIGHT, 8, 6, 0, 0, 0)
    atlas = PNG + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b"")
    return {"palms.png": atlas}
