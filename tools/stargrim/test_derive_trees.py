"""Check the exact tree sources used on a clean deploy, including the root pivot and gutters."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

if __package__:
    from . import art
else:
    import art


class TreeTests(unittest.TestCase):
    def test_roots_gutters_and_silhouettes(self):
        source = art.derive.modules()["trees"]
        pages = source.sheets(source.SHEETS)
        self.assertEqual(set(pages), {"trees", "copper"})
        shapes = set()
        for key, cols, rows, width, height, inset in (
                ("trees", 4, 3, 192, 192, (17, 5)), ("copper", 2, 2, 212, 192, (0, 0))):
            w, h, palette, indices = pages[key]
            self.assertEqual((w, h, len(indices)), (cols * width, rows * height, w * h))
            self.assertEqual({c[3] for c in palette}, {0, 255})
            for y in range(0, h, height):
                for x in range(0, w, width):
                    cell = b"".join(indices[r*w + x:r*w + x + width] for r in range(y, y + height))
                    mask = bytes(palette[i][3] for i in cell)
                    self.assertNotIn(mask, shapes)
                    shapes.add(mask)
                    points = [(i % width, i // width) for i, alpha in enumerate(mask) if alpha]
                    self.assertGreater(len(points), 2500)
                    self.assertTrue(all(inset[0] <= u < width - inset[0] and inset[1] <= v < height - inset[1]
                                        for u, v in points))
                    floor = height - inset[1]
                    self.assertTrue(any(abs(u-width//2) < 3 and v >= floor-5 for u, v in points))
        self.assertEqual(len(shapes), 16)

    def test_no_studio_archive_needed(self):
        keys = {"raum/copper", "mission/field/trees"}
        entries = [row for row in art.table(art.TABLE.read_text()) if row[0] in keys]
        self.assertEqual({row[0] for row in entries}, keys)
        with TemporaryDirectory() as folder:
            stage = Path(folder) / "stage"
            art.stage_files(entries, Path(folder), stage, kit=Path(folder) / "absent.zip")
            self.assertEqual(art.check(entries, stage), [])
