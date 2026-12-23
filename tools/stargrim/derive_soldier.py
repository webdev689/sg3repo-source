"""Bake Dorset's soldiers, every look of the looks' table: the live rifle rig's strips and their Honorblade.

One pack of 96 by 80 cells holds them all: by look, clip, frame and facing. Straight alpha, transparent margins and
the exact (48,72) foot pivot of the combat and death rigs are preserved. Ahead of the cells, two bytes for each say
where the barrel's mouth is in it, or the blade's tip.
"""

from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import dorset_drop
from span_pack import pack, spans

PACKS = ("aftermath", "master")
FRAMES = {"Walk": 12, "Sprint": 16, "Idle": 24, "Raise": 12, "AimFire": 10, "Reload": 36}
BLADE = 12
CELL = 2 + 96 * 80 * 4

RENDER = b"""
const live = module.exports;
const [gun, look, ...clips] = process.argv.slice(2);
const pose = live.character(gun, {mask:0, ...JSON.parse(look)});
for (const clip of clips) {
  const [name, frames] = clip.split(':');
  if (live.catalog.items[gun].clips[name].frames !== Number(frames)) throw Error('Unexpected ' + gun + ' ' + name);
  for (let frame=0; frame<frames; ++frame)
    for (let d=0; d<8; ++d) {
      const cell = pose(name,frame,d);
      process.stdout.write(Buffer.from(cell.anchor[0]));
      process.stdout.write(live.rgba(cell));
    }
}
"""

SWING = """
const swing = require('./soldier_blade.cjs');
const draw = swing({faction:3, mask:0, ...JSON.parse(process.argv[2])}, process.env.GUN);
for (let frame=0; frame<swing.FRAMES; ++frame)
  for (let d=0; d<8; ++d) {
    const cell = draw(frame,d);
    process.stdout.write(Buffer.from(cell.tip));
    process.stdout.write(Buffer.from(cell.frame.buffer));
  }
"""


def standing(source, look):
    """The verified portable rig's cells, which need no installed Node packages."""
    clips = [f"{name}:{frames}" for name, frames in FRAMES.items()]
    command = ["node", "--permission", "--input-type=commonjs", "-", look["gun"], dorset_drop.worn(look), *clips]
    return subprocess.check_output(command, input=source + RENDER)


def blades(stage, look):
    """The swing, on the falls' own armoured body."""
    with TemporaryDirectory() as temp:
        folder = Path(temp)
        dorset_drop.prepare(stage, folder)
        (folder / "soldier_blade.cjs").write_bytes((Path(__file__).parent / "soldier_blade.cjs.in").read_bytes())
        (folder / "swing.cjs").write_text(SWING, encoding="utf8")
        worn = dorset_drop.worn(look)
        return b"".join(dorset_drop.stream(temp, "swing.cjs", worn, gun=look["gun"], size=CELL))


def derive(stage: Path) -> dict[str, bytes]:
    source = dorset_drop.live(stage)
    cells, points = [], bytearray()
    for look in dorset_drop.looks():
        pages = standing(source, look) + blades(stage, look)
        if len(pages) != (sum(FRAMES.values()) + BLADE) * 8 * CELL:
            raise ValueError(f"Unexpected number of {look['look']} frames")
        for at in range(0, len(pages), CELL):
            points.extend(pages[at:at + 2])
            cells.append(spans(pages[at + 2:at + CELL]))
    return {"dorset.bin": pack(cells, points)}
