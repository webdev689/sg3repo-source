"""Pack the sealed Panther v13: its exterior, wheel hubs and two gun joints, and apart from them what its windows show.

Use the source rig's axes, light bake and atlas. The exterior leaves out the cabin behind its opaque glass and reindexes
only the surviving vertices. A Panther a commander called down has clear glass, so its cabin, the driver's wheel, the
belts of each seat and the speed on the dash are a mesh of their own. The four who sit there and the speed's pictures
come beside it as the source packed them. No Blender dependency.
"""

import gzip
import json
import struct

PACKS = ("vehicle",)
PARTS = ("body", "glass", "Turret", "TurretBarrel", "WheelFL", "WheelFR", "WheelRL", "WheelRR")
INSIDE = ("glass", "Steering", "LooseFL", "LooseFR", "LooseRL", "LooseRR")
SOURCE = struct.Struct("<3h2H3BB3bx")
# Where the dash's speed is on the paint sheet: left, top, right and bottom, as the source quantized them.
SPEED = (34950, 25474, 46201, 28670)


def within(rows):
    """Whether a face is wholly inside the cabin."""
    return all(abs(x) < 9300 and 7500 < y < 20200 and -12100 < z < 13200 for x, y, z, *_ in rows)


def speed(rows):
    """Whether a face is the dash's display of the speed."""
    left, top, right, bottom = SPEED
    return all(left <= u <= right and top <= v <= bottom for _x, _y, _z, u, v, *_ in rows)


def faces(data, metadata, name):
    """Each face of one batch: its three vertices' numbers, and their rows."""
    split = metadata["split"]
    if split % SOURCE.size or split <= 0 or len(data) < split or (len(data) - split) % 12:
        raise ValueError("Invalid Panther mesh layout")
    first, length = metadata["offsets"][name]
    if min(first, length) < 0 or not length or length % 3 or split + 4 * (first + length) > len(data):
        raise ValueError("Invalid Panther batch " + name)
    stream = memoryview(data)[split + 4 * first:split + 4 * (first + length)]
    for face in struct.iter_unpack("<3I", stream):
        if max(face) >= split // SOURCE.size:
            raise ValueError("Invalid Panther vertex")
        yield face, [SOURCE.unpack_from(data, i * SOURCE.size) for i in face]


def mesh(mark, batches):
    """The batches on one list of vertices, under a header that counts the corners of each."""
    vertices, indices, mapping, counts = bytearray(), bytearray(), {}, []
    for batch in batches:
        start = len(indices)
        for face, rows in batch:
            for vertex, row in zip(face, rows):
                if vertex not in mapping:
                    mapping[vertex] = len(mapping)
                    # Store the original quantized position, UV, RGB and material.
                    vertices.extend(struct.pack("<3h2H4B", *row[:9]))
                indices.extend(struct.pack("<H", mapping[vertex]))
        counts.append((len(indices) - start) // 2)
    return struct.pack(f"<4s{1 + len(counts)}I", mark, len(mapping), *counts) + vertices + indices


def pack(data, metadata):
    """The exterior. Its glass is the end of the body's own draw, whose material selects smoked glazing."""
    body, *others = (list(faces(data, metadata, name)) for name in PARTS)
    glass, *others = others
    return mesh(b"PN13", [[one for one in body if not within(one[1])] + glass, *others])


def pack_cabin(data, metadata):
    """What the exterior leaves out: the cabin, the glass over it, the wheel, the belts and the speed."""
    seen = [one for one in faces(data, metadata, "body") if within(one[1])]
    cabin = [one for one in seen if not speed(one[1])]
    dash = [one for one in seen if speed(one[1])]
    if not cabin or not dash:
        raise ValueError("No Panther cabin")
    return mesh(b"PC13", [cabin, *(list(faces(data, metadata, name)) for name in INSIDE), dash])


def derive(stage):
    source = stage / "vehicle/valley/assets/truck"
    raw = gzip.decompress((source / "panther.gz").read_bytes())
    metadata = json.loads((source / "panther.json").read_bytes())
    return {
        "exterior.bin": pack(raw, metadata),
        "cabin.bin": pack_cabin(raw, metadata),
        "crew.bin": (source / "crew.gz").read_bytes(),
        "speed.bin": (source / "dash.gz").read_bytes(),
    }
