"""The Repair Drill's sheets hold a whole cell for each of its pictures, where `repairTool.ts` looks for them."""

from pathlib import Path
import re
import unittest

try:
    from . import derive_drill as drill
except ImportError:
    import derive_drill as drill

ARMS = Path(__file__).resolve().parents[2] / "client/src/mission/arms/repairTool.ts"


class DrillTests(unittest.TestCase):
    def setUp(self):
        text = ARMS.read_text(encoding="utf-8")
        self.w, self.h = map(int, re.search(r"const cell = \{.*w: (\d+), h: (\d+) \}", text).groups())
        self.pushes, self.steps = (int(re.search(rf"const {name} = (\d+)", text)[1]) for name in ("pushes", "steps"))

    def cells(self, name):
        """Which pixels of each cell are drawn, by its column and row."""
        wide, high, colours, pixels = drill.sheets()[name]
        self.assertEqual(len(pixels), wide * high)
        self.assertEqual((wide % self.w, high % self.h), (0, 0))
        return {(x, y): b"".join(pixels[(y * self.h + row) * wide + x * self.w:][:self.w] for row in range(self.h))
                for x in range(wide // self.w) for y in range(high // self.h)}

    def test_every_step_grade_and_push_has_its_own_cell(self):
        cells = self.cells("tool")
        self.assertEqual(max(cells), (self.steps - 1, 3 * self.pushes - 1))
        self.assertEqual(len(set(cells.values())), len(cells))

    def test_the_hand_has_a_cell_for_each_push_and_tone(self):
        cells = self.cells("grip")
        self.assertEqual(max(cells), (self.pushes - 1, 6))
        self.assertEqual(len({cells[self.pushes - 1, tone] for tone in range(7)}), 7)

    def test_both_run_off_the_foot_of_their_cells(self):
        colours = {name: sheet[2] for name, sheet in drill.sheets().items()}
        tool, grip = self.cells("tool"), self.cells("grip")
        for (x, y), cell in grip.items():
            for step in range(self.steps):
                foot = zip(cell[-self.w:], tool[step, 3 * x][-self.w:], strict=True)
                self.assertTrue(any(colours["grip"][a][3] or colours["tool"][b][3] for a, b in foot), (x, y))


if __name__ == "__main__":
    unittest.main()
