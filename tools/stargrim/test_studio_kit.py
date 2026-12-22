"""Import only the approved runtime files. The standalone players' code must stay in their archives."""

import hashlib
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

if __package__:
    from . import art, derive_film, studio_kit
else:
    import art
    import derive_film
    import studio_kit


def sha(data):
    return hashlib.sha256(data).hexdigest()


class PublishedKitTests(unittest.TestCase):
    def test_the_published_kit_matches_the_runtime_pin(self):
        intake = studio_kit.intake
        pack = intake.read_rows("packs.tsv", "key")["audio-v15"]
        volume = intake.read_rows("delivery.tsv", "volume")[pack["volume"]]
        for field, expected in studio_kit.KIT.items():
            self.assertEqual(pack[field], expected)
            self.assertEqual(volume[field], expected)

    def test_the_original_dialogue_takes_when_the_studio_is_available(self):
        # CI stays offline. With the studio installed, compare actual renders to the published SHA-256 values.
        dialogue = studio_kit.dialogue_takes
        files = art.table(art.TABLE.read_text(encoding="utf-8"))
        takes = [entry for entry in files if entry[0] in dialogue.TAKES]
        self.assertEqual({name for name, *_ in takes}, dialogue.TAKES)
        if not dialogue.render_env.installed(os.environ, dialogue.PINS):
            self.skipTest("The optional dialogue studio is absent")
        with tempfile.TemporaryDirectory() as temp:
            dialogue.stage(takes, Path(temp))
            self.assertEqual(art.check(takes, Path(temp)), [])

    def test_a_missing_studio_uses_only_a_private_environment(self):
        dialogue = studio_kit.dialogue_takes
        with tempfile.TemporaryDirectory() as temp, patch.dict(os.environ, CLOUDFLARE_API_TOKEN="example"):
            output = Path(temp) / "recordings"
            with patch.object(dialogue.render_env, "installed", return_value=False), \
                    patch.object(dialogue.render_env.subprocess, "run") as run:
                dialogue.render(output)
            create, install, render = run.call_args_list
            self.assertIn("venv", create.args[0])
            self.assertEqual(Path(create.args[0][-1]), output.parent / "venv")
            self.assertTrue(Path(install.args[0][0]).is_relative_to(output.parent / "venv"))
            self.assertIn("--only-binary=:all:", install.args[0])
            self.assertIn("numpy==2.3.5", install.args[0])
            self.assertIn("scipy==1.17.0", install.args[0])
            self.assertEqual(install.args[0][0], render.args[0][0])
            for call in run.call_args_list:
                self.assertNotIn("CLOUDFLARE_API_TOKEN", call.kwargs["env"])


class StudioTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.cache = Path(temp.name)
        self.stage = self.cache / "stage"
        self.kit = self.cache / "build.zip"
        assets = [
            ("studio/index", "studio/index.json", b"index"),
            ("studio/hull.ductLeft", "studio/hull.ductLeft.flac", b"sound"),
            ("pause/items", "derived/pause/items.png", b"pixels"),
        ]
        with ZipFile(self.kit, "w") as archive:
            for _, path, data in assets:
                archive.writestr("studio/art/" + path, data)
            archive.writestr("studio/offline/build.cjs", b"omitted")
            archive.writestr("studio/art/unused.bin", b"omitted")
        self.files = art.table("\n".join(
            f"  '{name}': ['{path}', '{sha(data)}', {len(data)}]," for name, path, data in assets
        ))
        self.info = {"file": self.kit.name, "bytes": str(self.kit.stat().st_size), "sha256": sha(self.kit.read_bytes())}
        pin = patch.dict(studio_kit.KIT, self.info)
        pin.start()
        self.addCleanup(pin.stop)

    def test_only_the_runtime_files_are_staged(self):
        studio_kit.stage(self.files, self.kit, self.stage)
        staged = [p.relative_to(self.stage).as_posix() for p in self.stage.rglob("*") if p.is_file()]
        self.assertCountEqual(staged, [entry[1] for entry in self.files])
        self.assertEqual(art.check(self.files, self.stage), [])
        (self.stage / "derived/pause/items.png").write_bytes(b"broken")
        self.assertEqual(art.check(self.files, self.stage), ["pause/items"])
        with self.assertRaisesRegex(ValueError, "already exists"):
            studio_kit.stage(self.files, self.kit, self.stage)
        self.assertEqual((self.stage / "derived/pause/items.png").read_bytes(), b"broken")

    def test_the_kit_and_dialogue_are_published_together(self):
        take = ("dialogue/scream", "dialogue/scream.wav", sha(b"good"), 4)
        files = self.files + [take]

        def render(output):
            output.mkdir()
            (output / "scream.wav").write_bytes(b"good")
            (output / "unused.wav").write_bytes(b"omit")

        with patch.object(studio_kit.dialogue_takes, "render", side_effect=render):
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                studio_kit.stage(self.files + [(*take[:2], sha(b"oops"), 4)], self.kit, self.stage)
            self.assertFalse(self.stage.exists())
            studio_kit.stage(files, self.kit, self.stage)
            self.assertEqual(art.check(files, self.stage), [])
            self.assertEqual(list((self.stage / "dialogue").iterdir()), [self.stage / "dialogue/scream.wav"])

    def test_put_renders_only_missing_dialogue_without_fetching_the_kit(self):
        take = ("dialogue/static", "dialogue/static.wav", sha(b"noise"), 5)
        files = self.files + [take]
        url = "https://art.test"
        uploaded = []

        def render(output):
            output.mkdir()
            (output / "static.wav").write_bytes(b"noise")

        def put(command, check):
            self.assertTrue(check)
            self.assertIn(f"bucket/{take[2]}.wav", command)
            uploaded.append(Path(command[command.index("--file") + 1]).read_bytes())

        def served(path):
            return not path.endswith(".wav") or bool(uploaded)

        with patch.object(studio_kit, "cached") as cached, patch.object(art, "served", side_effect=served):
            with patch.object(studio_kit.dialogue_takes, "render", side_effect=render) as generate:
                with patch.object(art.subprocess, "run", side_effect=put):
                    art.put(files, url, "bucket", self.cache, self.stage)
                    art.put(files, url, "bucket", self.cache, self.stage)
                self.assertEqual(uploaded, [b"noise"])
                generate.assert_called_once()
            cached.assert_not_called()
            self.assertFalse(self.stage.exists())

    def test_pause_sheets_are_verified_from_the_pinned_brand_kit(self):
        files = list(self.files)
        atlas = self.cache / "brand.zip"
        with ZipFile(atlas, "w") as archive:
            for name in ("glyphs", "seals"):
                data = name.encode()
                archive.writestr("Stargrim-Brand-Kit-v1.3/UI/Pause/Atlas/" + name + ".png", data)
                files.append(("pause/" + name, "derived/pause/" + name + ".png", sha(data), len(data)))
            archive.writestr("unselected.txt", b"omit")
        pack = {"volume": "1", "file": atlas.name, "bytes": atlas.stat().st_size, "sha256": sha(atlas.read_bytes())}
        tables = {"packs.tsv": {"brand": pack}, "delivery.tsv": {"1": {"file": "volume.zip"}}}
        wrong = (*files[-1][:2], sha(b"other"), 5)
        intake = studio_kit.intake
        records = patch.object(intake, "read_rows", side_effect=lambda file, key: tables[file])
        with records, patch.object(intake, "fetch") as fetch:
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                studio_kit.stage([*files[:-1], wrong], self.kit, self.stage)
            self.assertFalse(self.stage.exists())
            studio_kit.stage(files, self.kit, self.stage)
            self.assertEqual(art.check(files, self.stage), [])
            self.assertEqual(len([p for p in self.stage.rglob("*") if p.is_file()]), len(files))
            atlas.write_bytes(atlas.read_bytes() + b"modified")
            with self.assertRaisesRegex(ValueError, "Oversized"):
                studio_kit.stage(files, self.kit, self.cache / "second")
            fetch.assert_not_called()

    def test_the_approved_landscapes_can_be_staged_alone_without_a_kit(self):
        files = [row for row in art.table(art.TABLE.read_text(encoding="utf-8")) if row[0] == "pause/panoramas"]
        self.assertEqual(len(files), 1)
        with patch.object(studio_kit, "cached") as cached, patch.object(studio_kit.intake, "locate") as locate:
            art.stage_files(files, self.cache, self.stage)
            cached.assert_not_called()
            locate.assert_not_called()
        self.assertEqual(art.check(files, self.stage), [])
        self.assertEqual(art.check(files, self.stage.parent / "unused"), ["pause/panoramas"])

    def pause_files(self, root):
        sheets = root / "derived/pause"
        sheets.mkdir(parents=True)
        files = list(self.files)
        for name in ("glyphs", "seals", "panoramas"):
            path = sheets / (name + ".png")
            data = ("new " + name).encode()
            path.write_bytes(data)
            files.append(("pause/" + name, path.relative_to(root).as_posix(), sha(data), len(data)))
        return files

    def test_pause_art_is_staged_from_the_sibling_studio_or_an_explicit_art_tree(self):
        source = self.cache / "studio/art"
        files = self.pause_files(source)
        (source / "derived/pause/items.png").write_bytes(b"wrong")
        script = self.cache / "court/tools/stargrim/studio_kit.py"
        with patch.object(studio_kit, "__file__", str(script)), patch.dict(os.environ, {"SG3_ART": ""}):
            with patch.object(studio_kit.intake, "locate") as locate:
                studio_kit.stage(iter(files), self.kit, self.stage)
                locate.assert_not_called()
        self.assertEqual(art.check(files, self.stage), [])
        relocated = self.cache / "custom"
        source.rename(relocated)
        other = self.cache / "second"
        with patch.dict(os.environ, {"SG3_ART": str(relocated)}):
            studio_kit.stage(files, self.kit, other)
        self.assertEqual(art.check(files, other), [])

    def test_reject_missing_changed_or_linked_pause_files_without_partial_publication(self):
        source = self.cache / "studio/art"
        files = self.pause_files(source)
        sheet = source / "derived/pause/seals.png"
        valid = self.cache / "elsewhere.png"
        sheet.rename(valid)
        with patch.dict(os.environ, {"SG3_ART": str(source)}):
            with self.assertRaisesRegex(ValueError, "Missing .*seals.png"):
                studio_kit.stage(files, self.kit, self.stage)
            self.assertFalse(self.stage.exists())
            sheet.write_bytes(b"x" * valid.stat().st_size)
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                studio_kit.stage(files, self.kit, self.stage)
            self.assertFalse(self.stage.exists())
            sheet.unlink()
            sheet.symlink_to(valid)
            with self.assertRaisesRegex(ValueError, "Invalid Pause atlas path"):
                studio_kit.stage(files, self.kit, self.stage)
            self.assertFalse(self.stage.exists())

    def test_wrong_outer_digest_or_asset_fails_before_publication(self):
        for path in ("derived/pause/items.png", "absent.bin"):
            with self.assertRaises(ValueError):
                studio_kit.stage([*self.files[:-1], ("bad", path, sha(b"wrong!"), 6)], self.kit, self.stage)
            self.assertFalse(self.stage.exists())
        self.kit.write_bytes(self.kit.read_bytes() + b"changed")
        with self.assertRaisesRegex(ValueError, "Oversized"):
            studio_kit.stage(self.files, self.kit, self.stage)
        self.assertFalse(self.stage.exists())

    def test_only_relative_asset_paths_are_read(self):
        for path in ("/tmp/a.bin", "../a.bin", "a/./b.bin", "a//b.bin"):
            with self.assertRaises(ValueError):
                art.table(f"  'studio/test': ['{path}', '{sha(b'')}', 0],")
        with self.assertRaisesRegex(ValueError, "outside"):
            studio_kit.stage(self.files, self.kit, art.ROOT / "temporary-stage")

    def served_once_put(self, run):
        """The art serves all but the picture, and the picture too once it is put."""
        return patch.object(art, "served", side_effect=lambda url: not url.endswith(".png") or run.called)

    def test_cached_kit_stages_when_only_one_derivative_is_missing(self):
        with patch.object(art.subprocess, "run") as run, self.served_once_put(run):
            art.put(self.files, "https://art.test", "bucket", self.cache, self.stage)
        run.assert_called_once()
        self.assertIn(f"bucket/{sha(b'pixels')}.png", run.call_args.args[0])
        staged = [p.relative_to(self.stage).as_posix() for p in self.stage.rglob("*") if p.is_file()]
        self.assertEqual(staged, ["derived/pause/items.png"])

    def test_the_kit_stages_all_but_the_v3_mix_and_the_opening_score(self):
        table = [*self.files, ("audio-v3/index", "derived/score/index.json", "0" * 64, 1),
                 ("opening/score", "firstlights/opening.ogg", "0" * 64, 1)]
        self.assertEqual(studio_kit.held(table), self.files)

    def test_a_shared_asset_has_one_bucket_object(self):
        studio_kit.stage(self.files, self.kit, self.stage)
        alias = ("another/name", *self.files[-1][1:])
        with patch.object(art.subprocess, "run") as run, self.served_once_put(run):
            art.put([*self.files, alias], "https://art.test", "bucket", self.cache, self.stage)
        run.assert_called_once()

    def test_only_a_registered_release_can_be_fetched(self):
        self.kit.unlink()
        intake = studio_kit.intake
        with patch.object(intake, "fetch") as fetch, patch.object(intake, "read_rows", return_value={}) as records:
            with self.assertRaisesRegex(ValueError, "Supply"):
                studio_kit.cached(self.cache)
            fetch.assert_not_called()
            records.return_value = {"v": self.info}
            studio_kit.cached(self.cache)
            fetch.assert_called_once_with(self.cache, self.info)


class RelayPackTests(unittest.TestCase):
    def test_missing_animation_files_request_only_their_original_packs(self):
        expected = {
            "field": {"master"},
            "palms": {"master"},
            "rack": {"motion"},
            "travel": {"motion", "master"},
        }
        rows = art.table(art.TABLE.read_text(encoding="utf-8"))
        for recipe, packs in expected.items():
            with self.subTest(recipe=recipe), tempfile.TemporaryDirectory() as folder:
                paths = [path for _, path, *_ in rows if path.startswith(f"derived/{recipe}/")]
                self.assertTrue(paths)
                files = [(f"alias/{index}", path, sha(b"verified"), 8) for index, path in enumerate(paths)]
                self.assertFalse(studio_kit.held(files))
                payload = {Path(path).name: b"verified" for path in paths}
                target = Path(folder) / "published"
                with patch.object(art.intake, "locate") as find, patch.object(art.intake, "stage"), \
                        patch.object(art.derive.modules()[recipe], "derive", return_value=payload):
                    art.stage_files(files, Path(folder), target)
                self.assertEqual(set(find.call_args.args[2]), packs)
                self.assertEqual(art.check(files, target), [])

    def test_lattice_banks_are_derived_from_the_campaign_and_both_approved_rigs(self):
        rows = [row for row in art.table(art.TABLE.read_text()) if row[0] in {
            "mission/hostiles/husk", "mission/hostiles/skitter"}]
        self.assertEqual({row[1] for row in rows}, {"derived/lattice/husk.bin", "derived/lattice/skitter.bin"})
        self.assertFalse(studio_kit.held(rows))
        self.assertEqual(set(art.derive.modules()["lattice"].PACKS), {"mission", "husk", "skitterling"})

    def test_the_flicker_can_be_staged_without_a_studio_archive_or_an_extra_pack(self):
        rows = [row for row in art.table(art.TABLE.read_text()) if row[0] in {
            "mission/hostiles/flicker", "mission/flicker/voice"}]
        self.assertEqual({row[1] for row in rows}, {"derived/flicker/flicker.bin", "derived/flicker_voice/cues.bin"})
        self.assertFalse(studio_kit.held(rows))
        builders = art.derive.modules()
        self.assertEqual(builders["flicker"].PACKS, ("husk",))
        self.assertFalse(builders["flicker_voice"].PACKS)

    def test_the_panther_model_and_shared_paint_use_only_the_vehicle_pack(self):
        rows = [row for row in art.table(art.TABLE.read_text()) if row[0] in {
            "mission/field/armour", "mission/field/panther"}]
        self.assertEqual(len(rows), 2)
        self.assertFalse(studio_kit.held(rows))
        # Both assets may be reused under a different name.
        files = [("other/" + key, path, sha(b"truck"), 5) for key, path, *_ in rows]

        def stage(folder, packs, _found, _replace):
            self.assertEqual(set(packs), {"vehicle"})
            sheet = folder / "vehicle/valley/assets/truck/panther.png"
            sheet.parent.mkdir(parents=True)
            sheet.write_bytes(b"truck")

        with tempfile.TemporaryDirectory() as folder, patch.object(art.intake, "locate"), \
                patch.object(art.intake, "stage", side_effect=stage), \
                patch.object(studio_kit, "cached", side_effect=AssertionError("Unexpected studio request")), \
                patch.object(art.derive.modules()["panther"], "derive", return_value={"exterior.bin": b"truck"}):
            for i, subset in enumerate([files, files[:1], files[1:]]):
                target = Path(folder) / str(i)
                art.stage_files(subset, Path(folder), target)
                self.assertEqual(art.check(subset, target), [])

    def test_the_opening_and_the_title_are_drawn_from_the_opening_kit_alone(self):
        rows = [row for row in art.table(art.TABLE.read_text()) if row[0] in {
            "opening/film", "mission/title/film", "mission/title/poster"}]
        self.assertEqual(len(rows), 3)
        self.assertFalse(studio_kit.held(rows))
        files = [(name, path, sha(b"film"), 4) for name, path, *_ in rows]

        def stage(folder, packs, _found, _replace):
            self.assertEqual(set(packs), {"opening"})
            folder.mkdir(parents=True)

        drawn = {Path(path).name: b"film" for _, path, *_ in files}
        with tempfile.TemporaryDirectory() as folder, patch.object(art.intake, "locate"), \
                patch.object(art.intake, "stage", side_effect=stage), \
                patch.object(derive_film, "derive", return_value=drawn), \
                patch.object(studio_kit, "cached", side_effect=AssertionError("Unexpected studio request")):
            art.stage_files(files, Path(folder), Path(folder) / "published")

    def test_the_wordmark_is_enlarged_with_its_alpha_and_no_edge_towards_black(self):
        # One clear pixel and one gold one, enlarged by a stand-in that leaves a picture as it is.
        strip = bytes((0, 0, 0, 0, 200, 150, 50, 255))
        grown = derive_film.larger(strip, lambda *_, input: input)
        self.assertEqual(bytes(grown), bytes((8, 8, 17, 0, 200, 150, 50, 255)))

    def test_a_fresh_relay_deploy_uses_just_the_requested_sources(self):
        rows = [row for row in art.table(art.TABLE.read_text()) if row[0].startswith(
            ("mission/field/sentry/", "mission/aftermath/"))]
        self.assertEqual(len(rows), 8)
        self.assertFalse(studio_kit.held(rows))
        files = [(key, path, sha(b"verified"), 8) for key, path, *_ in rows]

        def bake(folder, recipes):
            self.assertEqual(recipes, {"soldier", "aftermath", "foley"})
            for _, path, *_ in files:
                dest = folder / path
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(b"verified")

        with tempfile.TemporaryDirectory() as folder, patch.object(art.intake, "locate") as find, \
                patch.object(art.intake, "stage"), patch.object(art.derive, "derive", side_effect=bake):
            target = Path(folder) / "published"
            art.stage_files(files, Path(folder), target)
            self.assertEqual(set(find.call_args.args[2]), {"master", "aftermath"})
            self.assertTrue(find.call_args.args[4])
            self.assertEqual(art.check(files, target), [])
            blocked = Path(folder) / "corrupt"
            with self.assertRaisesRegex(ValueError, "verification"):
                art.stage_files(rows, Path(folder), blocked)
            self.assertFalse(blocked.exists())


if __name__ == "__main__":
    unittest.main()
