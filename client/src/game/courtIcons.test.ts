import assert from 'node:assert/strict';
import { test } from 'node:test';
import { C, painter, type Painter } from '../mission/arms/painter.ts';
import { atelierTarget, messTarget } from './courtDirectory.ts';
import { marks, finish } from '../platform/marketSigns.ts';
import { citySymbol } from './courtIcons.ts';

type Run = [number, number, number, number, string];

function draw(paint: (pen: Painter) => void) {
  const runs: Run[] = [];
  paint(painter({ rect: (...run) => runs.push(run), icon() {} }, { glyphs: {} }));
  return runs;
}

test('the Atelier shows the same Shard crest on its counter and in the guide', () => {
  const symbol = draw((pen) => citySymbol(pen, atelierTarget));
  const stamp = symbol.filter(
    ([, , w, h, color]) => w === 2 && h === 2 && (color === finish.atelier[3] || color === C.teal),
  );
  const bits = Array<number>(11).fill(0);
  for (const [x, y] of stamp) bits[(y - 1) / 2]! |= 1 << ((x - 1) / 2);
  assert.deepEqual(bits, marks.atelier);
});

test('the chart, landmarks and shop symbols have distinct, shaded silhouettes inside a single 24-pixel cell', () => {
  const silhouettes = new Set<string>();
  for (const target of [-1, 4, 5, atelierTarget, messTarget]) {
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
