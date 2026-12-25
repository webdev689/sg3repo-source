import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hangarOf } from '../../../shared/crew/hangar.ts';
import { issuedPieces, ordnance, ordnanceKinds, pieceOf, RANK_ALLOY, rankOf } from './ordnance.ts';
import { LEVEL_ALLOY, levelsOf, tiersOf, withLevel } from './vesselModules.ts';

const source = readFileSync(new URL('../../../crates/mission/src/refit.rs', import.meta.url), 'utf8');
const rules = source.split('#[cfg(test)]')[0]!;
const numbers = (name: string): number[] => {
  const list = new RegExp(`const ${name}: \\[\\w+; \\d+\\] = \\[([^\\]]+)\\]`).exec(rules);
  assert.ok(list, name);
  return list[1]!.split(',').map(Number);
};

test('the large screen’s prices, waits and calls are the rules’ own', () => {
  assert.deepEqual([...LEVEL_ALLOY], numbers('LEVEL_ALLOY'));
  assert.deepEqual([...RANK_ALLOY], numbers('RANK_ALLOY'));
  const piece = (id: string) => ordnance.find((each) => each.id === id)!;
  assert.deepEqual(
    piece('supply').ranks.map(({ wait }) => wait),
    numbers('SUPPLY_WAIT'),
  );
  assert.deepEqual(
    piece('artillery').ranks.map(({ passes }) => passes),
    numbers('BOMBS'),
  );
  assert.deepEqual(
    piece('artillery').ranks.map(({ rearm }) => rearm),
    numbers('BOMBS_REARM'),
  );
});

test('the screen lists what the rules sell and nothing else, each under its own module', () => {
  const all = [...rules.matchAll(/Ordnance \{ id: "(\w+)", module: (\d), issued: (\d), top: (\d) \}/g)];
  assert.deepEqual(
    all.map(([, id]) => id),
    all.map((_row, index) => pieceOf(index + 1)!.id),
  );
  // The intro's own strike has a number, and no vessel has it.
  const sold = all.filter(([, , , , top]) => top !== '0');
  assert.deepEqual([all.length - sold.length, ordnance.some(({ id }) => id === 'strike')], [1, false]);
  for (const [, id, module, issued, top] of sold) {
    const piece = ordnance.find((each) => each.id === id)!;
    const kind = ordnanceKinds.find((each) => each.id === piece.kind)!;
    assert.deepEqual([kind.module, piece.issued, piece.ranks.length], [module, issued, top].map(Number), id);
  }
  assert.deepEqual(new Set(ordnance.map(({ id }) => id)), new Set(sold.map(([, id]) => id)));
  const issued = sold.filter(([, , , given]) => given === '1');
  assert.deepEqual(new Set(issuedPieces), new Set(issued.map(([, id]) => id)));
});

test('a file’s levels are read two bits each, and a rank never past what there is', () => {
  const fitted = withLevel(withLevel(0, 2, 3), 0, 1);
  assert.equal(fitted, 0b110001);
  assert.deepEqual(levelsOf(fitted), [1, 0, 3]);
  assert.deepEqual(tiersOf(withLevel(fitted, 0, 2)), { bays: 2, drives: 0, bridge: 3 });
  assert.deepEqual(levelsOf(undefined), [0, 0, 0]);
  const bombs = ordnance.find(({ id }) => id === 'artillery')!;
  assert.deepEqual([rankOf(bombs), rankOf(bombs, { artillery: 3 }), rankOf(bombs, { artillery: 9 })], [1, 3, 4]);
  assert.equal(
    rankOf(
      ordnance.find(({ id }) => id === 'panther')!,
      { panther: 2 },
    ),
    1,
  );
});

test('every vehicle on the list has its own place in the hangar, and nothing else has one', () => {
  const parked = ordnance.filter(({ id }) => hangarOf({ [id]: 1 }));
  assert.deepEqual(
    parked,
    ordnance.filter(({ kind }) => kind === 'vehicles'),
  );
  assert.equal(new Set(parked.map(({ id }) => hangarOf({ [id]: 1 }))).size, parked.length);
});
