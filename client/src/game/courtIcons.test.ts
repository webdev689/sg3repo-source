import assert from 'node:assert/strict';
import { test } from 'node:test';
import { C, painter, type Painter } from '../mission/arms/painter.ts';
import { counters } from '../platform/market.ts';
import { cityItem, citySymbol } from './courtIcons.ts';

type Run = [number, number, number, number, string];

function draw(paint: (pen: Painter) => void) {
  const runs: Run[] = [];
  paint(painter({ rect: (...run) => runs.push(run), icon() {} }, { glyphs: {} }));
  return runs;
}

test('the Black Market and the Convenience Market show the item off the field HUD, and no other place does', () => {
  const items = [-1, 0, 1, 2, 3, 4, 5, ...counters.map((_id, i) => 6 + i)].map(cityItem).filter(Boolean);
  assert.equal(cityItem(6 + counters.indexOf('black')), 'frag');
  assert.equal(cityItem(6 + counters.indexOf('convenience')), 'medkit');
  assert.equal(items.length, 2);
});

test('the chart, landmarks and shop symbols have distinct, shaded silhouettes inside a single 24-pixel cell', () => {
  const silhouettes = new Set<string>();
  for (const target of [-1, 4, 5, 6 + counters.indexOf('armory'), 6 + counters.indexOf('tailor')]) {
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
  assert.equal(silhouettes.size, 5);
});
