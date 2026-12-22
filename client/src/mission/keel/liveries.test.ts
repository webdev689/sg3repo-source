import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  liveries,
  liveryCode,
  liveryOf,
  patternOf,
  patterns,
  splitLivery,
  validLivery,
} from '../../platform/liveries.ts';
import { makeMaterials } from './pixels.ts';
import { createYard } from './yard.ts';

test('all 48 registry choices round trip without reassigning a legacy ship', () => {
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => [liveryOf(i).palette, patternOf(i).id]),
    [
      ['crimson', 'yard'],
      ['jovian', 'yard'],
      ['saturnian', 'yard'],
      ['dorset', 'yard'],
    ],
  );
  const codes = new Set<number>();
  for (const [color, finish] of liveries.entries()) {
    for (const [pattern, cut] of patterns.entries()) {
      const code = liveryCode(color, pattern);
      assert.ok(validLivery(code));
      assert.deepEqual(splitLivery(code), { color, pattern });
      assert.equal(liveryOf(code), finish);
      assert.equal(patternOf(code), cut);
      codes.add(code);
    }
  }
  assert.equal(codes.size, 48);
  for (const invalid of [-1, 0.5, 48, NaN, Infinity]) {
    assert.equal(validLivery(invalid), false);
    assert.equal(liveryOf(invalid).palette, 'steel');
    assert.equal(patternOf(invalid).id, 'yard');
  }
});

test('every choice has matching hull, interior and Keel Yard materials, including a new unregistered account', () => {
  for (const { palette, paint, stripe } of [...liveries, liveryOf()]) {
    const hull = makeMaterials(44, palette, 'WARDEN', true, 43, {}, {});
    const deck = makeMaterials(44, palette, 'WARDEN', false, 43, {}, {});
    assert.equal(hull.colors['paint'], paint);
    assert.equal(hull.colors['stripe'], stripe);
    for (const role of ['hull', 'paint', 'paintDark', 'stripe', 'trim']) {
      assert.match(deck.colors[role]!, /^#[a-f0-9]{6}$/);
    }
    assert.doesNotThrow(() => createYard({ faction: palette }));
  }
  assert.throws(() => createYard({ faction: 'unknown' }), RangeError);
});
