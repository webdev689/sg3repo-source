"""The soldier with an ordnance weapon, standing and moving: the game's own two renderers with the Gatling's drawing
changed for the weapon's. His body, both hands, his strides and their depth stay the renderers' own."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
import zlib

import derive_field
import derive_travel
from ordnance_drawing import DRAWING, MOVING, STANDING, cels, swap

GUNS = ("Flamethrower", "Lobber")
HERE = Path(__file__).resolve().parent

FIRING = (
    # Its drum neither turns nor pulses, and a burn or a shot is eight frames.
    ("clip(id,uniform(40,40),", "clip(id,uniform(8,50),"),
    ("uniform(40,id==='Fire'?1:1.4)", "uniform(8,id==='Fire'?1:1.4)"),
    ("const pulseFrames=[6,9,12,15,18,21,24,27,30]", "const pulseFrames=[]"),
    (" const spin=between(h,0,6)-between(h,30,39)", " const spin=id.endsWith('Fire')?ORDNANCE.spin:0"),
    (" const kick=pulseFrames.includes(h)?1:pulseFrames.includes(h-1)?.38:0",
     " const kick=id.endsWith('Fire')?ORDNANCE.kick[h]:0"),
    ("flash:kick===1", "flash:false"),
    ("flash:flashes[p.flash?(p.f%2):2]", "flash:[]"),
)
# The change of tank or drum on the move, which the Gatling never had: his legs keep walking while his hands work.
WALKING = (
    ("ms:TK.thirdClips.AimFire.ms,fire:TK.pulseFrames[0],fires:TK.pulseFrames",
     "ms:TK.thirdClips.AimFire.ms,fire:0,fires:[]"),
    ("clip('Reload',uniform(68,40),'Ready')",
     "clip('Reload',uniform(68,40),'Ready');clip('WalkReload',uniform(68,40),'Ready')"),
    ("r=id==='Reload'?f:0", "r=id.endsWith('Reload')?f:0"),
    ("(id==='AimWalkFire'?step:f)/12", "(id==='AimWalkFire'||id==='WalkReload'?step:f)/12"),
    ("if(p.id!=='Reload')return p", "if(!p.id.endsWith('Reload'))return p"),
    ("if(p.id==='Reload'&&!p.reload)p=pose(p)", "if(p.id.endsWith('Reload')&&!p.reload)p=pose(p)"),
)
# The recorder's own loop, over fewer strides and with where he looks.
RECORDING = (
    ("for (const { start, ms, moving, pose } of", "for (const { start, ms, strides, pose, look = 0 } of"),
    ("  let frame = start;\n", "  let frame = start;\n  LOOK = look;\n"),
    ("step < (moving ? 12 : 0); ++step", "step < strides; ++step"),
    ("step: Math.max(0, step), moving: step >= 0,",
     "step: (Math.max(0, step) * 12) / (strides || 1), moving: step >= 0,"),
    ("frames[at++] = x | (y << 8);", "frames[at++] = x | (y << 8) | ((cell.anchor[2][0] | (cell.anchor[2][1] << 8)) << 16);"),
)


# What only the movement kit has: the Gatling's clocks while low, the gun slung on the back, and its ends in a pose.
LOW = (
    ("const h=floor(shot*1.25)", "const h=min(7,floor(shot))"),
    (" const id=action==='fire'?", " if(action==='fire')return 8\n const id=action==='fire'?"),
    ("muzzle:unproject([...p.anchor[0],p.tipDepth]),", "ends:[p.anchor[0],p.anchor[2]],"
     "muzzle:unproject([...p.anchor[0],p.tipDepth]),"),
    ("return {motion:m,q:gear.q,", "return {ends:gear.tool?.ends,motion:m,q:gear.q,"),
    ("const gun = key.endsWith('/Gatling') ? 'Gatling' : key.split('/')[0];", "const gun = process.argv[3];"),
    ("const [x, y] = base.muzzle ?? base.contacts[2][3];",
     "const [[x, y], [u, v]] = base.ends ?? [base.contacts[2][3], base.contacts[2][3]];"),
    ("values.push((Math.round(x) & 255) | (Math.round(y) << 8));",
     "values.push((Math.round(x) & 255) | (Math.round(y) << 8), (Math.round(u) & 255) | (Math.round(v) << 8));"),
    ("JSON.stringify({ gun, clips,", "JSON.stringify({ gun, sockets: 2, clips,"),
)


def standing(stage):
    """HipFire's renderer, whose combat clips the standing soldier plays."""
    recorder = (HERE / "field.cjs.in").read_text(encoding="utf-8")
    source = derive_field.program(stage).decode().removesuffix(recorder)
    # Only the Gatling's rig is run, so only its line matters.
    source = source.replace("combined=action==='AimWalkFire'", "combined=action==='AimWalkFire'||action==='WalkReload'")
    clips = (HERE / "ordnance_field.cjs.in").read_text(encoding="utf-8")
    tail = swap(recorder[recorder.index("const base = live.create(key"):], RECORDING)
    return "\n".join((cels(), swap(source, (*DRAWING, *STANDING, *FIRING, *WALKING)), clips + tail))


def moving(stage):
    """Traversal's renderer: crouched, sliding, jumping, climbing, and the weapon going to his back and off it."""
    source = derive_travel.traversal(stage).decode()
    painter = (HERE / "travel.cjs.in").read_text(encoding="utf-8")
    return cels() + "\n" + swap(source + "\n" + painter, (*DRAWING, *MOVING, *FIRING, *LOW))


def drawn(script, gun):
    return subprocess.run(["node", "--permission", "--input-type=commonjs", "-", "Crimson/Gatling", gun],
                          input=script.encode(), stdout=subprocess.PIPE, check=True).stdout


def derive(stage):
    scripts = {"soldier.bin": standing(stage), "travel.bin": moving(stage)}
    with ThreadPoolExecutor(max_workers=4) as pool:
        jobs = {name: [pool.submit(drawn, script, gun) for gun in GUNS] for name, script in scripts.items()}
        return {name: zlib.compress(b"".join(job.result() for job in each), 9) for name, each in jobs.items()}
