"""Offline checks for bringing the Freesound picks into the art: from a download made here, with no network and no
ffmpeg (a cut is written as the --cut step leaves it)."""

import hashlib
import json
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import freesound
else:
    import freesound

CC0 = {"name": "CC0", "url": "https://creativecommons.org/publicdomain/zero/1.0/"}
BY = {"name": "CC-BY", "url": "https://creativecommons.org/licenses/by/4.0/"}
MP3 = b"ID3 a recording"
CUT = b"ID3 a recording, cut"
TABLE = """export const ART = {
  'opening/score': ['opening/score.ogg', '%s', 3],
} as const satisfies Readonly<Record<string, readonly [string, string, number]>>;
""" % ("0" * 64)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def pick(cue, number, file, licence=CC0):
    return {"id": cue, "freesound": number, "name": f"n{number}", "author": "a", "licence": licence,
            "page": f"https://freesound.org/people/a/sounds/{number}/", "file": file}


class Run:
    """A list, a record, a table and a download, in a folder of their own."""

    def __init__(self, here, cues, picks, record=None, table=TABLE, licences=("CC0",)):
        self.here = Path(here)
        self.cues, self.record, self.table = self.here / "cues.json", self.here / "picks.json", self.here / "art.ts"
        self.download = self.here / "download"
        (self.download / "picks").mkdir(parents=True)
        self.cues.write_text(json.dumps({"licences": list(licences), "cues": cues}))
        self.record.write_text(json.dumps(record or {}))
        self.table.write_text(table)
        for each in picks:
            (self.download / each["file"]).write_bytes(MP3)
        (self.download / "picks.json").write_text(json.dumps(picks))

    def stage(self):
        return freesound.stage(self.download, self.cues, self.record, self.table)

    def staged(self):
        return sorted(path.name for path in (self.download / "stage").glob("*")) if (
            self.download / "stage").exists() else []


class FreesoundTests(unittest.TestCase):
    def test_a_pick_is_staged_by_its_hash_and_written_with_its_record(self):
        with tempfile.TemporaryDirectory() as here:
            run = Run(here, [{"id": "boot", "picked": 7}], [pick("boot", 7, "picks/boot.mp3")])
            self.assertEqual(run.stage(), 1)
            self.assertEqual(run.staged(), [f"{sha(MP3)}.mp3"])
            self.assertIn(f"  'freesound/boot': ['freesound/boot.mp3', '{sha(MP3)}', {len(MP3)}],",
                          run.table.read_text())
            self.assertTrue(run.table.read_text().startswith("export const ART = {\n  'opening/score'"))
            self.assertEqual(json.loads(run.record.read_text())["freesound/boot"]["licenceUrl"], CC0["url"])

    def test_several_picks_for_one_sound_are_refused_as_the_game_plays_one(self):
        with tempfile.TemporaryDirectory() as here:
            run = Run(here, [{"id": "step", "picked": [3, 4]}],
                      [pick("step", 3, "picks/step.3.mp3"), pick("step", 4, "picks/step.4.mp3")])
            with self.assertRaisesRegex(SystemExit, "plays one Freesound number a sound"):
                run.stage()

    def test_a_cut_pick_is_staged_from_its_cut(self):
        with tempfile.TemporaryDirectory() as here:
            run = Run(here, [{"id": "wind", "picked": 9, "cut": [1, 6], "mono": True}],
                      [pick("wind", 9, "picks/wind.mp3")])
            with self.assertRaises(SystemExit):
                run.stage()
            freesound.cut_path(run.download, "freesound/wind", {}).write_bytes(CUT)
            run.stage()
            self.assertEqual(run.staged(), [f"{sha(CUT)}.mp3"])
            self.assertEqual(json.loads(run.record.read_text())["freesound/wind"]["cut"], [1, 6])

    def test_a_loop_is_staged_as_a_wav_with_its_gain_and_crossfade_recorded(self):
        with tempfile.TemporaryDirectory() as here:
            cue = {"id": "hum", "picked": 5, "cut": [0.5, 12], "mono": True, "gain": 3.5, "loop": 1.5}
            run = Run(here, [cue], [pick("hum", 5, "picks/hum.mp3")])
            freesound.cut_path(run.download, "freesound/hum", cue).write_bytes(CUT)
            run.stage()
            self.assertEqual(run.staged(), [f"{sha(CUT)}.wav"])
            self.assertIn(f"  'freesound/hum': ['freesound/hum.wav', '{sha(CUT)}', {len(CUT)}],", run.table.read_text())
            record = json.loads(run.record.read_text())["freesound/hum"]
            self.assertEqual((record["gain"], record["loop"]), (3.5, 1.5))

    def test_a_cut_trims_its_stretches_and_a_loop_crossfades_its_end_into_its_start(self):
        graph = freesound.stretches({"cut": [0.2, 1], "gain": -2})
        self.assertTrue(graph.startswith("[0]atrim=start=0.2:duration=1,"))
        self.assertIn("afade=t=out:st=0.95:d=0.05", graph)
        self.assertIn("volume=-2dB", graph)
        # A longer fade ends where the cut does, and the pick's record keeps it.
        faded = {"cut": [0, 0.6], "fade": 0.45}
        self.assertIn("afade=t=out:st=0.15:d=0.45", freesound.stretches(faded))
        self.assertEqual(freesound.how(faded)["fade"], 0.45)
        rumbling = {"cut": [0, 1], "highpass": 60}
        self.assertIn("highpass=f=60,volume=0dB", freesound.stretches(rumbling))
        self.assertEqual(freesound.how(rumbling)["highpass"], 60)
        # Slowed to a quarter, a second lasts four, and its fade ends there.
        slowed = {"cut": [0, 1], "pace": 0.25, "fade": 0.5}
        self.assertIn("asetrate=12000,aresample=48000,afade=t=in:d=0.005,afade=t=out:st=3.5:d=0.5",
                      freesound.stretches(slowed))
        self.assertEqual(freesound.how(slowed)["pace"], 0.25)
        graph = freesound.stretches({"cut": [0.5, 12], "loop": 1.5})
        # The stretch after the end comes first: it fades out over the start, which fades in.
        self.assertIn("[0]atrim=start=12.5:duration=1.5,", graph)
        self.assertIn("[1]atrim=start=0.5:duration=12,", graph)
        self.assertIn("[end][run]acrossfade=d=1.5", graph)
        self.assertTrue(all("alimiter" in each for each in (graph, freesound.stretches({"cut": [0, 1]}))))
        # Nothing is read by seeking, which starts an MP3 on silence.
        self.assertNotIn("-ss", graph)

    def test_a_pick_already_in_the_art_the_same_way_is_kept_and_not_staged_again(self):
        with tempfile.TemporaryDirectory() as here:
            cues = [{"id": "boot", "picked": 7}]
            first = Run(Path(here) / "first", cues, [pick("boot", 7, "picks/boot.mp3")])
            first.stage()
            again = Run(Path(here) / "again", cues, [pick("boot", 7, "picks/boot.mp3")],
                        json.loads(first.record.read_text()), first.table.read_text())
            self.assertEqual(again.stage(), 0)
            self.assertEqual(again.table.read_text(), first.table.read_text())

    def test_a_download_of_some_cues_keeps_the_others_as_published(self):
        with tempfile.TemporaryDirectory() as here:
            cues = [{"id": "boot", "picked": 7}, {"id": "click", "picked": 8}]
            first = Run(Path(here) / "first", cues,
                        [pick("boot", 7, "picks/boot.mp3"), pick("click", 8, "picks/click.mp3")])
            first.stage()
            some = Run(Path(here) / "some", cues, [pick("click", 8, "picks/click.mp3")],
                       json.loads(first.record.read_text()), first.table.read_text())
            some.stage()
            self.assertIn("'freesound/boot'", some.table.read_text())
            # A pick changed in the list but not read is neither in the download nor published.
            changed = [{"id": "boot", "picked": 70}, {"id": "click", "picked": 8}]
            stale = Run(Path(here) / "stale", changed, [pick("click", 8, "picks/click.mp3")],
                        json.loads(first.record.read_text()), first.table.read_text())
            with self.assertRaises(SystemExit):
                stale.stage()

    def test_a_mix_is_one_sound_that_credits_each_recording_in_it(self):
        with tempfile.TemporaryDirectory() as here:
            parts = [{"picked": 3, "from": 0.5, "for": 2, "fx": "volume=1"},
                     {"picked": 4, "again": 2, "fx": "volume=2,aresample=32000,adelay=90"},
                     {"picked": 3, "fx": "volume=3"}]
            cue = {"id": "beam", "mix": parts, "fx": "amix=3"}
            reads, graph = freesound.layers(cue)
            self.assertEqual(reads, [(["-ss", "0.5", "-t", "2"], 3), (["-stream_loop", "2"], 4), ([], 3)])
            self.assertEqual(graph, "[0]volume=1,aresample=32000[p0];[1]volume=2,aresample=32000,adelay=90[p1];"
                             "[2]volume=3,aresample=32000[p2];[p0][p1][p2]amix=3[out]")
            self.assertEqual(freesound.layers({"mix": [{"picked": 3, "fx": "volume=1"}]})[1], "[0]volume=1[out]")
            run = Run(Path(here) / "first", [cue], [pick("beam", 3, "picks/beam.3.mp3"),
                                                    pick("beam", 4, "picks/beam.4.mp3")])
            with self.assertRaisesRegex(SystemExit, "not cut yet"):
                run.stage()
            freesound.cut_path(run.download, "freesound/beam", cue).write_bytes(CUT)
            self.assertEqual(run.stage(), 1)
            self.assertEqual(run.staged(), [f"{sha(CUT)}.mp3"])
            record = json.loads(run.record.read_text())
            self.assertEqual([each["freesound"] for each in record["freesound/beam"]["of"]], [3, 4])
            # Not read this time, it stays as published; with another recording in it, it is neither.
            later = Run(Path(here) / "later", [cue], [], record, run.table.read_text())
            later.stage()
            self.assertIn("'freesound/beam'", later.table.read_text())
            other = Run(Path(here) / "other", [{**cue, "mix": [*parts, {"picked": 5, "fx": "volume=1"}]}], [], record,
                        run.table.read_text())
            with self.assertRaisesRegex(SystemExit, "neither in the download nor published"):
                other.stage()

    def test_an_unpicked_cue_leaves_the_art(self):
        with tempfile.TemporaryDirectory() as here:
            first = Run(Path(here) / "first", [{"id": "boot", "picked": 7}], [pick("boot", 7, "picks/boot.mp3")])
            first.stage()
            later = Run(Path(here) / "later", [{"id": "boot", "keep": True}], [],
                        json.loads(first.record.read_text()), first.table.read_text())
            later.stage()
            self.assertNotIn("freesound/", later.table.read_text())
            self.assertEqual(json.loads(later.record.read_text()), {})

    def test_nothing_is_staged_from_a_download_the_list_does_not_allow(self):
        refused = [
            ([{"id": "boot", "picked": 7}], [pick("boot", 7, "picks/boot.mp3", BY)]),
            ([{"id": "boot", "picked": 7}], [pick("boot", 8, "picks/boot.mp3")]),
            ([{"id": "boot", "picked": 7}], [pick("boot", 7, "picks/other.mp3")]),
            ([{"id": "boot", "picked": 7}], [{**pick("boot", 7, "picks/boot.mp3"), "author": None}]),
        ]
        for cues, picks in refused:
            with self.subTest(picks=picks), tempfile.TemporaryDirectory() as here:
                (Path(here) / "download/picks").mkdir(parents=True)
                (Path(here) / "download/picks/other.mp3").write_bytes(MP3)
                run = Run(Path(here) / "run", cues, [])
                (run.download / "picks.json").write_text(json.dumps(picks))
                for each in picks:
                    (run.download / each["file"]).write_bytes(MP3)
                with self.assertRaises(SystemExit):
                    run.stage()
                self.assertEqual(run.staged(), [])

    def test_attribution_is_allowed_where_the_list_allows_it(self):
        with tempfile.TemporaryDirectory() as here:
            run = Run(here, [{"id": "boot", "picked": 7}], [pick("boot", 7, "picks/boot.mp3", BY)],
                      licences=("CC0", "CC-BY"))
            self.assertEqual(run.stage(), 1)

    def test_the_real_list_reads(self):
        licences, cues = freesound.listed()
        self.assertEqual(licences, {"CC0"})
        for cue in cues.values():
            self.assertTrue(cue["use"], cue["id"])
            if cue.get("mix"):
                # Several parts are laid down by the mix's own chain; one needs none.
                self.assertEqual(len(cue["mix"]) > 1, bool(cue.get("fx")), cue["id"])
                continue
            self.assertTrue(cue["query"], cue["id"])
            least, most = cue["seconds"]
            self.assertLess(least, most, cue["id"])


if __name__ == "__main__":
    unittest.main()
