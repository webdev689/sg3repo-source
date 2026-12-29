"""The items' sheet is whole: a cell for each item and grade, each with its item in it and clear of its edges, and the
page's own table finds them in the same order."""

from pathlib import Path
import re
import unittest

if __package__:
    from . import derive_items as items
else:
    import derive_items as items

LOOT = Path(__file__).resolve().parents[2] / "client/src/platform/loot.ts"


class ItemTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pixels = items.sheet()

    def cell(self, at):
        """The pixels of one cell, row by row."""
        wide = len(items.CELLS) * items.SIDE * 4
        start, size = at * items.SIDE * 4, items.SIDE * 4
        return [self.pixels[row * wide + start:row * wide + start + size] for row in range(items.SIDE)]

    def test_each_cell_holds_its_item_whole(self):
        self.assertEqual(len(self.pixels), len(items.CELLS) * items.SIDE * items.SIDE * 4)
        for at, name in enumerate(items.CELLS):
            with self.subTest(name):
                rows = self.cell(at)
                shown = [[pixel[3::4][0] > 0 for pixel in (row[i:i + 4] for i in range(0, len(row), 4))] for row in rows]
                self.assertGreater(sum(map(sum, shown)), 500)
                self.assertFalse(any(shown[0]) or any(shown[-1]) or any(row[0] or row[-1] for row in shown))

    def test_the_grades_of_an_item_differ(self):
        self.assertEqual(len({b"".join(self.cell(at)) for at in range(len(items.CELLS))}), len(items.CELLS))

    def test_the_page_finds_each_item_where_the_sheet_has_it(self):
        text = LOOT.read_text(encoding="utf-8")
        table = text[text.index("const cells"):text.index("const sheetWidth")]
        first = {name: int(at) for name, at in re.findall(r"(\w+): (\d+)", table)}
        self.assertEqual(first, {name: at for at, (name, grade) in enumerate(items.CELLS) if grade == 0})
        self.assertIn(f"const sheetWidth = {items.SPLIT} * itemSide", text)
        self.assertIn(f"const findsWidth = {len(items.FINDS)} * itemSide", text)
        self.assertIn(f"const itemSide = {items.SIDE};", text)


if __name__ == "__main__":
    unittest.main()
