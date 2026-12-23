import assert from 'node:assert/strict';
import { test } from 'node:test';
import { C, painter, type Painter } from '../mission/arms/painter.ts';
import { gearSlots } from '../mission/scene/gear.ts';
import { gearPosition } from '../mission/arms/hud.ts';
import { edges, REF_SCREEN } from '../mission/scene/screen.ts';
import { counters } from '../../../shared/crew/market.ts';
import { citySymbol } from './courtIcons.ts';

type Run = [number, number, number, number, string];

function draw(paint: (pen: Painter) => void) {
  const runs: Run[] = [];
  paint(painter({ rect: (...run) => runs.push(run), icon() {} }, { glyphs: {} }));
  return runs;
}

test('Black Market and Convenience signs replay the actual combat equipment drawings pixel for pixel', () => {
  const edge = edges(REF_SCREEN);
  const kit = { utility: true, inspect: true, stock: 1, stowed: false, frags: 1, drawing: false, fuse: null };
  const field = draw((pen) => gearSlots(pen, kit, edge, 'touch'));
  for (const throwable of [false, true]) {
    const origin = gearPosition(edge, throwable);
    const target = 6 + counters.indexOf(throwable ? 'black' : 'convenience');
    const expected = draw((pen) => citySymbol(pen, target)).map(([x, y, w, h, ink]) => [
      origin.x + (throwable ? 12 : 11) + x,
      origin.y + 6 + y,
      w,
      h,
      ink,
    ]);
    const start = field.findIndex((run) => run.every((value, i) => value === expected[0]?.[i]));
    assert.ok(start >= 0);
    assert.deepEqual(field.slice(start, start + expected.length), expected);
  }
});

test('the chart, landmarks and shop symbols have distinct, shaded silhouettes inside a single 24-pixel cell', () => {
  const silhouettes = new Set<string>();
  for (const target of [-1, 4, 5, ...counters.map((_id, i) => 6 + i)]) {
    const cells = Array<string>(24 * 24).fill('');
    for (const [x, y, w, h, ink] of draw((pen) => citySymbol(pen, target))) {
      assert.ok([x, y, w, h].every(Number.isInteger));
      assert.ok(x >= 0 && y >= 0 && x + w <= 24 && y + h <= 24);
      for (let row = y; row < y + h; row++) cells.fill(ink, row * 24 + x, row * 24 + x + w);
    }
    assert.ok(cells.includes(C.ink));
    assert.ok(new Set(cells.filter(Boolean)).size >= 6);
    assert.ok(cells.filter(Boolean).length > 85);
    silhouettes.add(cells.map((pixel) => (pixel ? '1' : '0')).join(''));
  }
  assert.equal(silhouettes.size, 7);
});
