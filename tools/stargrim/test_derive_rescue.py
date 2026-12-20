"""The rescue pose must always come from the original motion pack."""

from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import art  # noqa: E402  pylint: disable=wrong-import-position
import derive_rescue as rescue  # noqa: E402  pylint: disable=wrong-import-position


class DeriveRescueTests(unittest.TestCase):
    def test_modified_script_is_never_started(self):
        with tempfile.TemporaryDirectory() as temp:
            source = Path(temp) / rescue.SOURCE / "Motion/Source/rig.js"
            source.parent.mkdir(parents=True)
            source.write_bytes(b"changed")
            with patch.object(rescue.subprocess, "check_output") as render:
                with self.assertRaisesRegex(ValueError, "original 1.84.0"):
                    rescue.derive(Path(temp))
                render.assert_not_called()

    def test_fresh_deploy_requests_master_instead_of_the_studio(self):
        rows = [row for row in art.table(art.TABLE.read_text()) if row[0] == "mission/crew/carry"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0][1], "derived/rescue/carry.png")
        self.assertFalse(art.studio_kit.held(rows))
        self.assertEqual(art.derive.modules()["rescue"].PACKS, ("master",))
