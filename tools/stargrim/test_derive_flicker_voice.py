"""Cold deployment and take-for-take comparison to the original V3 viewer."""
from hashlib import sha256
import json
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import art
else:
    import art


# Each original Stargrim-Flicker-v3/src/voice.cjs sound(name), rounded to mono signed 16-bit LE.
TAKES = {
    "Idle": (59976, "b9597593d71b380ea57ee15e37a266708c12a2f88e6ef98fb59c8e57e68195e3"),
    "Charge": (50715, "0888279d217b9e227a32bd777d96ae71c964187304a8cba43a606f682c1ebd33"),
    "Fire": (29988, "5d0c05eb713a6c55578c2ee679158072c7f77f6fdd894e83c7cbec44bd78995e"),
    "Shift": (21168, "71c66822c0fe8886073994bdc0051d72d9a4dff437d2830202ac7fbb6dd76cdb"),
    "Hurt": (17199, "9d0b11af9db9b7601d6887c1d7cf3945455d807f0d471190ca462bbaebbd081d"),
    "Death": (72765, "1544159b26d5076f0ee7a17844cc5cb963b6c66fd492f55b6e250dd44b9656de"),
    "Stun": (26901, "e2c24f8d4e92a183a63d5048990d6add1994c94c1d851444ccae4b97e8170ad5"),
}


class FlickerVoiceTest(unittest.TestCase):
    def test_the_deploy_builds_all_seven_v3_takes_without_external_audio(self):
        files = [row for row in art.table(art.TABLE.read_text()) if row[0] == "mission/flicker/voice"]
        self.assertEqual(len(files), 1)
        self.assertFalse(art.studio_kit.held(files))
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            stage = root / "stage"
            art.stage_files(files, root, stage, kit=root / "unused.zip")
            sheet = (stage / files[0][1]).read_bytes()
        start = 4 + int.from_bytes(sheet[:4], "little")
        index = json.loads(sheet[4:start])
        self.assertEqual(index["rate"], 44100)
        self.assertEqual(set(index["takes"]), {"orbit.flicker" + name for name in TAKES})
        position = 0
        for name, (length, digest) in TAKES.items():
            offset, count = index["takes"]["orbit.flicker" + name]
            self.assertEqual((offset, count), (position, length))
            data = sheet[start + offset * 2:start + (offset + count) * 2]
            self.assertEqual(sha256(data).hexdigest(), digest, name)
            position += count
        self.assertEqual(len(sheet), start + position * 2)
