"""Bake Dorset's Sentry with the same Bastion suit and Rampart helmet as Deaths v2."""

from hashlib import sha256
from pathlib import Path
import struct
import subprocess
import zlib

from derive_raum import PNG, chunk

PACKS = ("master",)
SOURCE = "master/Stargrim-Assets-v1.84.0/Shared/Weapons/Dorset/ThirdPerson/Source/live.js"
SHA256 = "cb963f360523587769536d77bf2de858b9677d5e739be2bbd1bb175a6f501660"
FRAMES = {"Idle": 24, "Walk": 12, "Raise": 12, "AimFire": 10, "Reload": 36, "Sprint": 16}

# One directional strip per frame, in native 96 by 80 cells. Preserve straight alpha,
# transparent margins and the exact (48,72) foot pivot of the combat and death rigs.
RENDER = b"""
const live = module.exports;
const pose = live.character('Sentry', {helmet:4, tone:1, hair:0, mask:0});
for (const name of process.argv.slice(2)) {
  const {frames} = live.catalog.items.Sentry.clips[name];
  const pitch = 8*96*4+1;
  const pixels = Buffer.alloc(pitch*80*frames);
  for (let frame=0; frame<frames; ++frame) {
    for (let d=0; d<8; ++d) {
      const cell = live.rgba(pose(name,frame,d));
      for (let y=0; y<80; ++y)
        pixels.set(cell.subarray(384*y,384*(y+1)),(80*frame+y)*pitch+1+d*384);
    }
  }
  process.stdout.write(pixels);
}
"""


def derive(stage: Path) -> dict[str, bytes]:
    """Render the verified portable rig, which needs no installed Node packages."""
    source = (stage / SOURCE).read_bytes()
    if sha256(source).hexdigest() != SHA256:
        raise ValueError("Expected the original Bastion renderer in the 1.84.0 master")
    pages = subprocess.check_output(
        ["node", "--permission", "--input-type=commonjs", "-", *FRAMES], input=source + RENDER
    )
    files = {}
    offset = 0
    for name, frames in FRAMES.items():
        width, height = 8 * 96, frames * 80
        end = offset + (width * 4 + 1) * height
        meta = struct.pack(">II5B", width, height, 8, 6, 0, 0, 0)
        image = zlib.compress(pages[offset:end], 9)
        files[name + ".png"] = PNG + chunk(b"IHDR", meta) + chunk(b"IDAT", image) + chunk(b"IEND", b"")
        offset = end
    if offset != len(pages):
        raise ValueError("Unexpected number of Sentry frames")
    return files
