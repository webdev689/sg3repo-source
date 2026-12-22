"""Bake Conquest's surface textures, cloud field and site coordinates outside Git.

The Conquest WebGPU 2.1 generator uses the same Worlds.js and world order as
SG3's pinned Conquest v3 pack. Run with the bridge baker's Pillow and Node.

python3 bake_conquest_worlds.py /path/to/Stargrim-Conquest-v3 /path/to/worlds.png
"""
import base64
import csv
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys

WIDTH, HEIGHT = 512, 256
COLUMNS = 6
SOURCE_HASH = "b856fa71e8c08a21f7dfee6b455471a55253933da83c3e9a696116135e747f41"


def chart_worlds(root: Path):
    """Keep each shader tile on its own host, in the order of the checked chart."""
    worlds = json.loads((root / "handoff/scenario.json").read_bytes())["worlds"]
    with Path(__file__).with_name("conquest-board.tsv").open(encoding="utf-8", newline="") as board:
        expected = [row["id"] for row in csv.DictReader(board, delimiter="\t") if row["record"] in ("hub", "world")]
    if len(worlds) != 36 or worlds[0]["id"] != "raum" or [w["id"] for w in worlds] != expected:
        raise ValueError("Expected 36 worlds in chart order with Raum at index zero")
    if any(len(body["regions"]) > 8 for body in worlds):
        raise ValueError("The packed holder indices support at most eight regions")
    return worlds


def bake(root: Path, output: Path) -> None:
    # Only run the original source, which owns the material ramps and uniform noise table.
    source = (root / "src/Worlds.js").read_bytes()
    if hashlib.sha256(source).hexdigest() != SOURCE_HASH:
        raise ValueError("Expected the unchanged Conquest src/Worlds.js")
    worlds = chart_worlds(root)
    from PIL import Image

    with Image.open(root / "art/raum.png") as original:
        raum = original.convert("RGBA").resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    # Expose only the atlas generator. Raum's map is already resized, so its processing
    # begins at the first material adjustment. No view rendering or canvas is involved.
    js = source.decode()
    js = js[:js.index("    const c=makeCanvas(")] + """
    const p = new Uint8ClampedArray(Buffer.from(input.raum, 'base64'));
    """ + js[js.index("    for (let i=0; i<p.length; i+=4)"):]
    js = js[:js.index("  // Optical depths")] + """
      return {atlas, clouds, biomes, lattice};
    }
    const input = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
    const {atlas, clouds, biomes, lattice} = createWorlds(null, {raum: true});
    const output = [Buffer.from(clouds)];
    for (const {kind, seed} of input.bodies) {
      const [sky, heat, wind] = biomes[kind];
      output.push(Buffer.from([sky>>16,sky>>8,sky,heat>>16,heat>>8,heat,
        Math.round(255*wind),seed&255,Math.round(255*lattice[(seed+3)&32767])]));
      output.push(Buffer.from(atlas(kind, seed, input.width)));
    }
    process.stdout.write(Buffer.concat(output));
    """
    payload = {
        "raum": base64.b64encode(raum.tobytes()).decode("ascii"),
        "bodies": [{"kind": body["kind"], "seed": body["seed"]} for body in worlds],
        "width": WIDTH,
    }
    data = subprocess.check_output(
        ["node", "--permission", "--input-type=commonjs", "-e", js], input=json.dumps(payload).encode()
    )
    size = WIDTH * HEIGHT * 4
    if len(data) != 256 * 128 + len(worlds) * (9 + size):
        raise ValueError("Unexpected atlas output from the Conquest terrain generator")
    # Opaque RGB protects the materials against a decoder that premultiplies alpha.
    # The 36 emission masks fit in twelve RGB tiles immediately below the surfaces.
    sheet = Image.new("RGB", (WIDTH * COLUMNS, HEIGHT * 8 + 128))
    sheet.paste(Image.frombytes("L", (256, 128), data[:32768]), (0, HEIGHT * 8))
    slot = []
    for number, body in enumerate(worlds):
        offset = 32768 + number * (9 + size)
        color = Image.frombytes("RGBA", (WIDTH, HEIGHT), data[offset + 9:offset + 9 + size])
        sheet.paste(color.convert("RGB"), (number % COLUMNS * WIDTH, number // COLUMNS * HEIGHT))
        slot.append(color.getchannel("A"))
        if len(slot) == 3:
            tile = number // 3
            sheet.paste(Image.merge("RGB", slot), (tile % COLUMNS * WIDTH, (6 + tile // COLUMNS) * HEIGHT))
            slot.clear()
        row = HEIGHT * 8 + number
        for col in range(3):
            start = offset + col * 3
            sheet.putpixel((256 + col, row), tuple(data[start:start + 3]))
        sites = body["regions"]
        sheet.putpixel((259, row), (len(sites), 255 if body["kind"] == "ocean" else 0,
                                   255 if body["kind"] == "cinder" else 0))
        # Encode the static unit sphere normal of each landing site at 16 bits per axis.
        # The room supplies occupancy and the player selects the active region at runtime.
        for index, site in enumerate(sites):
            lat, lon = site["lat"], site["lon"]
            unit = (math.cos(lat) * math.sin(lon), math.sin(lat), math.cos(lat) * math.cos(lon))
            values = [round((axis + 1) * 32767.5) for axis in unit]
            sheet.putpixel((260 + 2 * index, row), tuple(value >> 8 for value in values))
            sheet.putpixel((261 + 2 * index, row), tuple(value & 255 for value in values))
    output.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(output, "PNG")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    bake(Path(sys.argv[1]), Path(sys.argv[2]))
