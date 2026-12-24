"""Every faction's soldiers out of the owner's two kits: the rifle rigs they stand in and the Deaths v2 they fall in.

A fall is drawn with the released rifle's master mesh in the original Deaths v2 painter. Only the firearm painter is
swapped, in a private scratch copy of the two verified kits: the original body, grip basis, projection, depth test,
bounce and impact clocks are left intact. The kit's own firearm is Crimson's Claret, which Crimson keeps.
"""

import csv
import hashlib
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

# In the kits' own order.
FACTIONS = ("Crimson", "Jovian", "Saturnian", "Dorset")
SOURCE = "master/Stargrim-Assets-v1.84.0/Shared/Weapons/{}/ThirdPerson/Source/live.js"
SHA256 = {
    "Jovian": "b33baad8eacd1480453918bf26f38aec0b25e5aed0dde478dc62b23b661938a0",
    "Saturnian": "7b18f7a57922022d671aad86ff34a39a788c49caafe4c4d448ed6257e0795e61",
    "Dorset": "cb963f360523587769536d77bf2de858b9677d5e739be2bbd1bb175a6f501660",
}
SUMS = "1d16fc21910b243d5c5a53b361ed95cdbda65ba0685399b8fed65c1e6195658b"
# Renderer inputs. The previews, arbitrary scripts and stand-alone demo never run.
SOURCES = "engine library pixels rig motion arms flight effects combat hurt finalmotion interrupt load"
BLOOD = "field scar spatter wounds"

# Reuse the same loaded body and magazine as the standing rig. The destination rasteriser
# handles depth, weapon roll, floor contact and the held weapon's occlusion by the forearm.
PAINT = b"""
const rifle = require('../guns.cjs')[process.env.GUN];
function paintGun(world,dot) {
  const [x,y,z]=world(0);
  const axis=p=>[p[0]-x,p[1]-y,p[2]-z];
  const a=axis(world(1)), b=axis(world(0,1)), c=axis(world(0,0,1));
  for (const mesh of [rifle.body,rifle.loaded]) {
    for(let n=0;n<mesh.length;n+=4) {
      const u=mesh[n], v=mesh[n+1], w=mesh[n+2];
      dot(x+u*a[0]+v*b[0]+w*c[0],y+u*a[1]+v*b[1]+w*c[1],z+u*a[2]+v*b[2]+w*c[2],mesh[n+3]);
    }
  }
}
"""

# Crimson's Claret as a mesh like the other rifles': the shell its painter leaves, seen from three sides.
CLARET = b"""
const paint = require('./claret.cjs');
const body = [];
for (const [across,down] of [[0,1],[0,2],[1,2]]) {
  const deep = 3-across-down;
  const world = (...at) => [2*(at[across]||0),2*(at[down]||0),2*(at[deep]||0)];
  paint(world,(x,y,z,colour) => {
    const at = [];
    [at[across],at[down],at[deep]] = [x/2,y/2,z/2];
    body.push(...at,colour);
  });
}
module.exports = {Claret:{body,loaded:[]}};
"""

CLARET_PAINT = b"""
const {min,max,abs,round} = Math;
const pack=(r,g,b,a=255)=>((r|g<<8|b<<16|a<<24)>>>0);
const light=(c,l)=>pack(...[0,8,16].map((at)=>min(255,round((c>>at&255)*l))));
module.exports=paintGun;
"""

RENDER = """
const {create} = require('./Source/engine.cjs');
const {createRange} = require('./Source/combat.cjs');
const bank = require('./Source/load.cjs').load();
// Every faction falls as Dorset does, so that the room's one table of joints holds for all of them.
const short = require('./Sheets/Dorset/manifest.json');
const long = require('./Expansion/Dorset/manifest.json');
const [kind,take,look,...ids] = process.argv.slice(2);
const gore = kind === 'blood';
const worn = appearance => look === '-' ? appearance : {mask:0,...JSON.parse(look)};
const make = create(bank[worn(short.appearance).faction],worn(short.appearance));
async function play(){
  for(const id of ids) {
    const rapid = !!short.clips[id];
    const {side,seed,zone,frames=40} = (rapid ? short:long).clips[id];
    // The kit draws another version of a fall from each of three seeds in a row.
    const actors = Array.from({length:8}, (_,d)=>rapid
      ? make({id,d,seed:seed+Number(take),side,gore})
      : createRange(bank,{...worn(long.appearance),d,side,seed,gore}));
    for(let i=0;i<frames;i++) for(const actor of actors) {
      if(!rapid) {
        if(i>1)actor.step();
        if(i===1)actor.hit({mode:id,zone,side});
      }
      const rgba=(rapid?actor.draw(i):actor.draw()).frame;
      if(!process.stdout.write(Buffer.from(rgba.buffer,rgba.byteOffset,rgba.byteLength)))
        await require('node:events').once(process.stdout,'drain');
    }
  }
}
play().catch(error=>{console.error(error);process.exitCode=1});
"""


# Each gun's mesh. A Jovian cell is modelled about its own middle, and a Saturnian gun carries nothing to be loaded.
MESHES = b"""return Object.fromEntries(Object.entries(weapons).map(([name,gun])=>{
  const {body,loaded,cell=[]}=rig.prepare(gun),{cellA,cellB}=gun.spec
  return [name,{body,loaded:loaded??cell.map((v,i)=>v+[cellA,cellB,0,0][i%4])}]
}))"""


def checked(path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected soldier source {path.name}")
    return data


def live(stage, faction):
    """The portable rig of every gun of a faction's but Crimson's, whose own is only in the hip-fire kit."""
    return checked(stage / SOURCE.format(faction), SHA256[faction])


def looks(faction):
    """Every look a faction's soldier can wear, in the order the page counts them."""
    with (Path(__file__).parent / "soldier-looks.tsv").open(encoding="utf8", newline="") as table:
        rows = [row for row in csv.DictReader(table, delimiter="\t") if row["faction"] == faction]
    return [{**row, **{key: int(row[key]) for key in ("helmet", "tone", "hair")}} for row in rows]


def worn(look):
    """A look's appearance, as both kits take it."""
    return json.dumps({"faction": FACTIONS.index(look["faction"]), **{key: look[key] for key in ("helmet", "tone", "hair")}})


def firearms(stage, faction):
    """The module of a faction's guns, each a mesh in its own space."""
    if faction == "Crimson":
        return CLARET
    rig = live(stage, faction)
    output = b"return {catalog,appearances,character,flat,rgba,rect,sample,events}"
    if rig.count(output) != 1:
        raise ValueError(f"Expected one set of {faction}'s guns")
    return rig.replace(output, MESHES)


def prepare(stage, folder, faction):
    base = stage / "aftermath/Deaths"
    sums = checked(base / "SHA256SUMS", SUMS).decode("utf8")
    hashes = {path: digest for digest, path in (row.split("  ", 1) for row in sums.splitlines())}
    files = [f"Source/{name}.cjs" for name in SOURCES.split()]
    files.extend(f"Source/Blood/{name}.cjs" for name in BLOOD.split())
    files.extend(f"Assets/{name}.bin" for name in ("Crimson", "Dorset", "Jovian", "Saturnian"))
    files.extend(("Assets/factions.json", "Sheets/Dorset/manifest.json", "Expansion/Dorset/manifest.json"))
    for path in files:
        data = checked(base / path, hashes[path])
        if path == "Source/arms.cjs":
            start = data.index(b"function paintGun(world,dot){")
            end = data.index(b"// The pivot is inside the receiver", start)
            if faction == "Crimson":
                (folder / "claret.cjs").write_bytes(CLARET_PAINT + data[start:end])
            else:
                data = data[:start] + PAINT + data[data.index(b"const pivot=", start):]
        target = folder / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    (folder / "guns.cjs").write_bytes(firearms(stage, faction))
    (folder / "render.cjs").write_text(RENDER, encoding="utf8")


def stream(folder, script, *args, gun, size):
    """Each `size` bytes the kit's own code writes, as they come."""
    command = ["node", "--permission", f"--allow-fs-read={folder}", script, *args]
    env = {**os.environ, "GUN": gun}
    with subprocess.Popen(command, cwd=folder, env=env, stdout=subprocess.PIPE) as renderer:
        while frame := renderer.stdout.read(size):
            if len(frame) != size:
                raise ValueError("Incomplete strip")
            yield frame
        if renderer.wait():
            raise ValueError("Could not draw the strips")


def frames(stage, reactions, gore=True, look=None, take=0):
    """Stream the native RGBA cells one at a time. Never retain the entire 978 MiB sheet.

    Without `gore` the kit's own painter keeps the body whole and sheds no blood. `look` is a row of the looks'
    table, or the kit's own soldier with a Sentry.
    """
    with TemporaryDirectory() as temp:
        prepare(stage, Path(temp), look["faction"] if look else "Dorset")
        gun = look["gun"] if look else "Sentry"
        kind = "blood" if gore else "clean"
        yield from stream(temp, "render.cjs", kind, str(take), worn(look) if look else "-", *reactions, gun=gun, size=256 * 128 * 4)
