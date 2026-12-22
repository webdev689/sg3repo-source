"""Confirm that the kit's demo cues and weapon reports never enter a live soldier's track, nor the sounds the owner's
recordings take."""
import json
from pathlib import Path
import struct
import sys
import tempfile
import unittest
import wave
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parent))
import derive_foley as foley  # noqa: E402  pylint: disable=wrong-import-position

FRAMES = 60
# A stand-in for the kit's synthesiser: each event holds its power for a frame.
AUDIO = """exports.sound = (events) => {
  const wave = new Float32Array(%d)
  for (const event of events) wave.fill(event.power, event.f * 2205, (event.f + 1) * 2205)
  return wave
}""" % (FRAMES * foley.FRAME)
FOLEY = "const { sound } = require('./audio.cjs'); exports.mix = (events) => sound(events)"


def event(kind, frame, power):
    return {"type": kind, "f": frame, "power": power}


class FoleyTests(unittest.TestCase):
    def kit(self, stage, ship=1.0):
        """A kit whose files hold what its synthesiser makes, times `ship`."""
        root = stage / "aftermath/Deaths"

        def write(name, value):
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(value if isinstance(value, str) else json.dumps(value), encoding="utf-8")

        def record(path, track):
            path.parent.mkdir(parents=True, exist_ok=True)
            pcm = [0] * FRAMES
            for item in track:
                if item["type"] != "hit":
                    pcm[item["f"]] = round(item["power"] * 32767 * ship)
            with wave.open(str(path), "wb") as sound:
                sound.setparams((1, 2, foley.RATE, 0, "NONE", ""))
                sound.writeframesraw(b"".join(struct.pack("<h", value) * foley.FRAME for value in pcm))

        write("Source/audio.cjs", AUDIO)
        write("Source/foley.cjs", FOLEY)
        short = [event("hit", 1, 0.5), event("rifle", 3, 0.25), event("body", 5, 0.125)]
        for take in foley.SHORT:
            record(root / f"Audio/Dorset/{take}-foley.wav", short)
        write("Sheets/Dorset/events.json", {take: [short] * 8 for take in foley.SHORT})
        write("Sheets/Dorset/manifest.json", {"clips": {take: {"seed": 7} for take in foley.SHORT}})
        turns = [[event("hit", 1, 0.5), event("rifle", 48, power), event("drip", frame, 0.125)]
                 for power, frame in ((0.25, 50), (0.5, 51))]
        maps = {}
        for take in foley.LONG:
            names = [f"{take}-002-foley.wav", f"{take}-004-foley.wav"]
            for name, track in zip(names, turns):
                record(root / "Expansion/Sound" / name, track)
            maps[take] = [{"foley": name} for name in names] * 4
        write("Expansion/Dorset/events.json", {take: turns * 4 for take in foley.LONG})
        write("Expansion/Dorset/manifest.json", {"clips": {take: {"frames": FRAMES} for take in foley.LONG}})
        index = {"directions": "S SE E NE N NW W SW".split(), "ms": 50, "factions": {"Dorset": maps}}
        write("Expansion/Sound/index.json", index)
        return index, write

    def test_bank_starts_on_the_impact_and_names_the_contacts_it_leaves_out(self):
        with tempfile.TemporaryDirectory() as temp:
            stage = Path(temp)
            index, write = self.kit(stage)
            raw = zlib.decompress(foley.derive(stage)["dorset.bin"])
            size, = struct.unpack_from("<I", raw)
            bank = json.loads(raw[4:4 + size])
            takes, contacts = bank["takes"], bank["contacts"]
            pcm = memoryview(raw)[4 + size:].cast("h")
            self.assertEqual(len(takes), 18)
            head = takes["head"][1]
            self.assertEqual([pcm[head + frame * foley.FRAME] for frame in (0, 2, 4)], [0, 8192, 0])
            self.assertEqual(contacts["head"], [[[4 * foley.FRAME, "body", 0.125]]] * 8)
            self.assertEqual(pcm[takes["interrupt"][1] + 2 * foley.FRAME], 8192)
            self.assertEqual(contacts["interrupt"][1], [[5 * foley.FRAME, "drip", 0.125]])
            self.assertEqual(takes["wound"][0], foley.FRAME * 9)
            self.assertEqual(contacts["wound"], [[]] * 8)
            first, other, same = takes["crawl"][1:4]
            self.assertEqual(first, same)
            at = 47 * foley.FRAME
            self.assertEqual(pcm[first + at] ^ pcm[other + at], 16384)
            index["factions"]["Dorset"]["reach"][0]["foley"] = "reach-002-full.wav"
            write("Expansion/Sound/index.json", index)
            with self.assertRaisesRegex(ValueError, "Invalid foley map"):
                foley.derive(stage)

    def test_refuses_a_synthesiser_that_no_longer_makes_the_kits_own_files(self):
        with tempfile.TemporaryDirectory() as temp:
            self.kit(Path(temp), ship=0.9)
            with self.assertRaisesRegex(ValueError, "no longer makes chest-foley.wav"):
                foley.derive(Path(temp))
