"""Pack the sealed Panther v13 exterior, its wheel hubs and its two gun joints for Raum.

Use the source rig's axes, light bake and atlas. Discard cabin detail behind the
opaque glass and reindex only the surviving vertices. No Blender dependency.
"""

import gzip
import json
import struct

PACKS = ("vehicle",)
PARTS = ("body", "glass", "Turret", "TurretBarrel", "WheelFL", "WheelFR", "WheelRL", "WheelRR")
SOURCE = struct.Struct("<3h2H3BB3bx")


def pack(data, metadata):
    split = metadata["split"]
    if split % SOURCE.size or split <= 0 or len(data) < split or (len(data) - split) % 12:
        raise ValueError("Invalid Panther mesh layout")
    vertices = bytearray()
    indices = bytearray()
    mapping = {}
    counts = []
    for name in PARTS:
        first, length = metadata["offsets"][name]
        if min(first, length) < 0 or not length or length % 3 or split + 4 * (first + length) > len(data):
            raise ValueError("Invalid Panther batch " + name)
        start = len(indices)
        stream = memoryview(data)[split + 4 * first:split + 4 * (first + length)]
        for face in struct.iter_unpack("<3I", stream):
            if max(face) >= split // SOURCE.size:
                raise ValueError("Invalid Panther vertex")
            rows = [SOURCE.unpack_from(data, i * SOURCE.size) for i in face]
            if name == "body" and all(
                abs(x) < 9300 and 7500 < y < 20200 and -12100 < z < 13200 for x, y, z, *_ in rows
            ):
                continue
            for vertex, row in zip(face, rows):
                if vertex not in mapping:
                    mapping[vertex] = len(mapping)
                    # Store the original quantized position, UV, RGB and material.
                    vertices.extend(struct.pack("<3h2H4B", *row[:9]))
                indices.extend(struct.pack("<H", mapping[vertex]))
        counts.append((len(indices) - start) // 2)
    # Merge glass into the single body draw. Its material selects smoked glazing.
    return struct.pack("<4s8I", b"PN13", len(mapping), counts[0] + counts[1], *counts[2:]) + vertices + indices


def derive(stage):
    source = stage / "vehicle/valley/assets/truck"
    raw = gzip.decompress((source / "panther.gz").read_bytes())
    return {"exterior.bin": pack(raw, json.loads((source / "panther.json").read_bytes()))}
