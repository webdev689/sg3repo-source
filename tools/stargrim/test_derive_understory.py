"""The cold stage and the transparent edges of every species on the field's ground-cover sheet."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

if __package__:
    from . import art
else:
    import art


class UnderstoryTests(unittest.TestCase):
    def test_cells_are_distinct_and_rooted_with_clean_gutters(self):
        cover = art.derive.modules()["understory"]
        w, h, palette, pixels = cover.sheets(cover.SHEETS)["cover"]
        self.assertEqual((w, h, len(pixels)), (256, 512, 256 * 512))
        pictures = set()
        for y in range(0, h, 64):
            for x in range(0, w, 64):
                cell = b"".join(pixels[row * w + x:row * w + x + 64] for row in range(y, y + 64))
                pictures.add(cell)
                ink = [(i % 64, i // 64) for i, v in enumerate(cell) if palette[v][3]]
                self.assertGreater(len(ink), 100)
                self.assertTrue(all(2 <= u < 62 and 2 <= v < 62 for u, v in ink))
                self.assertGreaterEqual(max(v for _, v in ink), 59)
        self.assertEqual(len(pictures), 32)

    def test_clean_deploy_needs_no_studio_or_download_for_the_new_sheet(self):
        rows = [row for row in art.table(art.TABLE.read_text()) if row[0] == "mission/field/understory"]
        self.assertEqual(len(rows), 1)
        with TemporaryDirectory() as temp:
            stage = Path(temp) / "stage"
            art.stage_files(rows, Path(temp), stage, kit=Path(temp) / "absent.zip")
            self.assertEqual(art.check(rows, stage), [])
