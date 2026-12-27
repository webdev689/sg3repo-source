import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lotOf, standsAt } from './breakable.ts';
import { bare, townLot, unseen, whole } from './drawnForTests.ts';
import { capture } from './meshForTests.ts';
import { beside } from './townCover.ts';
import { size, type Lot, type LotKind } from './townPlan.ts';

const kinds = Object.keys(size) as LotKind[];

test('what one sees on a town lot at breast height is in the way there, and what is in the way is seen', () => {
  for (const kind of kinds)
    for (const seed of [17, 34])
      for (const broken of [false, true]) {
        // One walks through what grows: the crops of a garden, and the crystals beside a broken stack.
        if (kind === 'garden' || (kind === 'stack' && broken)) continue;
        const lot: Lot = { kind, x: 0, z: 0, spin: 0, seed, broken },
          name = `${kind} ${seed}${broken ? ' broken' : ''}`;
        const paint = townLot(lot, false, 'plain'),
          [worst] = bare(paint, 1, whole(lot), 1);
        assert.ok(!worst, `${name}: drawn at ${worst?.x}, ${worst?.z}, ${worst?.by} m from anything solid`);
        assert.deepEqual(unseen(capture(paint), beside(lot)), [], name);
      }
});

test('what stands beside the rooms of a home comes after them and goes when its walls do', () => {
  for (const kind of kinds) {
    const lot: Lot = { kind, x: 0, z: 0, spin: 0, seed: 17, broken: false },
      by = beside(lot),
      pieces = lotOf(lot)?.pieces;
    assert.ok(!by.some((part) => part.storage), kind);
    if (!pieces || !by.length || kind === 'truck') continue;
    const last = pieces.slice(-by.length);
    assert.deepEqual(
      last.map(([part]) => part),
      by,
      kind,
    );
    assert.ok(
      last.every(([, stages]) => standsAt(stages, 0) && !standsAt(stages, 1)),
      kind,
    );
  }
});
