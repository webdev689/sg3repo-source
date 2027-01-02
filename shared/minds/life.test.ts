import assert from 'node:assert/strict';
import { test } from 'node:test';
import { livedIn, mindLike, MOST_MIND } from './life.ts';
import { MINDS } from './mindForTests.ts';
import { PLAIN } from './natures.ts';

test('what a room sends home is taken whole or not at all', () => {
  const mind = MINDS.open('blank', PLAIN, (mind) => mind.learn(1, 3, [0, 1, 0], [7]))!.text;
  const lived = { mind, party: { seats: [1500, 12, null, null], gone: [null, 7] }, hour: 500_000, foe: 90 };
  assert.deepEqual(livedIn(JSON.parse(JSON.stringify(lived))), lived);
  const nobodysPlace = { mind, party: lived.party, hour: lived.hour };
  assert.deepEqual(livedIn(nobodysPlace), nobodysPlace);
  assert.deepEqual(
    livedIn({ ...lived, more: 1, party: { ...lived.party, more: 1 } }),
    lived,
    'and nothing else with it',
  );
  for (const wrong of [
    ...[undefined, null, 'b.0.', [], {}],
    ...['', 'a.0.', 'b.<', 7, 'b.' + '0.'.repeat(MOST_MIND)].map((mind) => ({ ...lived, mind })),
    ...[-1, 1.5, '500000', 1e9].map((hour) => ({ ...lived, hour })),
    ...[-1, 256, '90', null].map((foe) => ({ ...lived, foe })),
    ...[undefined, {}, { seats: [1, 2, 3], gone: [null, null] }, { seats: [1, 2, 3, '4'], gone: [null, null] }].map(
      (party) => ({ ...lived, party }),
    ),
    { ...lived, party: { seats: [20_000, null, null, null], gone: [null, null] } },
  ])
    assert.equal(livedIn(wrong), undefined, JSON.stringify(wrong)?.slice(0, 80));
});

test('a mind written down is told from anything else', () => {
  assert.ok(mindLike(MINDS.open('born', PLAIN, () => 0)!.text));
  for (const text of ['', 'born', 'b.', 'b.1 2.', 'c.1.', null]) assert.equal(mindLike(text), false);
});
