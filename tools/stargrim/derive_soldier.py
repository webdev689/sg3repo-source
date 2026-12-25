"""Bake every faction's soldiers, each look of the looks' table: the rifle rig's strips and their Honorblade.

A pack of 96 by 80 cells for each faction, by look, clip, frame and facing. Straight alpha, transparent margins and
the exact (48,72) foot pivot of the combat and death rigs are preserved. Ahead of the cells, two bytes for each say
where the barrel's mouth is in it, or the blade's tip.

The page has one clock for a class whoever's soldier it is, and that is Dorset's. Another faction's raise, shot and
reload have frames and times of their own, so each of Dorset's exposures shows what the other's strip has by then.
"""

from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import derive_field
import soldier_kit
from span_pack import pack, spans

PACKS = ("aftermath", "master")
FRAMES = {"Walk": 12, "Sprint": 16, "Idle": 24, "Raise": 12, "AimFire": 10, "Reload": 36}
BLADE = 12
CELL = 2 + 96 * 80 * 4

RENDER = b"""
const live = module.exports;
const [gun, look, clocks, ...clips] = process.argv.slice(2);
const pose = live.character(gun, {mask:0, ...JSON.parse(look)});
const own = live.catalog.items[gun].clips;
for (const clip of clips) {
  const [name, frames] = clip.split(':');
  const clock = JSON.parse(clocks)[name];
  if ((clock ?? own[name].ms).length !== Number(frames)) throw Error('Unexpected ' + gun + ' ' + name);
  // The strip's own frame for each exposure: by its number, or by how much of the clip has gone at its middle.
  const total = (ms) => ms.reduce((sum, part) => sum + part, 0);
  const at = (frame) => {
    if (!clock) return frame;
    let left = (total(clock.slice(0,frame)) + clock[frame]/2) / total(clock) * total(own[name].ms);
    return own[name].ms.findIndex((part) => (left -= part) < 0);
  };
  for (let frame=0; frame<frames; ++frame)
    for (let d=0; d<8; ++d) {
      const cell = pose(name,at(frame),d);
      process.stdout.write(Buffer.from(cell.anchor[0]));
      process.stdout.write(live.rgba(cell));
    }
}
"""

CLOCKS = b"""
const {items} = module.exports.catalog;
const guns = {Light:'Sentry', Heavy:'Bulwark', Scout:'Longwatch'};
process.stdout.write(JSON.stringify(Object.fromEntries(Object.entries(guns).map(([rank,gun]) => [rank,
  Object.fromEntries(['Raise','AimFire','Reload'].map((clip) => [clip,items[gun].clips[clip].ms]))]))));
"""

# The hip-fire kit's Crimson rig under the portable rigs' own names. It has no idle: its hands rise and settle.
CRIMSON = b"""
const kit = module.exports;
const same = (count, ms) => Array(count).fill(ms);
const strips = (shot) => ({Walk:{ms:same(12,80)}, Sprint:{ms:same(16,40)}, Idle:{ms:same(24,80)},
  Raise:{ms:same(7,30)}, AimFire:{ms:shot}, Reload:{ms:same(38,40)}});
module.exports = {
  catalog: {items: Object.fromEntries(['Claret','Sanguine','Rouge'].map((name) => [name,
    {clips: strips(kit.weapons['Crimson/' + name].ms)}]))},
  character(gun, look) {
    const actor = kit.create('Crimson/' + gun, look);
    return (clip, f, dir) => actor.cell(clip === 'Idle'
      ? {f:-1, dir, step:0, h:0.05 - 0.05 * Math.cos(f * Math.PI / 12), a:0, moving:false}
      : {f, dir, step:0, h:0, a:0, moving:false, clip});
  },
  rgba: (cell) => new Uint8Array(kit.flat(cell).buffer),
};
"""

SWING = """
const swing = require('./soldier_blade.cjs');
const draw = swing({mask:0, ...JSON.parse(process.argv[2])}, process.env.GUN);
for (let frame=0; frame<swing.FRAMES; ++frame)
  for (let d=0; d<8; ++d) {
    const cell = draw(frame,d);
    process.stdout.write(Buffer.from(cell.tip));
    process.stdout.write(Buffer.from(cell.frame.buffer));
  }
"""


def rig(stage, faction):
    """What draws a faction's soldiers on their feet, which needs no installed Node packages."""
    return derive_field.actions(stage) + CRIMSON if faction == "Crimson" else soldier_kit.live(stage, faction)


def clocks(stage):
    """The exposures of Dorset's own gun of each class, which every other faction's strips are put to."""
    source = soldier_kit.live(stage, "Dorset") + CLOCKS
    return json.loads(subprocess.check_output(["node", "--permission", "--input-type=commonjs", "-"], input=source))


def standing(source, look, clock):
    clips = [f"{name}:{frames}" for name, frames in FRAMES.items()]
    command = ["node", "--permission", "--input-type=commonjs", "-", look["gun"], soldier_kit.worn(look)]
    return subprocess.check_output([*command, json.dumps(clock), *clips], input=source + RENDER)


def blades(stage, look):
    """The swing, on the falls' own armoured body."""
    with TemporaryDirectory() as temp:
        folder = Path(temp)
        soldier_kit.prepare(stage, folder, look["faction"])
        (folder / "soldier_blade.cjs").write_bytes((Path(__file__).parent / "soldier_blade.cjs.in").read_bytes())
        (folder / "swing.cjs").write_text(SWING, encoding="utf8")
        gun = "Claret" if look["faction"] == "Crimson" else look["gun"]
        return b"".join(soldier_kit.stream(temp, "swing.cjs", soldier_kit.worn(look), gun=gun, size=CELL))


def soldiers(job):
    """One faction's pack."""
    stage, faction, clock = job
    source = rig(stage, faction)
    cells, points = [], bytearray()
    for look in soldier_kit.looks(faction):
        pages = standing(source, look, {} if faction == "Dorset" else clock[look["class"]]) + blades(stage, look)
        if len(pages) != (sum(FRAMES.values()) + BLADE) * 8 * CELL:
            raise ValueError(f"Unexpected number of {look['look']} frames")
        for at in range(0, len(pages), CELL):
            points.extend(pages[at:at + 2])
            cells.append(spans(pages[at + 2:at + CELL]))
    return pack(cells, points)


def derive(stage: Path) -> dict[str, bytes]:
    clock = clocks(stage)
    jobs = [(stage, faction, clock) for faction in soldier_kit.FACTIONS]
    with ProcessPoolExecutor() as pool:
        return {f"{faction.lower()}.bin": data for (_, faction, _), data in zip(jobs, pool.map(soldiers, jobs))}
