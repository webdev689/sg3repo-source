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
    rig = rig.replace(b"return {frame:state.frame,", b"return {tags:state.tags,contacts:state.contacts,frame:state.frame,")
    # Export the same two supporting wrists as the paired shot. Clear only the
    # carrier draw calls, *before* depth sorting, so his silhouette cannot cut
    # holes in the passenger seen from his eyes.
    hand = b"hand=lerp(add(low,0,3.6,.6),grasp,s)"
    rig = rig.replace(hand, hand + b";(q.contacts??=[])[+right]=proj(wrist).map(v=>+v.toFixed(3))")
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
    rig = b"let sampleX=0,sampleY=0;\n" + rig
    layers = b",".join(
        key.encode() + b":'" + b64encode(checked(base / file, digest)) + b"'"
        for key, (file, digest) in LAYERS.items()
    )
    render = Path(__file__).with_name("rescue.cjs.in").read_bytes()
    program = rig + b"\nconst layers={" + layers + b"};\n" + render
    rows = subprocess.check_output(["node", "--permission", "--input-type=commonjs", "-"], input=program)

    def image(blob: bytes, width: int, height: int) -> bytes:
        if len(blob) != (width * 4 + 1) * height:
            raise ValueError("Incomplete rescue atlas")
        header = struct.pack(">II5B", width, height, 8, 6, 0, 0, 0)
        return PNG + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(blob, 9)) + chunk(b"IEND", b"")

    cut = (WIDTH * 4 + 1) * HEIGHT
    end = cut + (3 * WIDTH * 4 + 1) * (3 * 480)
    return {
        "carry.png": image(rows[:cut], WIDTH, HEIGHT),
        "cradle.png": image(rows[cut:end], 3 * WIDTH, 3 * 480),
        "wrists.json": rows[end:],
    }
