"""Bake released Sentries with the master mesh in the original Deaths v2 painter.

Only the firearm painter is swapped, in a private scratch copy of the two verified kits.
The original body, grip basis, projection, depth test, bounce and impact clocks are left intact.
"""

import hashlib
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import derive_soldier

SUMS = "1d16fc21910b243d5c5a53b361ed95cdbda65ba0685399b8fed65c1e6195658b"
# Renderer inputs. The previews, arbitrary scripts and stand-alone demo never run.
SOURCES = "engine library pixels rig motion arms flight effects combat hurt finalmotion interrupt load"
BLOOD = "field scar spatter wounds"

# Reuse the same loaded body and magazine as the standing rig. The destination rasteriser
# handles depth, weapon roll, floor contact and the held weapon's occlusion by the forearm.
PAINT = b"""
const sentry = require('../sentry.cjs');
function paintGun(world,dot) {
  const [x,y,z]=world(0);
  const axis=p=>[p[0]-x,p[1]-y,p[2]-z];
  const a=axis(world(1)), b=axis(world(0,1)), c=axis(world(0,0,1));
  for (const mesh of [sentry.body,sentry.loaded]) {
    for(let n=0;n<mesh.length;n+=4) {
      const u=mesh[n], v=mesh[n+1], w=mesh[n+2];
      dot(x+u*a[0]+v*b[0]+w*c[0],y+u*a[1]+v*b[1]+w*c[1],z+u*a[2]+v*b[2]+w*c[2],mesh[n+3]);
    }
  }
}
"""

RENDER = """
const {create} = require('./Source/engine.cjs');
const {createRange} = require('./Source/combat.cjs');
const bank = require('./Source/load.cjs').load();
const short = require('./Sheets/Dorset/manifest.json');
const long = require('./Expansion/Dorset/manifest.json');
const make = create(bank[3],short.appearance);
const gore = process.argv[2] === 'blood';
async function play(){
  for(const id of process.argv.slice(3)) {
    const rapid = !!short.clips[id];
    const {side,seed,zone,frames=40} = (rapid ? short:long).clips[id];
    const actors = Array.from({length:8}, (_,d)=>rapid
      ? make({id,d,seed,side,gore})
      : createRange(bank,{...long.appearance,d,side,seed,gore}));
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


def checked(path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected Dorset source {path.name}")
    return data


def prepare(stage, folder):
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
            data = data[:start] + PAINT + data[data.index(b"const pivot=", start):]
        target = folder / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    live = checked(stage / derive_soldier.SOURCE, derive_soldier.SHA256)
    output = b"return {catalog,appearances,character,flat,rgba,rect,sample,events}"
    if live.count(output) != 1:
        raise ValueError("Expected one Sentry model")
    (folder / "sentry.cjs").write_bytes(live.replace(output, b"return rig.prepare(weapons.Sentry)"))
    (folder / "render.cjs").write_text(RENDER, encoding="utf8")


def frames(stage, reactions, gore=True):
    """Stream the native RGBA cells one at a time. Never retain the entire 978 MiB sheet.

    Without `gore` the kit's own painter keeps the body whole and sheds no blood.
    """
    with TemporaryDirectory() as temp:
        prepare(stage, Path(temp))
        args = ["node", "--permission", f"--allow-fs-read={temp}", "render.cjs",
                "blood" if gore else "clean", *reactions]
        with subprocess.Popen(args, cwd=temp, stdout=subprocess.PIPE) as renderer:
            count = 0
            while frame := renderer.stdout.read(256*128*4):
                count += 1
                if len(frame) != 256*128*4:
                    raise ValueError("Incomplete Dorset reaction")
                yield frame
            if renderer.wait() or count != 7824:
                raise ValueError("Could not render Sentry drop")
