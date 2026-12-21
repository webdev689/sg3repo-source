"""Check the bridge's world atlas against the chart and the original WebGPU 2.1 output."""

import csv
import json
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import art, bake_conquest_worlds as atlas
else:
    import art
    import bake_conquest_worlds as atlas


class WorldAtlasTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        (self.root / "handoff").mkdir()
        with Path(__file__).with_name("conquest-board.tsv").open(encoding="utf-8", newline="") as board:
            rows = csv.DictReader(board, delimiter="\t")
            self.hosts = [{"id": row["id"], "regions": []} for row in rows if row["record"] in ("hub", "world")]

    def worlds(self):
        (self.root / "handoff/scenario.json").write_text(json.dumps({"worlds": self.hosts}), encoding="utf-8")
        return atlas.chart_worlds(self.root)

    def test_all_thirty_six_hosts_use_the_original_slots(self):
        hosts = self.worlds()
        self.assertEqual(len(hosts), 36)
        self.assertEqual([hosts[index]["id"] for index in (0, 5, 35)], ["raum", "nacre", "farwatch"])
        self.hosts[3], self.hosts[4] = self.hosts[4], self.hosts[3]
        with self.assertRaisesRegex(ValueError, "chart order"):
            self.worlds()

    def test_region_count_fits_the_shader_indices(self):
        self.hosts[1]["regions"] = [{}] * 8
        self.assertEqual(self.worlds(), self.hosts)
        self.hosts[1]["regions"].append({})
        with self.assertRaisesRegex(ValueError, "eight regions"):
            self.worlds()

    def test_refuse_changes_to_the_source_before_running_node(self):
        (self.root / "src").mkdir()
        (self.root / "src/Worlds.js").write_text("throw Error()", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "unchanged Conquest"):
            atlas.bake(self.root, self.root / "worlds.png")

    def test_stage_requires_the_original_webgpu_atlas(self):
        entries = art.table(art.TABLE.read_text(encoding="utf-8"))
        self.assertIn(("mission/keel/worlds", "derived/bridge/worlds.png",
                       "ec1c3c17975b997f4f34b5c893b8585cad06958a97293366430a958029827c6d", 8434096), entries)


if __name__ == "__main__":
    unittest.main()
