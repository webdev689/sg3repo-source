"""Four actual Stargrim hip-fire teams on one GPU page. Preserve source cells and the 48,72 foot pivot.

The original unfiltered RGBA strips are already unpremultiplied. Copy rows directly so the atlas
builder needs only Python, like the other art derivatives on the deployment runner.
"""
import json
import struct
import zlib

PACKS = ("weapons",)
KITS = ("Crimson/Claret", "Jovian/Horizon", "Dorset/Bulwark", "Saturnian/Furrow")
SOURCE = "weapons/Stargrim-Hip-Fire-v1.84.0/Shared/Weapons/HipFire/Sheets"
PNG = b"\x89PNG\r\n\x1a\n"


def scanlines(blob):
    if not blob.startswith(PNG):
        raise ValueError("expected a PNG")
    offset = len(PNG)
    data = bytearray()
    stride = height = 0
    while offset < len(blob):
        size, tag = struct.unpack_from(">I4s", blob, offset)
        body = blob[offset+8:offset+8+size]
        checksum, = struct.unpack_from(">I", blob, offset+8+size)
        if zlib.crc32(tag + body) != checksum:
            raise ValueError("corrupt strip")
        if tag == b"IHDR":
            width, height = struct.unpack_from(">II", body)
            if body[8:] != bytes((8, 6, 0, 0, 0)):
                raise ValueError("expected 8-bit RGBA strips")
            stride = 4 * width + 1
        elif tag == b"IDAT":
            data.extend(body)
        offset += size+12
    pixels = zlib.decompress(data)
    if not stride or len(pixels) != stride*height or any(pixels[::stride]):
        raise ValueError("expected unfiltered rows in the original hip-fire kit")
    return stride, pixels


def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag+data))


def derive(stage):
    base = stage / SOURCE
    sheet = json.loads((base / "clips.json").read_bytes())
    if (sheet["frame"], sheet["pivot"], sheet["directions"], sheet["stride"]["stepMs"]) != (
        [96,80], [48,72], ["S","SE","E","NE","N","NW","W","SW"], 80
    ):
        raise ValueError("expected the Stargrim hip-fire v1.84.0 rig")
    width, height = 96 * 23, 640 * len(KITS)
    pitch = width*4 + 1
    dst = bytearray(height * pitch)
    for outfit, key in enumerate(KITS):
        item = sheet["items"][key]
        hip = item["clips"]["Hip"]["columns"][0]
        poses = [hip, *item["clips"]["Fire"]["columns"]]
        if len(poses) != 11:
            raise ValueError("fire clip has changed")
        found = set()
        for page in item["pages"]:
            stride, src = scanlines((base / page["file"]).read_bytes())
            for walk in range(page["groups"]):
                step = walk + page["stride"]
                for pose, col in enumerate(poses if step == 0 else [hip]):
                    at = col - page["column"]
                    if not 0 <= at < page["count"]:
                        continue
                    slot = pose if step == 0 else step + 10
                    found.add(slot)
                    for y in range(640):
                        a = (walk*640+y)*stride + 1 + at*384
                        b = (outfit*640+y)*pitch + 1 + slot*384
                        dst[b:b+384] = src[a:a+384]
        if found != set(range(23)):
            raise ValueError("incomplete team sheet")
    meta = struct.pack(">II5B",width,height,8,6,0,0,0)
    atlas = PNG + chunk(b"IHDR",meta) + chunk(b"IDAT",zlib.compress(dst,9)) + chunk(b"IEND",b"")
    return {"fireteams.png":atlas}
