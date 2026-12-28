"""Bake the five mission weapons with the 1.84.0 authored third-person combat renderer."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import subprocess
import zlib

if __package__:
    from . import ordnance_drawing
else:
    import ordnance_drawing

PACKS = ("master",)
SOURCE = "master/Stargrim-Assets-v1.84.0/Shared/Weapons/HipFire/Source/live.js"
SHA256 = "dbeb5d2a7f63e5b4471e702cb8256cb209d6b0dd864104a58841c39e0843c0dc"
GUNS = ("Crimson/Claret", "Dorset/Sentry", "Jovian/Horizon", "Saturnian/Furrow", "Crimson/Gatling")


def garments(source: bytes) -> bytes:
    """Expose the solved arm joints and depth-visible clothing in both HipFire and R5."""
    source = source.replace(
        b"const show=()=>({frame,before,after,anchor",
        b"const outfit={arms:[]};const show=()=>({outfit,frame,before,after,anchor",
    )
    source = source.replace(
        b"const hdir=death",
        b"outfit.spine=[...hip,...sh,...neck,...hp,move?round(ph*(fast?16:12)):-1];const hdir=death",
    )
    source = source.replace(b"function sleeve(){", b"outfit.arms.push(...shoulder,...joint,...P);function sleeve(){")
    # Take the mask after depth tests and seam closure. The original owner array
    # must survive unchanged for the subsequent weapon pass's behindArmor tests.
    source = source.replace(
        b"  contacts()\n  stitch(frame)",
        b"  contacts()\n  stitch(frame)\n  outfit.cloth=owner.map((part,i)=>frame[i]&&part<HAND?1:0)",
    )
    source = source.replace(b"{target[j]=col;", b"{if(target===frame)outfit.cloth[j]=0;target[j]=col;")
    source = source.replace(b"{frame[j]=col", b"{outfit.cloth[j]=0;frame[j]=col")
    return source.replace(b"{frame[j]=prop.frame[j]", b"{outfit.cloth[j]=0;frame[j]=prop.frame[j]")


def actions(stage: Path) -> bytes:
    """The hip-fire renderer with its native non-shooting actions to be asked for as well."""
    source = (stage / SOURCE).read_bytes()
    if sha256(source).hexdigest() != SHA256:
        raise ValueError("Expected the original HipFire renderer in the 1.84.0 master")
    # Expose the renderer's native non-shooting actions behind the hip-fire API.
    # Keep its original aim/brace curves, depth test, receiver, effects and flattening.
    source = source.replace(
        b"return (f,d,step,h,a,moving)=>{",
        b"return (f,d,step,h,a,moving,clip)=>{if(clip)return render(clip,f,d,step,0,0);",
    )
    source = source.replace(
        b"return function(f,d,step,h,a,moving){",
        b"return function(f,d,step,h,a,moving,clip){if(clip)return draw(clip,f,d,step,0,0,0);",
    )
    source = source.replace(b"a=0,moving=false}){", b"a=0,moving=false,clip}){")
    source = source.replace(b"return render(f,dir,step,h,a,moving)", b"return render(f,dir,step,h,a,moving,clip)")
    return source.replace(b"names,weapons,create,ease}", b"names,weapons,create,ease,flat}")


def program(stage: Path) -> bytes:
    source = actions(stage)
    # Keep the depth-sorted head transform, substituting source coordinates only
    # in the index pass. The Commander caps reach one row above the helmets.
    # Bare passes retain the collar and forearms underneath shorter cuts.
    source = source.replace(b"sprite(hp,headAngle,[39,57,12,25]", b"sprite(hp,headAngle,[40,56,11,25]")
    source = source.replace(b"const shell=data.hat", b"return opt.uv?pack(x,y,255):0;const shell=data.hat")
    source = source.replace(
        b"if(abs(ang)>.055||scaleY<.95){",
        b"if(material!==HEAD&&(abs(ang)>.055||scaleY<.95)){",
    )
    return garments(source) + b"\n" + Path(__file__).with_name("field.cjs.in").read_bytes()


def derive(stage: Path) -> dict[str, bytes]:
    script = program(stage)
    scripts = {"Crimson/Gatling": ordnance_drawing.gatling(script, ordnance_drawing.STANDING)}

    def weapon(key):
        return subprocess.check_output(["node", "--permission", "--input-type=commonjs", "-", key, "Gatling"],
                                       input=scripts.get(key, script))

    with ThreadPoolExecutor(max_workers=len(GUNS)) as pool:
        payload = b"".join(pool.map(weapon, GUNS))
    return {"field.bin": zlib.compress(payload, 9)}
