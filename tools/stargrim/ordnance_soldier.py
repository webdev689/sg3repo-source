"""The soldier with an ordnance weapon, standing and moving: the game's own two renderers with the Gatling's drawing
changed for the weapon's. His body, both hands, his strides and their depth stay the renderers' own."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
import zlib

import derive_field
import derive_travel

GUNS = ("Flamethrower", "Lobber")
HERE = Path(__file__).resolve().parent

# Both renderers carry the same drawing of the Gatling. Each of these is in both, once.
DRAWING = (
    # Its drum neither turns nor pulses, and a burn or a shot is eight frames.
    ("clip(id,uniform(40,40),", "clip(id,uniform(8,50),"),
    ("uniform(40,id==='Fire'?1:1.4)", "uniform(8,id==='Fire'?1:1.4)"),
    ("const pulseFrames=[6,9,12,15,18,21,24,27,30]", "const pulseFrames=[]"),
    (" const spin=between(h,0,6)-between(h,30,39)", " const spin=id.endsWith('Fire')?ORDNANCE.spin:0"),
    (" const kick=pulseFrames.includes(h)?1:pulseFrames.includes(h-1)?.38:0",
     " const kick=id.endsWith('Fire')?ORDNANCE.kick[h]:0"),
    ("flash:kick===1", "flash:false"),
    ("function held(w,h,d,shoulder,p,drift,steel){",
     "function held(w,h,d,shoulder,p,drift,steel){\n steel=ORDNANCE.paint(steel)\n"),
    # The rig solves the Gatling's 35 pixels, turned as he turns. These are shorter, by the same part from every side.
    (" const k=L>=31?0:L>=24?1:L>=18?2:L>=12?3:4,lip",
     " const L=round(TURN*ORDNANCE.long/35),k=TURN>=31?0:TURN>=24?1:TURN>=18?2:TURN>=12?3:4,lip"),
    ("const X=i=>x0+dir*i,Y=i=>y0+offset(i)",
     "const X=i=>x0+dir*i,Y=i=>y0+offset(i)-round(LOOK*ORDNANCE.long*i/max(L,1))"),
    (" strip(short[k],0,-7)\n", " ORDNANCE.show(d,dir,L,TURN,p.loaded,X,Y,Z,dot)\n"),
    (" if(k<3){\n  for(let i=0;i<(k===2?2:3);i++){", " if(false){\n  for(let i=0;i<(k===2?2:3);i++){"),
    ("const dc=round(min(9,4+L*.142)),grip=round(min(15,4+L*.33))", "const [dc,grip]=ORDNANCE.seat(L)"),
    ("  const drumCel=drum[min(3,k)],hx", "  const drumCel=ORDNANCE.load(min(3,k),true),hx"),
    ("  dot(cx,cy,p.loaded||p.fresh?7:1,cz)\n  if(p.loaded||p.fresh)dot(cx+dir,cy+2,5,cz)\n", ""),
    (" if(k<4){\n  strip(ribKey", " if(false){\n  strip(ribKey"),
    (" }else if(d===0){\n  stamp(front", " }else if(false){\n  stamp(front"),
    ("  const cel=drum[shape],half", "  const cel=ORDNANCE.load(shape,p.loaded||p.fresh),half"),
    ("  if(r.turn||f>=13&&f<=57){", "  if(false){"),
    ("  dot(dx,dy,p.fresh&&f<=55?8:p.loaded||p.fresh?7:1,z)\n  if(p.loaded||p.fresh)dot(dx+dir,dy+2,5,z)\n", ""),
    # He holds it by its near rim, not through its middle, so it shows past his fist all the way to his belt and back.
    ("const handX=dx+dir*(1.35+r.roll*.65),handY=dy+2+r.roll*.6",
     "const out=pinch*min(1,2-2*r.belt),near=[0,-5,-6,-4.5,0,-4.5,-6,-5][d]*out,"
     "handX=dx+dir*(1.35+r.roll*.65+near),handY=dy+2+r.roll*.6-(d%4?5:7)*out"),
    ("  if(p.f>=53&&p.f<=57){", "  if(false){"),
    ("flash:flashes[p.flash?(p.f%2):2]", "flash:[]"),
    # The near end of the barrel, after its muzzle and its hub.
    ("anchor:[[tipX,tipY],hub]", "anchor:[[tipX,tipY],hub,[X(0),Y(0)]]"),
)
# The change of tank or drum on the move, which the Gatling never had: his legs keep walking while his hands work.
WALKING = (
    (" const L=d%4===0&&aim>0&&!p.live", " const TURN=d%4===0&&aim>0&&!p.live"),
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
MOVING = (
    (" const L=d%4===0&&aim>0\n", " const TURN=d%4===0&&aim>0\n"),
    ("const h=floor(shot*1.25)", "const h=min(7,floor(shot))"),
    (" const id=action==='fire'?", " if(action==='fire')return 8\n const id=action==='fire'?"),
    ("function mounted(w,h,anchor,steel){\n",
     "function mounted(w,h,anchor,steel){\n const own=plate(w,h,ORDNANCE.paint(steel),{})\n"
     " ORDNANCE.mount(anchor,own.dot)\n return own\n"),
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


def swap(source, changes):
    """`source` with each text of `changes`, which it holds once, put in the place of the other."""
    for old, new in changes:
        if source.count(old) != 1:
            raise ValueError(f"Expected this once in the soldier's renderer: {old[:80]!r}")
        source = source.replace(old, new)
    return source


def cels():
    return (HERE / "ordnance_cels.cjs.in").read_text(encoding="utf-8")


def standing(stage):
    """HipFire's renderer, whose combat clips the standing soldier plays."""
    recorder = (HERE / "field.cjs.in").read_text(encoding="utf-8")
    source = derive_field.program(stage).decode().removesuffix(recorder)
    # Only the Gatling's rig is run, so only its line matters.
    source = source.replace("combined=action==='AimWalkFire'", "combined=action==='AimWalkFire'||action==='WalkReload'")
    clips = (HERE / "ordnance_field.cjs.in").read_text(encoding="utf-8")
    tail = swap(recorder[recorder.index("const base = live.create(key"):], RECORDING)
    return "\n".join((cels(), swap(source, (*DRAWING, *WALKING)), clips + tail))


def moving(stage):
    """Traversal's renderer: crouched, sliding, jumping, climbing, and the weapon going to his back and off it."""
    source = derive_travel.traversal(stage).decode()
    painter = (HERE / "travel.cjs.in").read_text(encoding="utf-8")
    return cels() + "\n" + swap(source + "\n" + painter, (*DRAWING, *MOVING))


def drawn(script, gun):
    return subprocess.run(["node", "--permission", "--input-type=commonjs", "-", "Crimson/Gatling", gun],
                          input=script.encode(), stdout=subprocess.PIPE, check=True).stdout


def derive(stage):
    scripts = {"soldier.bin": standing(stage), "travel.bin": moving(stage)}
    with ThreadPoolExecutor(max_workers=4) as pool:
        jobs = {name: [pool.submit(drawn, script, gun) for gun in GUNS] for name, script in scripts.items()}
        return {name: zlib.compress(b"".join(job.result() for job in each), 9) for name, each in jobs.items()}
