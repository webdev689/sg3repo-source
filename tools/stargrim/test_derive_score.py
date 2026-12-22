"""Offline checks of the selected mix, using a temporary bank with short, distinct recordings."""

import hashlib
import io
import json
from pathlib import Path
import tempfile
import unittest
import wave

if __package__:
    from . import art, derive_score
else:
    import art
    import derive_score


def recording(number):
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setparams((1, 2, 24000, 0, "NONE", ""))
        audio.writeframes(bytes([number, 0]) * (number + 1))
    return output.getvalue()


class DeriveScoreTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.stage = Path(folder.name)
        self.runtime = self.stage / "audio-v3/Runtime"
        (self.runtime / "Audio").mkdir(parents=True)
        slots = {}
        for number in reversed(range(66)):
            name = f"sound{number:02d}"
            path = f"Audio/{name}.wav"
            data = recording(number)
            (self.runtime / path).write_bytes(data)
            slots[name] = {"path": path, "sha256": hashlib.sha256(data).hexdigest(), "loop": number >= 55, "gain": 1.25}
        routes = {f"cue{i}": {"slot": "sound00"} for i in range(633)}
        routes["cue1"] = {"slot": None, "reason": "aim"}
        routes["cue2"] = {"slot": "sound01", "rate": 0.91, "gain": 0.8}
        routes["cue3"] = {"slot": "sound00", "sequence": "burst0"}
        sequences = {f"burst{i}": {"durationMs": 500, "cues": [{"id": "cue2", "atMs": 120}]} for i in range(64)}
        self.bank = {"version": 2, "revision": 3, "locked": True,
                     "slots": slots, "routes": routes, "sequences": sequences}

    def derive(self):
        (self.runtime / "bank.json").write_text(json.dumps(self.bank), encoding="utf-8")
        return derive_score.derive(self.stage)

    def test_records_whole_wavs_in_name_order_and_leaves_loops_loose(self):
        files = self.derive()
        self.assertEqual(set(files), {"effects.bin", "index.json"})
        index = json.loads(files["index.json"])
        self.assertEqual(index["revision"], 3)
        self.assertEqual(index["routes"], self.bank["routes"])
        self.assertEqual(index["sequences"], self.bank["sequences"])
        self.assertEqual(set(index["slots"]), set(self.bank["slots"]))
        offset = 0
        for number in range(66):
            name = f"sound{number:02d}"
            if number >= 55:
                self.assertEqual(index["slots"][name], {"gain": 1.25, "file": f"audio-v3/{name}"})
                continue
            data = recording(number)
            self.assertEqual(index["slots"][name], {"gain": 1.25, "offset": offset, "size": len(data)})
            self.assertEqual(files["effects.bin"][offset:offset + len(data)], data)
            offset += len(data)
        self.assertEqual(len(files["effects.bin"]), offset)

    def test_first_lights_routes_keep_gain_effects_and_separate_combat_pulses(self):
        # Exercise the actual game keys and require the registered release pack for every part.
        cues = "title survey wreck identity signal hunt bulwark release sky siege arrival aftermath".split()
        drums = ["hunt", "bulwark", "siege"]
        original = self.derive()
        routes = self.bank["routes"]
        for i, name in enumerate(drums):
            del routes[f"cue{i + 50}"]
            routes[f"orbit.score.{name}.1"] = {"slot": None, "reason": "merged percussion"}
        for i, name in enumerate(cues):
            del routes[f"cue{i + 70}"]
            routes[f"orbit.score.{name}.0"] = {"slot": "sound55"}
        files = self.derive()
        self.assertEqual(files["effects.bin"], original["effects.bin"])
        index = json.loads(files["index.json"])
        self.assertEqual(index["sequences"], self.bank["sequences"])
        self.assertEqual(index["routes"]["cue2"], routes["cue2"])
        assets = art.table(art.TABLE.read_text(encoding="utf-8"))
        table = {key: path for key, path, *_ in assets}
        music = [row for row in assets if row[1].startswith("firstlights/")]
        self.assertEqual(len(music), 16)
        self.assertFalse(art.studio_kit.held(music))
        for layer, names, prefix in [(0, cues, "theme"), (1, drums, "pulse")]:
            for name in names:
                key = f"{prefix}-{name}"
                self.assertEqual(index["routes"][f"orbit.score.{name}.{layer}"], {"slot": key})
                self.assertEqual(index["slots"][key], {"gain": 1.25, "file": f"audio-v3/{key}"})
                self.assertEqual(table[f"audio-v3/{key}"], f"firstlights/{key}.ogg")
        self.assertEqual(table["opening/score"], "firstlights/opening.ogg")
        # Made from First Lights' own with the owner's recorded crowd (court_market.py).
        for name in ("arrival", "court"):
            self.assertEqual(table[f"raum/{name}"], f"freesound/{name}.ogg")

    def test_input_key_order_does_not_change_either_download(self):
        before = self.derive()
        for key in ("slots", "routes", "sequences"):
            self.bank[key] = dict(reversed(self.bank[key].items()))
        self.assertEqual(self.derive(), before)

    def test_refuses_changed_effects_and_loops(self):
        for name in ("sound00", "sound65"):
            path = self.runtime / self.bank["slots"][name]["path"]
            original = path.read_bytes()
            path.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, f"Wrong SHA-256 for {name}"):
                self.derive()
            path.write_bytes(original)

    def test_refuses_an_unlocked_or_incomplete_selection(self):
        self.bank["locked"] = False
        with self.assertRaisesRegex(ValueError, "locked"):
            self.derive()
        self.bank["locked"] = True
        self.bank["slots"].pop("sound64")
        with self.assertRaisesRegex(ValueError, "55 effects"):
            self.derive()

    def test_refuses_paths_outside_the_bank_and_invalid_levels(self):
        slot = self.bank["slots"]["sound00"]
        slot["gain"] = -1
        with self.assertRaisesRegex(ValueError, "gain"):
            self.derive()
        slot["gain"] = 1
        slot["path"] = "../elsewhere.wav"
        with self.assertRaisesRegex(ValueError, "path"):
            self.derive()

    def test_refuses_dangling_routes_and_cues(self):
        self.bank["sequences"]["burst0"]["cues"][0]["id"] = "unknown"
        with self.assertRaisesRegex(ValueError, "Unknown cue"):
            self.derive()
        self.bank["routes"]["cue3"]["sequence"] = "unknown"
        with self.assertRaisesRegex(ValueError, "Unknown sequence"):
            self.derive()
        self.bank["routes"]["cue0"]["slot"] = "unknown"
        with self.assertRaisesRegex(ValueError, "Unknown slot"):
            self.derive()


if __name__ == "__main__":
    unittest.main()
