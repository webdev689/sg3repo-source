import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HandClock } from '../../../shared/rooms/clockForTests.ts';
import { settled } from '../../../shared/rooms/hostForTests.ts';
import { OrbitLink, orbitOf } from './orbitLink.ts';
import { READ_MS } from './socialLink.ts';

const ROOK = {
  place: 4,
  name: 'Rook',
  livery: 2,
  modules: 3,
  pledge: 'Jovian',
  crew: [{ account: 'Ben', name: 'Harrow', level: 12 }],
};

test('the accounts’ answer is taken with nothing of another shape in it, and one vessel to a place', () => {
  const ships = [
    ROOK,
    { ...ROOK, place: 50 },
    { ...ROOK, place: 2, name: 'The player’s own place' },
    { ...ROOK, place: 7, pledge: 'Pirate', crew: [{ name: 'Guest' }, { account: 'Cal' }, null] },
    { ...ROOK, place: 9, crew: 'none' },
    { ...ROOK, place: 10, crew: [null] },
    null,
  ];
  assert.deepEqual(orbitOf({ place: 2, ships }), {
    place: 2,
    ships: [ROOK, { ...ROOK, place: 7, pledge: null, crew: [{ account: null, name: 'Guest', level: 1 }] }],
  });
  assert.deepEqual(orbitOf({ place: 'x', ships: 5 }), { place: 0, ships: [] });
});

test('the orbit is asked for on deck, each half minute, and at once aboard another vessel or as another commander', async () => {
  const clock = new HandClock();
  const asks: { slot: number; answer: (body: Record<string, unknown> | null) => void; fail: () => void }[] = [];
  const orbit = (slot: number) =>
    new Promise<Record<string, unknown> | null>((answer, fail) => {
      asks.push({ slot, answer, fail: () => fail(new Error('down')) });
    });
  const playing = { slot: 1 };
  const link = new OrbitLink({ orbit }, () => playing.slot, clock);
  link.frame(null);
  assert.equal(asks.length, 0, 'not off the deck');
  for (let frame = 0; frame < 3; frame += 1) link.frame('');
  assert.deepEqual([asks.length, asks[0]!.slot], [1, 1]);
  asks[0]!.answer({ place: 0, ships: [ROOK] });
  await settled();
  assert.equal(link.orbit?.ships.length, 1);
  clock.advance(READ_MS);
  link.frame('');
  asks[1]!.fail();
  await settled();
  assert.equal(link.orbit?.ships.length, 1, 'one that fails leaves the sky as it was');
  link.frame('Ada');
  playing.slot = 2;
  link.frame('Ada');
  assert.deepEqual([asks.length, asks[3]!.slot], [4, 2]);
  asks[3]!.answer({ place: 3, ships: [] });
  asks[2]!.answer({ place: 0, ships: [ROOK] });
  await settled();
  assert.equal(link.orbit?.place, 3, 'an older answer that comes after is no news');
  clock.advance(READ_MS);
  link.frame('Ada');
  link.frame(null);
  asks[4]!.answer({ place: 3, ships: [ROOK] });
  await settled();
  assert.deepEqual(link.orbit, { place: 3, ships: [] }, 'nor is one after the deck is left');
  link.frame('Ada');
  assert.equal(asks.length, 6, 'back on deck, it is asked for at once');
  link.leave();
  asks[5]!.answer({ place: 3, ships: [ROOK] });
  await settled();
  assert.equal(link.orbit, null, 'under way to another planet, none is round the vessel');
  link.frame('Ada');
  assert.equal(asks.length, 7, 'and there, it is asked for at once');
});
