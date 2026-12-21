"""Conquest WebGPU 2.1's HUD bake, using the same icon paths, sheets and fonts in v3.

The v3 sector images predate the monochrome seals. The three authored paths below come
from Conquest v4's handoff/crests/*.svg, also used for Iron Vow WebGPU 2.1. V3 has all the
other source art. No scripts from the reference kit run during this bake.
"""

import io
import json
from pathlib import Path
import re
import sys

import cairosvg
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

CRESTS = {
    "haven-reach": '<path d="M12 1 14 9 22 12 14 14 12 23 10 14 2 12 10 9Z"/>'
                   '<path d="M4 7 8 4 M16 4 20 7 M5 17 8 20 M16 20 19 17" '
                   'stroke="white" fill="none" stroke-width="1.6"/>',
    "ash-march": '<path d="M12 1 22 18 17 18 12 10 7 18 2 18Z M12 14 16 21H8Z"/>',
    "pale-veil": '<path d="M1 4 10 10 12 21 6 14Z M23 4 14 10 12 21 18 14Z M12 1 15 5 12 9 9 5Z"/>',
}


def bake(kit: Path, output: Path):
    art = kit / "art"
    atlas = Image.new("RGBA", (2048, 2048))
    frames = {}
    left = top = 2
    row = 0

    def add(key, image, *metrics):
        nonlocal left, top, row
        width, height = image.size
        if left + width + 2 > atlas.width:
            left, row, top = 2, 0, top + row + 4
        if top + height + 2 > atlas.height:
            raise ValueError("Conquest sheet overflow")
        atlas.paste(image.convert("RGBA"), (left, top))
        frames[key] = [left, top, width, height, *metrics]
        row = max(row, height)
        left += width + 4

    def vector(key, size, paths):
        xml = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" fill="white">{paths}</svg>'
        data = cairosvg.svg2png(bytestring=xml.encode(), output_width=60, output_height=60)
        add(key, Image.open(io.BytesIO(data)))

    add("logo", Image.open(art / "logo.png").resize((560, 120), Image.Resampling.NEAREST))
    fleet = Image.open(art / "fleet.png")
    for index in range(4):
        for kind in ("faction", "unit"):
            key = f"{kind}{index}"
            add(key, Image.open(art / f"{key}.png"))
        x, y = index % 2 * 300, index // 2 * 144
        add(f"pod{index}", fleet.crop((x + 228, y + 4, x + 292, y + 80)))
    guns = Image.open(art / "guns.png")
    add("gatling", guns.crop((0, guns.height - 56, 128, guns.height)))
    for index, sector in enumerate(json.loads((kit / "handoff/territories.json").read_bytes())["sectors"]):
        vector(f"crest{index}", 24, CRESTS[sector["id"]])
    app = (kit / "src/App.js").read_text(encoding="utf-8")
    for key, path in re.findall(r"(?:^|,)\s*(\w+):'(M[^']+)'", app, re.M):
        vector("icon-" + key, 16, f'<path fill-rule="evenodd" d="{path}"/>')

    for face, name in (("mono", "DMMono-Regular"), ("signal", "Stargrim-Signal"), ("display", "Stargrim-Display")):
        font = TTFont(art / (name + ".woff2"))
        font.flavor = None
        stream = io.BytesIO()
        font.save(stream)
        stream.seek(0)
        size = 80 if face == "display" else 52
        raster = ImageFont.truetype(stream, size)
        sample = raster.getbbox("H", anchor="ls")
        centre = (sample[1] + sample[3]) / 2
        for char in "".join(map(chr, range(32, 127))) + "·–—×−…→←’↑↓‹›°•✓◆":
            if ord(char) not in font.getBestCmap():
                continue
            x, y, end, bottom = raster.getbbox(char, anchor="ls")
            image = Image.new("RGBA", (max(1, end - x), max(1, bottom - y)), (255, 255, 255, 0))
            ImageDraw.Draw(image).text((-x, -y), char, font=raster, fill="white", anchor="ls")
            add(face + char, image, size, x, y - centre, raster.getlength(char))

    atlas.crop((0, 0, 2048, top + row + 2)).save(output / "hud.png")
    (output / "hud.json").write_bytes(json.dumps(frames, separators=(",", ":")).encode())


if __name__ == "__main__":
    bake(*map(Path, sys.argv[1:]))
