import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOUR_NOW, warWith } from '../../../shared/war/warForTests.ts';
import { WarLink, warOf } from './warLink.ts';

const war = warWith({
  region: 'juniper/sower-fen',
  attacker: 'Lattice',
  defender: 'Jovian',
});

test('the war is asked for on deck, each minute, and again once a mission has moved it', async () => {
  let asked = 0,
    now = 5000,
    answer: Record<string, unknown> | null = { ...war };
  const link = new WarLink(
    { war: () => Promise.resolve((asked++, answer)) },
    { now: () => now } as ConstructorParameters<typeof WarLink>[1],
    // A page's clock counts from when it opened, and the war's from the day everyone has.
    () => HOUR_NOW * 3_600_000 + 1_795_000 + now,
  );
  const passes = async (onDeck: boolean, seconds: number) => {
    now += seconds * 1000;
    link.frame(onDeck);
    await new Promise(setImmediate);
  };
  await passes(false, 0);
  assert.deepEqual([asked, link.war], [0, null]);
  await passes(true, 0);
  assert.equal(link.war!.fronts[0]!.region, 'juniper/sower-fen');
  assert.equal(link.hour, HOUR_NOW + 0.5);
  await passes(true, 30);
  assert.equal(asked, 1);
  answer = null;
  await passes(true, 31);
  assert.deepEqual([asked, link.war!.hour], [2, HOUR_NOW], 'no answer leaves the war as it was');
  link.stale();
  await passes(true, 1);
  assert.equal(asked, 3);
});

test('what is no war of this map is none', () => {
  assert.ok(warOf({ ...war }));
  for (const other of [
    {},
    { ...war, held: 'CJ' },
    { ...war, fronts: [{ ...war.fronts[0], region: 'raum/sol-court' }] },
    { ...war, news: null },
  ])
    assert.equal(warOf(other), null);
});
