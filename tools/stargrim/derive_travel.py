"""Authoritative Traversal v5 third-person movement, including the crouched weapon tracks."""

from base64 import b64encode
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import subprocess
import zlib

import derive_field
import ordnance_drawing

PACKS = ("motion", "master")
ROOT = Path("motion/Shared/Traversal")
MODULES = ("actions", "aim", "equipment", "first", "low", "low-first", "loadout", "packs", "pixels",
           "rig", "runtime", "sequence", "skid", "stage", "travel", "weapons")
ASSETS = ("factions.json", "First/views.json", "LowFirst/combat.json")
ACTORS = ("Crimson", "Jovian", "Saturnian", "Dorset")
HASH = "5704ebdade79182f15ce0d2b792b32ffaaed607614e2cb9125a64ceed8ca590c"


def traversal(stage: Path) -> bytes:
    """Embed only digest-checked source and layers. Node gets no file or network permissions."""
    base = stage / ROOT
    paths = [*(f"Source/{key}.cjs" for key in MODULES),
             *(f"Assets/{key}" for key in ASSETS),
             *(f"Assets/{key}.bin" for key in ACTORS)]
    files = {name: (base / name).read_bytes() for name in paths}
    digest = sha256()
    for path, content in sorted(files.items()):
        digest.update(path.encode() + b"\0" + sha256(content).digest())
    if digest.hexdigest() != HASH:
        raise ValueError("Expected the original Stargrim Traversal v5 movement kit")
    # Just as in the standing combat bake, emit base pixels and a second UV pass
    # under the same depth test, allowing the selected head or cap to change.
    rig = files["Source/rig.cjs"]
    rig = rig.replace(b"sprite(hp,headAngle,[39,57,12,25]", b"sprite(hp,headAngle,[40,56,11,25]")
    rig = rig.replace(b"const shell=data.hat", b"return opt.uv?pack(x,y,255):0;const shell=data.hat")
    # Capture the actual solved limbs *after* drawGear has fitted the wrists.
    rig = rig.replace(b"const hdir=m.shell", b"const outfit={spine:[...hip,...sh,...neck,...hp,-1],arms:[]};const hdir=m.shell")
    rig = rig.replace(b"function sleeve(){", b"outfit.arms.push(...shoulder,...joint,...P);function sleeve(){")
    rig = rig.replace(b"return {frame,layers,joints", b"return {outfit,frame,layers,joints")
    files["Source/rig.cjs"] = rig.replace(b"if(abs(ang)>.055||scaleY<.95){",
                                          b"if(material!==HEAD&&(abs(ang)>.055||scaleY<.95)){")
    # No slung gun on an empty inventory. Keep the native back mount and
    # draw-order rules for the Boost Pack, slide dust and firearm effects.
    files["Source/equipment.cjs"] = files["Source/equipment.cjs"].replace(
        b"const show=heavy?", b"const show=opt.empty?false:heavy?")
    runtime = files["Source/runtime.cjs"].replace(b"drawGear(body,m,{name,", b"drawGear(body,m,{empty:!armed,name,")
    runtime = runtime.replace(b"return {cell,fx,rear:", b"return {motion:m,q:gear.q,cell,fx,rear:")
    # Omit the independent first-person layer. All movement clocks remain original.
    files["Source/runtime.cjs"] = b"\n".join(
        b"   const view={pitch:0}" if line.startswith(b"   const view=move") else line
        for line in runtime.splitlines()
    )
    parts = [b"const modules = {};"]
    for key in MODULES:
        parts.append(f"modules['./{key}.cjs'] = (module,require)=>{{\n".encode()
                     + files[f"Source/{key}.cjs"] + b"\n};")
    for key in ASSETS:
        parts.append(f"modules['../Assets/{key}'] = module=>{{module.exports=".encode()
                     + files[f"Assets/{key}"] + b";};")
    actors = [b"'" + b64encode(files[f"Assets/{key}.bin"]) + b"'" for key in ACTORS]
    parts.append(b"const actorArt=[" + b",".join(actors) + b"];")
    return b"\n".join(parts)


def dual(source: bytes, rig: bytes) -> bytes:
    """Give the two rifles introduced after Traversal its actual pose, including the boot solver."""
    # The three procedural HipFire rigs share the same joint convention. The
    # baked Crimson actions below them are self-contained and stay untouched.
    field, sep, other = source.partition(b"(()=>{const weapons={}")
    if not sep:
        raise ValueError("Missing native rifle rigs")
    foot = rig[rig.index(b"   const item=m.limbs[side<0?0:1]"):rig.index(b"   screen[leg]=proj(")]
    foot = foot.replace(b"item=m.limbs", b"item=opt.travel.motion.limbs")
    # Keep the exact Traversal pelvis, torso roll, eye projection and pivot.
    # HipFire still performs its own shoulder bracing, hand IK, depth and FX.
    def splice(start, end, code):
        nonlocal field
        out = []
        parts = field.split(start)
        if len(parts) != 4:
            raise ValueError("Unexpected HipFire pose layout")
        for part in parts[1:]:
            _, mark, tail = part.partition(end)
            if not mark:
                raise ValueError("Incomplete HipFire pose")
            out.append(code + mark + tail)
        field = parts[0] + b"".join(out)

    splice(b"  const [hy0,hz0,lean0,roll,headTuck]", b"  const engage=map?",
           b"  const {hy,hz,lean,roll,tuck:headTuck,sway=0}=opt.travel.motion\n")
    splice(b"  const hy=move?", b"  const hip=hauler?", b"")
    splice(b"  const proj=p=>load?", b"  // A two-person pose",
           b"  const proj=p=>[48+C*p[0]+S*p[2],p[1]+depth(p)*.14]\n")
    splice(b"  const headAngle=hauler?", b"  outfit.spine=",
           b"  const headAngle=ang*.96+S*(.43*headTuck-.14*grounded),hp=gaze\n")
    splice(b"   let A=add(hip,side*4.05,0,0),K,B,sole=null,footAngle=0", b"   if(!staticLower){", foot)
    # Traversal equipment.cjs heldPose translates and tilts the receiver
    # *before* arm placement. Maintain that order for these two native rigs.
    field = field.replace(b"const yawR=mix(carry", b"const yawR=opt.travel.drop*.12+mix(carry")
    field = field.replace(b"const tilt=spec.drop", b"const tilt=opt.travel.drop*.235+spec.drop")
    field = field.replace(b"if(d===4)grip[0]-=1.9*aim+4.18*low",
                          b"grip[1]+=opt.travel.drop*2.5;grip[2]+=opt.travel.drop*.9;"
                          b"if(d===4)grip[0]-=1.9*aim+4.18*low")
    return field + sep + other


def derive(stage: Path) -> dict[str, bytes]:
    body = traversal(stage)
    artist = Path(__file__).with_name("travel.cjs.in").read_bytes()
    native = body + b"\n" + artist
    source = derive_field.program(stage).removesuffix(Path(__file__).with_name("field.cjs.in").read_bytes())
    extra = dual(source, (stage / ROOT / "Source/rig.cjs").read_bytes()) + b"\n" + native

    def render(key):
        script = (extra if key in ("Dorset/Sentry", "Saturnian/Furrow") else
                  ordnance_drawing.gatling(native, ordnance_drawing.MOVING) if key == "Crimson/Gatling" else native)
        return subprocess.check_output(["node", "--permission", "--input-type=commonjs", "-", key, "Gatling"],
                                       input=script)

    with ThreadPoolExecutor(max_workers=3) as pool:
        payload = b"".join(pool.map(render, ("Free", *derive_field.GUNS)))
    return {"travel.bin": zlib.compress(payload, 9)}
