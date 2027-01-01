import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncCrew } from './commanderCrew.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { crewOwner } from './crewOwner.ts';
import { assignGear, gearDesk } from './gearDesk.ts';
import { keepManned, storeGun } from './recruitRoster.ts';
import { inspectRecruitBoard, recruitDesk } from './recruitDesk.ts';
import { recruitFile } from './recruitSave.ts';
import { fieldRecord } from './starfarer.ts';
import { issuedThrow, type Utility, utilityOf } from './supplies.ts';

const now = 20_000 * 86_400_000;
const owner = crewOwner({
  ...{ alias: 'Mariner', pledge: 'Jovian', soldierServicePoints: 14 },
  ...{ intro: { seed: 9, kills: 3 }, haul: { bank: { credits: 900 } } },
})!;

/** A crew of two, each with the gun they were issued, and a third gun bought. */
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
  // Standard copies bought before the vendor closed stay available to every gear action.
  const file = recruitFile(open, 'Mariner');
  const copy = storeGun(file.crew!, 1, 'Purchased at Sol Court.');
  file.crew!.market = {
    version: 1,
    patches: 0,
    glyphs: [],
    outfits: [],
    weapons: [{ foundry: 'Jovian', variant: 1, gun: copy }],
    lastPurchase: now,
  };
  file.write(file.crew!);
  const board = () => gearDesk(open, 'Mariner')!;
  const arm = (person: number, gun: number) =>
    gearDesk(open, 'Mariner', {
      revision: board().revision,
      id: board().crew[person]!.id,
      gun: board().guns[gun]!.id,
    })!;
  return { open, board, arm };
}

test('the console shows who is aboard, every gun with who carries it, and what each soldier is issued', () => {
  const { board } = vessel();
  const { crew, guns, supplies, pledge, berths } = board();
  assert.deepEqual([crew.length, berths, pledge], [2, 8, 'Jovian']);
  assert.deepEqual(
    guns.map(({ carrier }) => carrier),
    [crew[0]!.id, crew[1]!.id, null],
  );
  assert.equal(guns[2]!.weapon!.level, 1);
  assert.deepEqual(supplies, { pouch: false, patch: 0 });
  assert.equal(
    gearDesk(() => ({ getItem: () => null, setItem: () => assert.fail('nothing asked') }), 'Rook'),
    null,
  );
});

test('a borrowed soldier can stow cargo but cannot take a permanent firearm or utility', () => {
  const { open, board } = vessel();
  const file = recruitFile(open, 'Mariner');
  const crew = file.crew!;
  crew.credits = 0;
  for (const soldier of crew.soldiers) soldier.recoveryUntil = now + 60000;
  assert.ok(keepManned(crew, now));
  const id = crew.soldiers.find((person) => person.status === 'loan')!.id;
  const serial = (crew.itemSerial ?? 0) + 1;
  crew.itemSerial = serial;
  const item = 'i' + serial.toString(36);
  (crew.goods ??= []).push({ id: item, kind: 'material', tier: 0, count: 2, where: id, x: 0, y: 0 });
  file.write(crew);
  const before = board();
  const revision = before.revision;
  const gun = before.guns.find((one) => !one.carrier)!.id;
  assert.throws(() => gearDesk(open, 'Mariner', { revision, id, gun }), /your own/);
  assert.throws(() => assignGear(crew, { id, utility: 'medkit' }, before.storage), /your own/);
  const result = gearDesk(open, 'Mariner', { revision, id, organize: 'stow' })!;
  assert.equal(result.storage[id]!.items.length, 0);
  assert.ok(result.storage['vessel']!.items.some((piece) => piece.id === item && piece.count === 2));
  assert.equal(assignGear(crew, { id, organize: 'stow' }), true);
  assert.equal(assignGear(crew, { id, organize: 'stow' }), false);
  const readOnly = () => ({ ...open(), setItem: () => assert.fail('an empty stow must not write') });
  assert.deepEqual(gearDesk(readOnly, 'Mariner', { revision: result.revision, id, organize: 'stow' }), result);
});

test('a gun from the armory is carried, the old one goes back to it, and nothing is paid', () => {
  const { open, board, arm } = vessel();
  const { credits } = recruitFile(open, 'Mariner').crew!;
  const [first, second] = board().crew;
  assert.deepEqual(
    arm(0, 2).guns.map(({ carrier }) => carrier),
    [null, second!.id, first!.id],
  );
  const after = recruitFile(open, 'Mariner').crew!;
  assert.equal(after.credits, credits);
  assert.match(after.guns[2]!.history[0]!, new RegExp(first!.call));
});

test('a gun another carries is traded for the one its new carrier had, so neither goes without', () => {
  const { board, arm } = vessel();
  const [first, second] = board().crew;
  assert.deepEqual(
    arm(0, 1).guns.map(({ carrier }) => carrier),
    [second!.id, first!.id, null],
  );
  const { revision } = board();
  assert.equal(arm(0, 1).revision, revision, 'the gun they carry already changes nothing');
});

test('an order for a crew that changed since, a stranger or a gun not aboard is refused', () => {
  const { open, board, arm } = vessel();
  const { revision, crew, guns } = board();
  const order = { revision, id: crew[0]!.id, gun: guns[2]!.id };
  assert.throws(() => gearDesk(open, 'Mariner', { ...order, id: 's1-1' }), /your own Starfarers/);
  assert.throws(() => gearDesk(open, 'Mariner', { ...order, gun: 'gzz' }), /not in your armory/);
  arm(1, 2);
  assert.throws(() => gearDesk(open, 'Mariner', order), /changed/);
});

test('a utility is standard issue: it is handed out for nothing, one to a slot, and goes down with whoever has it', () => {
  const { open, board } = vessel();
  const before = recruitFile(open, 'Mariner').crew!;
  const give = (utility: Utility) => {
    const { revision, crew } = board();
    const order = orderOf({ desk: 'gear', order: { revision, id: crew[0]!.id, utility } });
    runOrder(open, owner, order!, now);
    return board().crew.map((person) => [utilityOf(person), fieldRecord(person).utility]);
  };
  const patches = ['medkit', undefined];
  const hired = board().crew[1]!;
  const theirs = [utilityOf(hired), fieldRecord(hired).utility];
  assert.deepEqual(give('repairTool'), [['repairTool', 'repairTool'], theirs]);
  const after = recruitFile(open, 'Mariner').crew!;
  assert.deepEqual([after.credits, after.guns], [before.credits, before.guns]);
  assert.deepEqual(give('medkit'), [patches, theirs]);
  const { revision, crew } = board();
  assert.equal(orderOf({ desk: 'gear', order: { revision, id: crew[0]!.id, utility: 'jetpack' } }), null);
  assert.throws(() => gearDesk(open, 'Mariner', { revision, id: 's1-1', utility: 'medkit' }), /your own Starfarers/);
});

test('a Starfarer throws what the crew bought or what they brought, and nothing else is given out', () => {
  const { open, board } = vessel();
  const give = (person: number, throwable: string) => {
    const { revision, crew } = board();
    const order = orderOf({ desk: 'gear', order: { revision, id: crew[person]!.id, throwable } });
    runOrder(open, owner, order!, now);
    return fieldRecord(board().crew[person]!);
  };
  const thrown = ({ throwable, brought }: ReturnType<typeof give>) => [throwable, brought];
  for (const kind of ['inferno', 'vortex']) assert.throws(() => give(0, kind), /Buy it at a faction desk/);
  const file = recruitFile(open, 'Mariner');
  file.crew!.soldiers[1]!.brought = { kind: 'vortex', tier: 2 };
  file.crew!.market!.inferno = 1;
  file.write(file.crew!);
  assert.deepEqual(thrown(give(0, 'inferno')), ['inferno', undefined], 'the crew’s own is counted with its supplies');
  assert.throws(() => give(0, 'vortex'), /Buy it at a faction desk/, 'another’s is not theirs to throw');
  assert.deepEqual(thrown(give(1, 'vortex')), ['vortex', 2]);
  assert.deepEqual(thrown(give(1, 'frag')), [undefined, undefined]);
  assert.deepEqual(thrown(give(1, 'vortex')), ['vortex', 2], 'what they brought is still theirs');
  const { revision, crew, supplies } = board();
  assert.deepEqual(
    crew.map((person) => issuedThrow(person, supplies)),
    [
      { kind: 'inferno', tier: 1 },
      { kind: 'vortex', tier: 2 },
    ],
  );
  assert.equal(orderOf({ desk: 'gear', order: { revision, id: crew[0]!.id, throwable: 'toString' } }), null);
});

test('the rarest guns come first, then those with the most levels', () => {
  const { open, board } = vessel();
  const file = recruitFile(open, 'Mariner');
  const [first, second, third] = file.crew!.guns;
  second!['level'] = 3;
  Object.assign(third!, { rarity: 1, perks: ['Deadeye'], standard: false });
  file.write(file.crew!);
  assert.deepEqual(
    board().guns.map(({ id }) => id),
    [third!.id, second!.id, first!.id],
  );
});

test('a gun handed back and forth keeps only its newest history, so the crew’s file never fills', () => {
  const { open, arm } = vessel();
  for (let hand = 0; hand < 30; hand++) arm(hand % 2, 2);
  const { history } = recruitFile(open, 'Mariner').crew!.guns[2]!;
  assert.equal(history.length, 20);
  assert.match(history[0]!, /Assigned to/);
});
