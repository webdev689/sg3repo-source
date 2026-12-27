import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncCrew } from './commanderCrew.ts';
import { crewOwner } from './crewOwner.ts';
import { going, muster, mustersAt } from './muster.ts';
import { inspectRecruitBoard, recruitDesk } from './recruitDesk.ts';
import { recruitFile } from './recruitSave.ts';

const now = 20_000 * 86_400_000;
const owner = crewOwner({
  ...{ alias: 'Mariner', pledge: 'Jovian', soldierServicePoints: 14 },
  ...{ intro: { seed: 9, kills: 3 }, haul: { bank: { credits: 900 } } },
})!;

function vessel() {
  const kept = new Map<string, string>();
  const open = () => ({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  });
  syncCrew(open, owner, now);
  const { revision, candidates } = inspectRecruitBoard(open, 'Mariner', 'Jovian', now, owner.survivor);
  const hire = { kind: 'hire', revision, id: candidates[0]!.id, mode: 'credits' } as const;
  recruitDesk(open, 'Mariner', 'Jovian', now, hire, owner.survivor);
  return open;
}

test('everyone aboard musters with the gun they carry, the squad’s first soldier first', () => {
  const { crew, squad } = muster(vessel(), 'Mariner', now)!;
  assert.deepEqual(
    crew.map(({ person }) => person.id),
    squad,
  );
  assert.deepEqual(crew[1]!.gun, { foundry: 'Jovian', variant: 0, sight: 0, archetype: 'medium', tuning: {} });
  assert.deepEqual(
    crew.map(({ unfit }) => unfit),
    [null, null],
  );
});

test('a gun goes down with the perks its level has woken, and no others', () => {
  const open = vessel(),
    file = recruitFile(open, 'Mariner'),
    [first] = file.crew!.soldiers,
    gun = file.crew!.guns.find(({ id }) => id === first!.weapon)!;
  Object.assign(gun, { rarity: 3, perks: ['Momentum', 'Deadeye', 'Entrenched'], level: 11 });
  file.write(file.crew!);
  const lead = muster(open, 'Mariner', now)!.crew[0]!;
  assert.equal(lead.grade?.tier, 3);
  assert.deepEqual(lead.gun?.perks, ['Momentum', 'Deadeye']);
});

test('a soldier who recovers, or has no gun, cannot go down until then', () => {
  const open = vessel(),
    file = recruitFile(open, 'Mariner'),
    [first, second] = file.crew!.soldiers;
  first!.recoveryUntil = now + 1;
  second!.weapon = '';
  file.write(file.crew!);
  const unfitAt = (when: number) => muster(open, 'Mariner', when)!.crew.map(({ unfit }) => unfit);
  assert.deepEqual(unfitAt(now), ['Recovering', 'No weapon']);
  assert.deepEqual(unfitAt(now + 1), [null, 'No weapon']);
});

test('a muster kept for a while has whoever is back since, and is the same one where nobody is', () => {
  const open = vessel(),
    file = recruitFile(open, 'Mariner'),
    [first, second] = file.crew!.soldiers;
  [first!.recoveryUntil, second!.recoveryUntil, second!.weapon] = [now + 10, now + 20, ''];
  file.write(file.crew!);
  const kept = muster(open, 'Mariner', now)!;
  assert.equal(mustersAt(kept, now + 9), kept);
  for (const later of [now + 10, now + 20])
    assert.deepEqual(mustersAt(kept, later), muster(open, 'Mariner', later), 'as one read then');
  const all = mustersAt(kept, now + 20);
  assert.equal(mustersAt(all, now + 30), all);
});

test('a commander with no crew musters nobody', () => {
  assert.equal(
    muster(() => ({ getItem: () => null, setItem: () => assert.fail('nothing asked') }), 'Rook', now),
    null,
  );
});

test('plain serials keep iron sights through an upgrade even with a different practice sight', () => {
  const open = vessel();
  for (const [level, legacy] of [
    [1, false],
    [2, false],
    [1, true],
  ] as const) {
    const file = recruitFile(open, 'Mariner');
    const serial = file.crew!.guns.find(({ id }) => id === file.crew!.soldiers[0]!.weapon)!;
    if (legacy) {
      delete serial['attachments'];
      delete serial['archetype'];
    }
    serial['level'] = level;
    file.write(file.crew!);
    const board = muster(open, 'Mariner', now)!;
    const first = board.crew[0]!;
    assert.deepEqual(first.gun?.tuning, level === 1 ? {} : { damage: 1 });
    const practice = { ...first.gun, sight: 2 };
    assert.equal(going(board, [first.person.id], practice)[0]?.gun.sight, 0);
  }
});

test('an unreadable legacy roll gets neither an invalid perk nor a free practice optic', () => {
  const open = vessel();
  const file = recruitFile(open, 'Mariner');
  const serial = file.crew!.guns[0]!;
  Object.assign(serial, { level: 20, rarity: 1, perks: ['Invalid'] });
  file.write(file.crew!);
  const board = muster(open, 'Mariner', now)!;
  const first = board.crew[0]!;
  const [issued] = going(board, [first.person.id], { foundry: 'Jovian', variant: 0, sight: 2 });
  assert.equal(issued!.held, serial.id);
  assert.deepEqual(issued!.gun, { foundry: 'Jovian', variant: 0, sight: 0, tuning: {} });
});
