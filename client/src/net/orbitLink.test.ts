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

test('the orbit learns of pause and resume without one update per frame or out-of-order changes', async () => {
  const clock = new HandClock();
  const updates: boolean[] = [];
  const pending: (() => void)[] = [];
  const orbit = (_slot: number, busy = false) =>
    new Promise<Record<string, unknown>>((answer) => {
      updates.push(busy);
      pending.push(() => answer({ place: 0, ships: [] }));
    });
  const link = new OrbitLink({ orbit }, () => 1, clock);
  link.frame('');
  pending.shift()!();
  await settled();
  clock.advance(1000);
  for (let i = 0; i < 60; i++) link.frame('', true);
  clock.advance(1200);
  link.frame('', false);
  assert.deepEqual(updates, [false, true], 'wait for the pending write');
  pending.shift()!();
  await settled();
  link.frame('', false);
  assert.deepEqual(updates, [false, true, false]);
  pending.shift()!();
  await settled();
});

test('a failed resume gets one early retry, and a stale sky keeps the hull but releases the badge', async () => {
  const clock = new HandClock();
  const updates: boolean[] = [];
  const ship = { ...ROOK, crew: [{ ...ROOK.crew[0], busy: true }] };
  const orbit = (_slot: number, busy = false) => {
    updates.push(busy);
    return updates.length === 1 ? Promise.resolve({ place: 0, ships: [ship] }) : Promise.reject(Error('down'));
  };
  const link = new OrbitLink({ orbit }, () => 1, clock);
  link.frame('', true);
  await settled();
  assert.equal(link.orbit?.ships[0]?.crew[0]?.busy, true);
  for (let seconds = 1; seconds <= 10; seconds++) {
    clock.advance(1000);
    link.frame('');
    await settled();
  }
  assert.deepEqual(updates, [true, false, false]);
  assert.equal(link.orbit?.ships[0]?.crew[0]?.busy, true);
  clock.advance(2 * READ_MS);
  link.frame('');
  await settled();
  assert.deepEqual(link.orbit?.ships, [ROOK]);
});

test('a delayed reply from a previous visit cannot replace a new badge even at the same clock reading', async () => {
  const answers: ((answer: Record<string, unknown>) => void)[] = [];
  const orbit = () => new Promise<Record<string, unknown>>((answer) => answers.push(answer));
  const link = new OrbitLink({ orbit }, () => 0, new HandClock());
  link.frame('');
  link.frame(null);
  link.frame('');
  answers[1]!({ place: 0, ships: [ROOK] });
  answers[0]!({ place: 0, ships: [{ ...ROOK, crew: [{ ...ROOK.crew[0], busy: true }] }] });
  await settled();
  assert.deepEqual(link.orbit?.ships, [ROOK]);
});

test('the cached sky is private to the account, commander slot and vessel, even across pending reads', async () => {
  let slot = 0;
  const answers: ((answer: Record<string, unknown>) => void)[] = [];
  const accounts = {
    revision: 1,
    orbit: () => new Promise<Record<string, unknown>>((answer) => answers.push(answer)),
  };
  const link = new OrbitLink(accounts, () => slot, new HandClock());
  const reply = async () => {
    answers.shift()!({ place: 0, ships: [ROOK] });
    await settled();
  };
  const seen = () => link.orbit?.ships[0]?.name;
  link.frame('');
  await reply();
  link.frame(null);
  assert.equal(seen(), 'Rook', 'kept for the trip back');
  slot = 2;
  assert.equal(seen(), undefined);
  link.frame('');
  await reply();
  assert.equal(seen(), 'Rook');
  link.frame('Ben');
  assert.equal(seen(), undefined);
  accounts.revision++;
  await reply();
  assert.equal(seen(), undefined, 'a prior account’s late reply is discarded');
  link.frame('Ben');
  await reply();
  assert.equal(seen(), 'Rook');
  accounts.revision++;
  assert.equal(seen(), undefined, 'even before the next rendered frame');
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
