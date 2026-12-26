import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncCrew } from './commanderCrew.ts';
import type { CrewOwner } from './crewOwner.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { claimMastery, gearDesk } from './gearDesk.ts';
import { masteryLevels } from './mastery.ts';
import { recruitFile } from './recruitSave.ts';

const now = 20_000 * 86_400_000;
const owner = (earned: number): CrewOwner => ({
  ...{ alias: 'Mariner', faction: 'Jovian', earned },
  survivor: { seed: 9, points: 14, kills: 3 },
});

/** A commander home from the intro with 435 Credits, whose missions then pay. */
function vessel(first = 435) {
  const kept = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  let earned = first;
  const pay = (credits: number) =>
    assert.deepEqual(syncCrew(open, owner((earned += credits)), now), { faction: 'Jovian' });
  pay(0);
  const board = () => gearDesk(open, 'Mariner')!;
  const claim = () => claimMastery(open, 'Mariner', { revision: board().revision, variant: board().guns[0]!.variant });
  return { open, pay, board, claim, gun: () => board().guns[0]! };
}

test('ten levels ask 55,000 experience and 5,500 Credits in all', () => {
  assert.equal(masteryLevels.length, 10);
  assert.equal(
    masteryLevels.reduce((sum, { xp }) => sum + xp, 0),
    55_000,
  );
  assert.equal(
    masteryLevels.reduce((sum, { price }) => sum + price, 0),
    5500,
  );
});

test('the intro trains no gun, and each mission after it trains the gun carried and its model once', () => {
  for (const first of [435, 0]) {
    const { pay, gun } = vessel(first);
    assert.deepEqual([gun().weapon!.level, gun().weapon!.xp, gun().mastery], [1, 0, { level: 0, xp: 0 }]);
    pay(1400);
    assert.deepEqual([gun().weapon!.level, gun().weapon!.xp, gun().mastery], [1, 1000, { level: 0, xp: 1400 }]);
    pay(0);
    assert.deepEqual([gun().weapon!.level, gun().weapon!.xp, gun().mastery], [1, 1000, { level: 0, xp: 1400 }]);
  }
});

test('a squad with four of one gun masters it no faster, a gun left aboard learns nothing, and 20 is the last level', () => {
  const { open, pay } = vessel();
  const file = recruitFile(open, 'Mariner');
  const crew = file.crew!;
  const [soldier, gun] = [crew.soldiers[0]!, crew.guns[0]!];
  crew.serial += 2;
  const twin = { ...soldier, id: 's1-' + crew.serial.toString(36), serial: crew.serial, call: 'Twin', name: 'A Twin' };
  crew.guns.push(
    { ...gun, id: 'g8', issuedTo: twin.id, history: [] },
    { ...gun, id: 'g9', standard: false, history: [] },
  );
  delete crew.guns[2]!['issuedTo'];
  crew.soldiers.push({ ...twin, weapon: 'g8' });
  crew.squad.push(twin.id);
  file.write(crew);
  pay(3200);
  const after = gearDesk(open, 'Mariner')!.guns;
  assert.deepEqual(
    after.map(({ weapon }) => [weapon!.level, weapon!.xp]),
    [
      [1, 1000],
      [1, 1000],
      [1, 0],
    ],
  );
  assert.equal(after[0]!.weapon!.banked, 2200);
  assert.deepEqual(after[2]!.mastery, { level: 0, xp: 3200 });
  pay(90_000);
  assert.equal(gearDesk(open, 'Mariner')!.guns[0]!.weapon!.banked, 18000);
  assert.deepEqual(
    [gearDesk(open, 'Mariner')!.guns[0]!.weapon!.level, gearDesk(open, 'Mariner')!.guns[0]!.weapon!.xp],
    [1, 1000],
  );
});

test('a full bar is claimed for Credits, what is over is kept, and every copy then levels a tenth faster', () => {
  const { open, pay, gun, claim } = vessel();
  pay(800);
  assert.throws(claim, /200 more XP/);
  pay(1000);
  const { credits } = recruitFile(open, 'Mariner').crew!;
  assert.deepEqual(gun().mastery, { level: 0, xp: 1800 });
  claim();
  assert.equal(recruitFile(open, 'Mariner').crew!.credits, credits - 100);
  assert.deepEqual(gun().mastery, { level: 1, xp: 800 });
  const before = gun().weapon!.xp + (gun().weapon!.banked ?? 0);
  pay(1000);
  assert.equal(gun().weapon!.xp + (gun().weapon!.banked ?? 0), before + 1100);
  // The pay of a lost ending is a quarter: half a point is dropped.
  pay(25);
  assert.equal(gun().weapon!.xp + (gun().weapon!.banked ?? 0), before + 1127);
});

test('a claim is refused without the Credits, past the tenth level, for a model not aboard, or on an old board', () => {
  const { open, pay, board, claim, gun } = vessel(0);
  pay(1000);
  const file = recruitFile(open, 'Mariner');
  file.crew!.credits = 99;
  file.write(file.crew!);
  assert.throws(claim, /1 more Credit\b/);
  pay(60_000);
  const { revision } = board();
  for (let level = 1; level <= 10; level++) assert.equal(claim()!.guns[0]!.mastery.level, level);
  assert.deepEqual(gun().mastery, { level: 10, xp: 0 });
  assert.throws(claim, /mastered/);
  assert.throws(() => claimMastery(open, 'Mariner', { revision, variant: gun().variant }), /changed/);
  const other = (gun().variant + 1) % 10;
  assert.throws(
    () => claimMastery(open, 'Mariner', { revision: board().revision, variant: other }),
    /not in your armory/,
  );
});

test('mastery is kept when the gun is lost, for the one that replaces it', () => {
  const { open, pay, gun, claim } = vessel();
  pay(1000);
  claim();
  const { variant } = gun();
  const file = recruitFile(open, 'Mariner');
  const crew = file.crew!;
  crew.guns[0]!['lost'] = true;
  crew.soldiers[0]!.weapon = 'g7';
  crew.guns.push({ ...crew.guns[0]!, id: 'g7', lost: false, level: 1, xp: 0, history: [] });
  file.write(crew);
  assert.deepEqual([gun().id, gun().variant, gun().mastery.level], ['g7', variant, 1]);
  pay(1000);
  assert.deepEqual([gun().weapon!.level, gun().weapon!.xp], [1, 1000]);
  assert.equal(gun().weapon!.banked, 100);
});

test('the accounts take a claim as an order, and nothing else in its place', () => {
  const { open, pay, board, gun } = vessel();
  pay(1000);
  const order = { desk: 'mastery', order: { revision: board().revision, variant: gun().variant } };
  runOrder(open, owner(0), orderOf(JSON.parse(JSON.stringify(order)))!, now);
  assert.equal(gun().mastery.level, 1);
  for (const variant of [undefined, '1', -1, 10, 1.5, null])
    assert.equal(orderOf({ desk: 'mastery', order: { revision: 'x', variant } }), null);
  assert.equal(orderOf({ desk: 'mastery', order: { variant: 1 } }), null);
});

test('a crew file that claims more than there is is refused', () => {
  for (const mastered of [{ 'Jovian/0': 11 }, { 'Jovian/0': 1.5 }, { 'Jovian/0': -1 }, [1], 'x']) {
    const { open } = vessel();
    const file = recruitFile(open, 'Mariner');
    assert.throws(() => file.write({ ...file.crew!, mastered: mastered as never }), /unreadable/);
  }
});
