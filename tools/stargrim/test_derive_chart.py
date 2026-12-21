"""Guard the Iron Vow chart's authored data, reference bake and cold deploy path."""

import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

if __package__:
    from . import art
else:
    import art


class ChartDeliveryTests(unittest.TestCase):
    def setUp(self):
        self.chart = art.derive.modules()["chart"]
        self.rows = [r for r in art.table(art.TABLE.read_text()) if r[1].startswith("derived/chart/")]

    def test_original_sheets_one_world_atlas_and_projected_navigation_catalog(self):
        self.assertEqual(self.chart.PACKS, ("conquest",))
        self.assertFalse(art.studio_kit.held(self.rows))
        # WebGPU 2.1 SHA256SUMS. Only the scenario changes, to remove the simulated campaign.
        self.assertEqual({key: (Path(path).name, digest) for key, path, digest, _ in self.rows}, {
            "mission/keel/chart-atlas": ("hud.png", "f9a4c8ce28ff42f403c9cd5fa3e13056c52c3f586b22d66fa0982198573e719f"),
            "mission/keel/chart-hud": ("hud.json", "60bed1c89f124e54f630c91c09a480bc06bc90aaf8c0b0f8f355ebf71cc31925"),
            "mission/keel/chart-territories":
                ("territories.json", "e8e86b8023121b10013f30f0138d4221f3e5288e6994c8ab9d5212c2473bddfe"),
            "mission/keel/chart-scenario":
                ("scenario.json", "42bdf3d0302092bd3d782fb53a478f1d4c8ef9f69aa4340ca9055ca34be7596c"),
        })
        worlds = "ec1c3c17975b997f4f34b5c893b8585cad06958a97293366430a958029827c6d"
        self.assertEqual([key for key, _, sha, _ in art.table(art.TABLE.read_text()) if sha == worlds],
                         ["mission/keel/worlds"])

    def test_the_archive_cannot_supply_game_control_activity_or_owners(self):
        port = {"id": "tern/bay", "name": "Bay", "lon": 1.2, "lat": -0.2}
        world = {"id": "tern", "name": "Tern", "system": "keel", "seed": 7, "kind": "frost", "ring": False,
                 "brief": "Ice", "regions": [port]}
        home = dict(world, id="raum", name="Raum", regions=[])
        faction = {"id": "a", "name": "A", "short": "A", "color": "#123456"}
        sector = {"id": "s", "name": "S", "brief": "S"}
        system = {"id": "keel", "name": "Keel", "sector": "s", "palette": 1, "brief": "K"}
        scenario = {
            "schema": "stargrim-conquest-preview-1", "authority": "local-fixture",
            "factions": [dict(faction, selected=True)], "sectors": [dict(sector, leader="a")],
            "systems": [dict(system, victory=True)],
            "worlds": [home, dict(world, controlled=True,
                       regions=[dict(port, holder="a", lattice=True, activities=["drop"], extra=True)])],
        }
        self.assertEqual(json.loads(self.chart.geography(scenario)),
                         {"factions": [faction], "sectors": [sector], "systems": [system], "worlds": [home, world]})

    def test_changed_scenario_is_rejected_before_render(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(self.chart.render_env, "run") as render:
            stage = Path(folder)
            source = stage / self.chart.SOURCE / "handoff"
            source.mkdir(parents=True)
            (source / "scenario.json").write_bytes(b"{}")
            with self.assertRaisesRegex(ValueError, "scenario.json"):
                self.chart.derive(stage)
            render.assert_not_called()

    def test_missing_atlas_builds_from_the_original_volume_without_the_studio(self):
        def stage(folder, selected, found, force):
            self.assertEqual(list(selected), ["conquest"])
            self.assertEqual(selected["conquest"]["volume"], "4")
            source = folder / self.chart.SOURCE / "handoff"
            source.mkdir(parents=True)
            (source / "scenario.json").write_bytes(scenario)
            (source / "territories.json").write_bytes(territories)

        def draw(root, pins, command):
            self.assertEqual(command[0], self.chart.BAKE)
            self.assertEqual(command[1].name, "Stargrim-Conquest-v3")
            self.assertEqual(command[2], root)
            (root / "hud.png").write_bytes(sheet)
            (root / "hud.json").write_bytes(b"{}")

        scenario = b'{"factions":[],"sectors":[],"systems":[],"worlds":[]}'
        territories = b'{"sectors":[]}'
        sheet = b"chart"
        with tempfile.TemporaryDirectory() as folder, patch.object(art.intake, "locate"), \
                patch.object(art.intake, "stage", side_effect=stage), \
                patch.object(self.chart, "SCENARIO", hashlib.sha256(scenario).hexdigest()), \
                patch.object(self.chart, "TERRITORIES", hashlib.sha256(territories).hexdigest()), \
                patch.object(self.chart.render_env, "run", side_effect=draw):
            cache = Path(folder)
            target = cache / "verified"
            atlas = ("mission/keel/chart-atlas", "derived/chart/hud.png", hashlib.sha256(sheet).hexdigest(), len(sheet))
            art.stage_files([atlas], cache, target)
            self.assertEqual(art.check([atlas], target), [])
            self.assertEqual([p.relative_to(target).as_posix() for p in target.rglob("*") if p.is_file()], [atlas[1]])


if __name__ == "__main__":
    unittest.main()
