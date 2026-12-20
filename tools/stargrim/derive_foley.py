"""The Dorset reactions from Deaths v2. Keep the original mono PCM and omit the weapon mix.

Each action has eight direction slots. Duplicate takes share one region of the bank. Directional
takes differ only at a few contacts, so storing their XOR against the first compresses losslessly.
"""
import json
from pathlib import Path
import re
import struct
import wave
import zlib

PACKS = ("aftermath",)
SHORT = ("chest", "gut", "back", "neck", "head", "arm", "elbow", "leg", "knee", "cross", "blast", "gib")
LONG = ("reach", "crawl", "clutch", "sky", "wound", "interrupt")
RATE = 44100
FRAME = RATE // 20


def samples(path, take):
    with wave.open(str(path), "rb") as source:
        if (source.getnchannels(), source.getsampwidth(), source.getframerate()) != (1, 2, RATE):
            raise ValueError(f"Expected mono 44.1 kHz PCM16 in {path}")
        count = source.getnframes()
        raw = source.readframes(count)
        if len(raw) != count * 2 or count < FRAME * 10:
            raise ValueError(f"Truncated foley in {path}")

    # Start on the impact cel. The interruption recording includes an entire lead-in
    # from Last Reach. That lead-in is already playing when a follow-up round lands.
    impact = 46 if take == "interrupt" else 1
    if count <= impact * FRAME:
        raise ValueError(f"Missing impact in {path}")
    if take == "wound":
        # The example drops its rifle and starts walking. Our standing trooper keeps the gun.
        # Stop before those cues and taper the contact tail over the final 10 ms.
        trimmed = bytearray(raw[FRAME * 2:FRAME * 10 * 2])
        for i in range(441):
            offset = len(trimmed) - (i + 1) * 2
            value, = struct.unpack_from("<h", trimmed, offset)
            struct.pack_into("<h", trimmed, offset, value * i // 441)
        return bytes(trimmed)
    return raw[impact * FRAME * 2:]


def derive(stage: Path) -> dict[str, bytes]:
    root = stage / "aftermath/Deaths"
    expanded = root / "Expansion/Sound"
    index = json.loads((expanded / "index.json").read_bytes())
    if index["directions"] != ["S", "SE", "E", "NE", "N", "NW", "W", "SW"] or index["ms"] != 50:
        raise ValueError("Unexpected death timing or directions")
    data = bytearray()
    table = {}
    for take in SHORT + LONG:
        if take in SHORT:
            files = [root / "Audio/Dorset" / f"{take}-foley.wav"] * 8
        else:
            names = [row["foley"] for row in index["factions"]["Dorset"][take]]
            if len(names) != 8 or not all(re.fullmatch(take + r"-[0-9]{3}-foley\.wav", n) for n in names):
                raise ValueError(f"Invalid foley map for {take}")
            files = [expanded / name for name in names]
        base = samples(files[0], take)
        starts = {files[0]: len(data) // 2}
        data.extend(base)
        for path in files:
            if path in starts:
                continue
            raw = samples(path, take)
            if len(raw) != len(base):
                raise ValueError(f"Inconsistent take lengths for {take}")
            starts[path] = len(data) // 2
            data.extend(a ^ b for a, b in zip(base, raw))
        table[take] = [len(base) // 2, *(starts[path] for path in files)]
    header = json.dumps(table, separators=(",", ":")).encode()
    if len(header) % 2:
        header += b" "
    body = struct.pack("<I", len(header)) + header + data
    return {"dorset.bin": zlib.compress(body, 9)}
