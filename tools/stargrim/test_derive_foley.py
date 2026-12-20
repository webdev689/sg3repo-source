"""Confirm that the kit's demo cues and weapon reports never enter a live soldier's track."""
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


class FoleyTests(unittest.TestCase):
    def write(self, path, value):
        with wave.open(str(path), "wb") as sound:
            sound.setparams((1, 2, foley.RATE, 0, "NONE", ""))
            for index in range(50):
                sound.writeframesraw(struct.pack("<h", value + index) * foley.FRAME)

    def test_bank_uses_impact_cels_and_lossless_alternate_takes(self):
        with tempfile.TemporaryDirectory() as temp:
            stage = Path(temp)
            root = stage / "aftermath/Deaths"
            folder = root / "Audio/Dorset"
            folder.mkdir(parents=True)
            for name in foley.SHORT:
                self.write(folder / f"{name}-foley.wav", 200)
            folder = root / "Expansion/Sound"
            folder.mkdir(parents=True)
            takes = {}
            for name in foley.LONG:
                names = [f"{name}-002-foley.wav", f"{name}-004-foley.wav"]
                self.write(folder / names[0], 300)
                self.write(folder / names[1], -400)
                takes[name] = [{"foley": file} for file in names] * 4
            index = {"directions": "S SE E NE N NW W SW".split(), "ms": 50, "factions": {"Dorset": takes}}
            (folder / "index.json").write_text(json.dumps(index), encoding="utf-8")
            raw = zlib.decompress(foley.derive(stage)["dorset.bin"])
            size, = struct.unpack_from("<I", raw)
            table = json.loads(raw[4:4 + size])
            pcm = memoryview(raw)[4 + size:].cast("h")
            self.assertEqual(len(table), 18)
            self.assertEqual(pcm[table["head"][1]], 201)
            self.assertEqual(pcm[table["interrupt"][1]], 346)
            self.assertEqual(table["wound"][0], foley.FRAME * 9)
            self.assertEqual(pcm[table["wound"][1] + table["wound"][0] - 1], 0)
            first, other, same = table["crawl"][1:4]
            self.assertEqual(first, same)
            self.assertEqual(pcm[first] ^ pcm[other], -399)
            takes["reach"][0]["foley"] = "reach-002-full.wav"
            (folder / "index.json").write_text(json.dumps(index), encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Invalid foley map"):
                foley.derive(stage)
