import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hangarOf } from '../../../shared/crew/hangar.ts';
import { ordnance, ordnanceKinds, RANK_ALLOY, rankOf } from './ordnance.ts';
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
    piece('strike').ranks.map(({ wait }) => wait),
    numbers('STRIKE_WAIT'),
  );
  assert.deepEqual(
    piece('strike').ranks.map(({ calls }) => calls),
    numbers('STRIKES'),
  );
});

test('the screen lists what the rules sell, each under its own module, and the rest as in development', () => {
  const sold = [...rules.matchAll(/Ordnance \{ id: "(\w+)", module: (\d), issued: (\d), top: (\d) \}/g)];
  assert.ok(sold.length >= 4);
  for (const [, id, module, issued, top] of sold) {
    const piece = ordnance.find((each) => each.id === id)!;
    const kind = ordnanceKinds.find((each) => each.id === piece.kind)!;
    assert.deepEqual([kind.module, piece.issued, piece.ranks.length], [module, issued, top].map(Number), id);
  }
  const known = sold.map(([, id]) => id);
  for (const { id, ranks, issued } of ordnance)
    if (!known.includes(id)) assert.deepEqual([ranks.length, issued], [0, 0], id);
});

test('a file’s levels are read two bits each, and a rank never past what there is', () => {
  const fitted = withLevel(withLevel(0, 2, 3), 0, 1);
  assert.equal(fitted, 0b110001);
  assert.deepEqual(levelsOf(fitted), [1, 0, 3]);
  assert.deepEqual(tiersOf(withLevel(fitted, 0, 2)), { bays: 2, drives: 0, bridge: 3 });
  assert.deepEqual(levelsOf(undefined), [0, 0, 0]);
  const strike = ordnance.find(({ id }) => id === 'strike')!;
  assert.deepEqual([rankOf(strike), rankOf(strike, { strike: 3 }), rankOf(strike, { strike: 9 })], [1, 3, 4]);
  assert.equal(
    rankOf(
      ordnance.find(({ id }) => id === 'panther')!,
      { panther: 2 },
    ),
    0,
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
