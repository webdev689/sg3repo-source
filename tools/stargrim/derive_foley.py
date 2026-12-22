"""The Dorset reactions from Deaths v2, less the weapon mix and the sounds the owner's recordings take.

The kit's own synthesiser mixes each action again without its bodies, knees, hands, dragging and drips
(`falls.cjs.in`), once its whole mix proves the same as the file the kit ships. The bank names when and how loud each
of those stood, and the client lays the recordings there. Each action has eight direction slots. Duplicate takes share
one region of the bank. Directional takes differ only at a few contacts, so storing their XOR against the first
compresses losslessly.
"""
import base64
import hashlib
import json
from pathlib import Path
import re
import struct
import subprocess
import wave
import zlib

PACKS = ("aftermath",)
SHORT = ("chest", "gut", "back", "neck", "head", "arm", "elbow", "leg", "knee", "cross", "blast", "gib")
LONG = ("reach", "crawl", "clutch", "sky", "wound", "interrupt")
RATE = 44100
FRAME = RATE // 20


def recording(path):
    """The samples of one of the kit's own mixes."""
    with wave.open(str(path), "rb") as source:
        if (source.getnchannels(), source.getsampwidth(), source.getframerate()) != (1, 2, RATE):
            raise ValueError(f"Expected mono 44.1 kHz PCM16 in {path}")
        count = source.getnframes()
        raw = source.readframes(count)
    if len(raw) != count * 2 or count < FRAME * 10:
        raise ValueError(f"Truncated foley in {path}")
    return raw


def first(take):
    # Start on the impact cel. The interruption recording includes an entire lead-in
    # from Last Reach. That lead-in is already playing when a follow-up round lands.
    return 46 if take == "interrupt" else 1


def cut(raw, take):
    """The part of a take the game plays."""
    if len(raw) <= first(take) * FRAME * 2:
        raise ValueError(f"Missing impact in {take}")
    if take == "wound":
        # The example drops its rifle and starts walking. Our standing trooper keeps the gun.
        # Stop before those cues and taper the contact tail over the final 10 ms.
        trimmed = bytearray(raw[FRAME * 2:FRAME * 10 * 2])
        for i in range(441):
            offset = len(trimmed) - (i + 1) * 2
            value, = struct.unpack_from("<h", trimmed, offset)
            struct.pack_into("<h", trimmed, offset, value * i // 441)
        return bytes(trimmed)
    return raw[first(take) * FRAME * 2:]


def placed(contacts, take, count):
    """Each contact from the take's own start, but one with under 0.1 s of the take left to sound in."""
    starts = [((frame - first(take)) * FRAME, kind, level) for frame, kind, level in contacts]
    return [list(contact) for contact in starts if 0 <= contact[0] <= count - 2 * FRAME]


def mixed(root):
    """Each take's directions without the owner's sounds, from the kit's synthesiser."""
    def read(name):
        return json.loads((root / name).read_bytes())

    short, long = (read(f"{folder}/Dorset/events.json") for folder in ("Sheets", "Expansion"))
    clips = {**read("Sheets/Dorset/manifest.json")["clips"], **read("Expansion/Dorset/manifest.json")["clips"]}
    asked = {
        "sources": {name: (root / "Source" / f"{name}.cjs").read_text(encoding="utf8") for name in ("audio", "foley")},
        "short": {take: {"seed": clips[take]["seed"], "track": short[take][0]} for take in SHORT},
        "long": {take: {"frames": clips[take]["frames"], "tracks": long[take]} for take in LONG},
    }
    script = Path(__file__).with_name("falls.cjs.in").read_text(encoding="utf8")
    return json.loads(subprocess.run(
        ["node", "--permission", "--input-type=commonjs", "-e", script],
        input=json.dumps(asked).encode(), stdout=subprocess.PIPE, check=True,
    ).stdout)


def derive(stage: Path) -> dict[str, bytes]:
    root = stage / "aftermath/Deaths"
    expanded = root / "Expansion/Sound"
    index = json.loads((expanded / "index.json").read_bytes())
    if index["directions"] != ["S", "SE", "E", "NE", "N", "NW", "W", "SW"] or index["ms"] != 50:
        raise ValueError("Unexpected death timing or directions")
    files = {take: [root / "Audio/Dorset" / f"{take}-foley.wav"] for take in SHORT}
    for take in LONG:
        names = [row["foley"] for row in index["factions"]["Dorset"][take]]
        if len(names) != 8 or not all(re.fullmatch(take + r"-[0-9]{3}-foley\.wav", n) for n in names):
            raise ValueError(f"Invalid foley map for {take}")
        files[take] = [expanded / name for name in names]
    data = bytearray()
    takes, contacts = {}, {}
    for take, mixes in mixed(root).items():
        for path, mix in zip(files[take], mixes, strict=True):
            if hashlib.sha256(recording(path)).hexdigest() != mix["whole"]:
                raise ValueError(f"The kit's synthesiser no longer makes {path.name}")
        tracks = [cut(base64.b64decode(mix["dry"]), take) for mix in mixes]
        base = tracks[0]
        starts = {base: len(data) // 2}
        data.extend(base)
        for raw in tracks:
            if raw in starts:
                continue
            if len(raw) != len(base):
                raise ValueError(f"Inconsistent take lengths for {take}")
            starts[raw] = len(data) // 2
            data.extend(a ^ b for a, b in zip(base, raw))
        slots = 8 // len(tracks)
        takes[take] = [len(base) // 2, *[starts[raw] for raw in tracks] * slots]
        contacts[take] = [placed(mix["contacts"], take, len(base) // 2) for mix in mixes] * slots
    header = json.dumps({"takes": takes, "contacts": contacts}, separators=(",", ":")).encode()
    if len(header) % 2:
        header += b" "
    body = struct.pack("<I", len(header)) + header + data
    return {"dorset.bin": zlib.compress(body, 9)}
