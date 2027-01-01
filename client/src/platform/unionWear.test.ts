import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Person, UnionView } from '../../../shared/union/types.ts';
import { coatFor, hullFor, passengerCoat, updateUniforms } from './unionWear.ts';

const lake = { base: 2, mark: 1, tint: 2 } as const;
const dawn = { base: 0, mark: 3, tint: 1 } as const;
/** A register with these commanders in it, each in the Union of their tag and wearing its coat and its hull mark. */
function register(...people: [id: string, name: string, tag: string][]) {
  const view = {
    me: { id: 'me' },
    directory: [
      { tag: 'LAKE', sigil: lake },
      { tag: 'DAWN', sigil: dawn },
    ],
    people: people.map(
      ([id, name, tag]) => ({ id, name, tag, aboard: tag, equipped: ['outfit', 'insignia'] }) as unknown as Person,
    ),
  } as unknown as UnionView;
  updateUniforms(view);
}

test('two commanders who share a callsign each wear their own Union, and a stranger wears neither', () => {
  register(['one', 'Harrow', 'LAKE'], ['two', 'Harrow', 'DAWN']);
  for (const worn of [coatFor, hullFor]) {
    assert.deepEqual(worn('Harrow', 'LAKE'), lake);
    assert.deepEqual(worn('Harrow', 'DAWN'), dawn);
    assert.equal(worn('Harrow'), undefined);
    assert.equal(worn('Harrow', 'MINT'), undefined);
  }
  updateUniforms();
});

test('a callsign shared inside one Union is no one’s, and the commander’s own needs no name', () => {
  register(['me', 'Harrow', 'LAKE'], ['two', 'Harrow', 'LAKE']);
  for (const worn of [coatFor, hullFor]) {
    assert.equal(worn('Harrow', 'LAKE'), undefined);
    assert.deepEqual(worn(), lake);
  }
  updateUniforms();
  assert.equal(coatFor(), undefined);
});

test('on a Union’s deck the passenger’s handle tells two of one callsign apart', () => {
  register(['one', 'Harrow', 'LAKE'], ['two', 'Harrow', 'LAKE'], ['three', 'Wren', '']);
  assert.equal(coatFor('Harrow', 'LAKE'), undefined);
  assert.deepEqual(passengerCoat('one'), lake);
  assert.deepEqual(passengerCoat('two'), lake);
  assert.equal(passengerCoat('three'), undefined);
  updateUniforms();
  assert.equal(passengerCoat('one'), undefined);
});
