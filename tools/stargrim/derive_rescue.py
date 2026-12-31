"""Bake the paired, unarmed lift and carry from the native 1.84.0 motion rig."""

from base64 import b64encode
from hashlib import sha256
from pathlib import Path
import struct
import subprocess
import zlib

from derive_raum import PNG, chunk

PACKS = ("master",)
SOURCE = Path("master/Stargrim-Assets-v1.84.0/Factions/Crimson-Foundry/Character")
RIG = "5122541baa1be99b4ebbddec827d67b69dcfd8d4d9f9335b0afb4406906aed4c"
LAYERS = {
    "body": ("Layers/Bodies.png", "59cf8e5b7cab4d39f8bdc83d6663c1db4926548c3e3b70ac5c5ca41278bb9c16"),
    "hat": ("Layers/Helmets.png", "3e95c3f26553eb6863f8047e0711a74a4b776d7830ec6b0183d4ba5c2e22629b"),
    "cut": ("Bionics/Cutouts.png", "bfd1fce71f83ea18d2193beca573538e7ffe810055569b8e44a2f326807426c1"),
    "limbs": ("Bionics/Limbs.png", "5712ab826194d237efea9096f403c85bc1b99196dff4ae06f2359e26d4cfeb98"),
}
WIDTH, HEIGHT = 8 * 96, 35 * 80


def checked(path: Path, expected: str) -> bytes:
    blob = path.read_bytes()
    if sha256(blob).hexdigest() != expected:
        raise ValueError(f"Expected the original 1.84.0 motion kit at {path}")
    return blob


def derive(stage: Path) -> dict[str, bytes]:
    base = stage / SOURCE
    rig = checked(base / "Motion/Source/rig.js", RIG)
    # Keep the rig's own depth-sorted material labels for the two uniform palettes.
    rig = rig.replace(b"return {frame:state.frame,", b"return {tags:state.tags,frame:state.frame,")
    # Clear only the carrier draw calls, *before* depth sorting, so his silhouette
    # cannot cut holes in the passenger seen from his eyes.
    start = b"if(t<=11){\n   // Until contact"
    rig = rig.replace(start, b"if(opt.passengerOnly)state.queue.length=0;" + start)
    # The second rendering carries the source coordinates of the visible head pixels.
    # In the base rendering the player's head is omitted so a player-selected hat or
    # haircut can expose the shoulder, high collar or passenger underneath it.
    rig = rig.replace(b"const shell=data.hat", b"if(hauler)return opt.uv?pack(x,y,255):0;const shell=data.hat")
    # At chest distance one native texel can cover four hand pixels. Sample
    # the same source artwork, rotation, bone width and lighting at three
    # positions along each axis. The central sample is the original rig.
    rig = rig.replace(b"const u=ox+i*a+j*b,v=oy+(j*a-i*b)/scaleY",
                      b"const I=i+sampleX,J=j+sampleY,u=ox+I*a+J*b,v=oy+(J*a-I*b)/scaleY")
    rig = rig.replace(b"const h=(i-x)*dx+(j-y)*dy,k=clamp(h/len),r=mix(w0,w1,roundShoulder?k*k:k),l=(i-x)*dy-(j-y)*dx",
                      b"const X=i+sampleX-x,Y=j+sampleY-y,h=X*dx+Y*dy,k=clamp(h/len),r=mix(w0,w1,roundShoulder?k*k:k),l=X*dy-Y*dx")
    # In a second pass keep the rig's projected coordinates for the field uniforms.
    # The head can show a different silhouette on each player. Record both, in
    # draw order, without erasing the sleeves and shoulders underneath.
    rig = rig.replace(b"const plot=(x,y,v)=>", b"let uFit=0,vFit=0,legSide=0;const plot=(x,y,v)=>")
    rig = rig.replace(b"owner[i]=material", b"""
   if(opt.fit){
    if(decal)return
    const label=material+(death?16:0)+(legSide&&material<=5?32:0)+(C<-.01&&!death?64:0)
    surfaceOf(frame,i,label,uFit,vFit)
   }
   owner[i]=material""")
    rig = rig.replace(b"let col=read(x,y)", b"""
    if(opt.fit){
     if(material===HEAD){
      if(x>=34&&x<=62&&y>=7&&y<=29)headOf(frame,cx+i,cy+j,x,y,hdir,death)
      continue
     }
     uFit=x;vFit=y
    }
    let col=read(x,y)""")
    rig = rig.replace(b"[39,57,12,25],48,18", b"opt.fit?[34,62,7,29]:[39,57,12,25],48,18")
    rig = rig.replace(b"const L=clamp(.5+(l-.225)", b"""
    if(opt.fit){uFit=round(8+8*clamp(l/r,-1,1));vFit=round(12*k)}
    const L=clamp(.5+(l-.225)""")
    for part in (b"HIP", b"LEG"):
        rig = rig.replace(b"     material=" + part + b"\n", b"     legSide=right;material=" + part + b"\n")
    rig = rig.replace(b"plot(px,py,color)", b"uFit=0;vFit=64;plot(px,py,color)")
    rig = rig.replace(b"for(let i=0;i<N;i++)if(body[i])", b"""
    if(opt.fit)putDown(body,state.frame,delta)
    for(let i=0;i<N;i++)if(body[i])""")
    rig = b"let sampleX=0,sampleY=0;\n" + rig
    layers = b",".join(
        key.encode() + b":'" + b64encode(checked(base / file, digest)) + b"'"
        for key, (file, digest) in LAYERS.items()
    )
    render = Path(__file__).with_name("rescue.cjs.in").read_bytes()
    render += Path(__file__).with_name("rescueFit.cjs.in").read_bytes()
    program = rig + b"\nconst layers={" + layers + b"};\n" + render
    rows = subprocess.check_output(["node", "--permission", "--input-type=commonjs", "-"], input=program)

    def image(blob: bytes, width: int, height: int) -> bytes:
        if len(blob) != (width * 4 + 1) * height:
            raise ValueError("Incomplete rescue atlas")
        header = struct.pack(">II5B", width, height, 8, 6, 0, 0, 0)
        return PNG + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(blob, 9)) + chunk(b"IEND", b"")

    cut = (WIDTH * 4 + 1) * HEIGHT
    near = cut + (3 * WIDTH * 4 + 1) * 3 * 480
    fitting = rows[near:]
    if len(fitting) < 139 * 4 or 139 * 4 + struct.unpack_from("<I", fitting, 138 * 4)[0] * 6 != len(fitting):
        raise ValueError("Incomplete rescue clothing and heads")
    return {
        "carry.png": image(rows[:cut], WIDTH, HEIGHT),
        "cradle.png": image(rows[cut:near], 3 * WIDTH, 3 * 480),
        "fitting.bin": zlib.compress(fitting, 9),
    }
