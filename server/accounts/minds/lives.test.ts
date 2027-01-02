import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cameOf, type Fate, fateOf } from './lives.ts';

/** What came of it, with every nought the same. */
const came = (...flight: Parameters<typeof cameOf>) => cameOf(...flight).map((part) => part + 0);

test('a flight costs whoever is hurt half a life, whoever dies one, and whoever is left behind more than that', () => {
  const ends: [Fate, number][] = [
    [fateOf('standing', 'fit'), 0],
    [fateOf('standing', 'injured'), 0.5],
    [fateOf('carried', 'bionic'), 0.5],
    [fateOf('carried', 'dead'), 1],
    [fateOf('left', 'fit'), 1.5],
    [fateOf('left', 'dead'), 1.5],
  ];
  assert.deepEqual(
    ends.map(([fate]) => fate),
    ['fit', 'hurt', 'hurt', 'dead', 'left', 'left'],
  );
  for (const [own, harm] of ends) {
    assert.deepEqual(came({ own, won: true, others: [] }), [harm, 1, 0], own);
    // What befalls another is no harm of theirs, and hurts them by half a friend, whatever it was.
    const others = [{ who: 9, fate: own }];
    assert.deepEqual(came({ own: 'fit', won: false, others }), [0, 0, harm ? -0.5 : 0], own);
  }
  const both = [{ who: 9, fate: 'dead' } as const, { who: null, fate: 'hurt' } as const];
  assert.deepEqual(came({ own: 'hurt', won: true, others: both }), [0.5, 1, -1]);
});
