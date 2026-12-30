import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crewOf, now, sent, sortie } from './crewForTests.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { crossTrained, gearDesk, type WeaponSlot } from './gearDesk.ts';
import { going, muster } from './muster.ts';
import { GUNS_MOST, newRoster, preview, storeGun } from './recruitRoster.ts';
import { sortieOf } from './sortie.ts';
import { fieldRecord } from './starfarer.ts';
import { equippedKey } from './storage.ts';
import { rollFind } from './weaponFind.ts';
import { workshopDesk } from './workshop.ts';

function vessel() {
  const desk = crewOf(2);
  const { open, owner, have, crew } = desk;
  const { alias } = owner;
  const lead = crew().soldiers[0]!;
  const { id, weapon: gun } = lead;
  have((crew) => {
    crew.soldiers[0]!.handling = 'H7';
    crew.soldiers[1]!.handling = 'H1';
    storeGun(crew, 5, 'Recovered', { found: { rarity: 2, perks: ['Deadeye', 'Entrenched'] } });
    Object.assign(crew.guns.at(-1)!, { level: 5, attachments: { sight: { item: 'scope', tier: 2 } }, skin: 'dusk' });
  });
  const secondary = crew().guns.at(-1)!.id;
  const board = () => gearDesk(open, alias)!;
  const equip = (gun: string | null, slot: WeaponSlot = 'secondary', who = id) => {
    const order = orderOf({ desk: 'gear', order: { revision: board().revision, id: who, gun, slot } });
    assert.ok(order);
    runOrder(open, owner, order, now);
    return board();
  };
  const roster = () => muster(open, alias, now)!;
  const mission = (name: string, shots: number, secondaryShots: number, left = false) => {
    const who = sent(lead, { gun, secondary, shots, secondaryShots, status: left ? 'left' : 'standing' });
    const pack = { id, equipped: gun, secondary, down: roster().crew[0]!.down!, deployed: [], items: [] };
    const receipt = sortieOf(sortie(name, [who], { cargo: [pack] }));
    assert.ok(receipt);
    return receipt;
  };
  return { ...desk, id, gun, secondary, board, equip, roster, mission };
}

test('Cross-Trained can roll on a new hire and only occupies the handling trait', () => {
  const candidates = Array.from({ length: 30 }, (_unused, i) => preview(newRoster('Warden ' + i), 'Jovian', 0)).flatMap(
    (crew) => crew.candidates,
  );
  const trained = candidates.filter((person) => person.handling === 'H7');
  assert.ok(trained.length);
  for (const person of trained) {
    const traits = person.traits as string[];
    assert.deepEqual(
      traits.filter((code) => code.startsWith('H')),
      ['H7'],
    );
    assert.ok(traits.length <= 4);
  }
});

test('only Cross-Trained can fill the secondary and a transfer cannot leave a primary empty', () => {
  const { id, gun, secondary, board, crew, have, equip } = vessel();
  const before = board();
  const mate = crew().soldiers[1]!;
  assert.ok(crossTrained(before.crew[0]!));
  assert.equal(before.storage[equippedKey(mate.id, 'secondary')], undefined);
  assert.throws(() => equip(secondary, 'secondary', mate.id), /Cross-Trained/);
  assert.throws(() => equip(mate.weapon), /primary/);
  assert.throws(() => equip(gun), /primary/);
  const order = { revision: before.revision, id, gun: secondary, slot: 'back' };
  assert.equal(orderOf({ desk: 'gear', order }), null);
  assert.equal(orderOf({ desk: 'gear', order: { ...order, slot: 'primary', gun: null } }), null);
  const actions = { revision: before.revision, id, utility: 'repairTool' };
  assert.equal(orderOf({ desk: 'gear', order: { ...actions, gun } }), null);
  assert.equal(orderOf({ desk: 'gear', order: { ...actions, throwable: 'frag' } }), null);
  for (const invalid of [gun, mate.weapon, 'gzz']) {
    assert.throws(() => have((crew) => (crew.soldiers[0]!.secondary = invalid)), /unreadable/);
  }
  assert.throws(() => have((crew) => (crew.soldiers[1]!.secondary = secondary)), /unreadable/);
  assert.deepEqual(board(), before);
});

test('equipping or stowing a secondary leaves the other spares in their displayed cells', () => {
  const { board, crew, equip, secondary, have } = vessel();
  have((roster) => storeGun(roster, 5, 'Another rifle.'));
  const spare = crew().guns.at(-1)!.id;
  const position = () => {
    const { x, y } = board().storage.vessel!.items.find(({ id }) => id === spare)!;
    return [x, y];
  };
  const before = position();
  equip(secondary);
  assert.deepEqual(position(), before);
  equip(null);
  assert.deepEqual(position(), before);
});

test('swapping a rifle into a slot uses the vacated cells in a pack before unrelated empty space', () => {
  const { crew, have, id, equip, secondary } = vessel();
  equip(secondary);
  have((roster) => {
    storeGun(roster, 5, 'Rifle.');
    roster.guns.at(-1)!.stowed = { where: id, x: 0, y: 2 };
  });
  const after = equip(crew().guns.at(-1)!.id);
  const [slot] = after.storage[id]!.items;
  assert.deepEqual([slot!.id, slot!.x, slot!.y], [secondary, 0, 2]);
});

test('both issued slots follow their own serial through swaps, locking, stowage and deployment', () => {
  const { id, gun, secondary, board, equip, roster, open, owner, crew } = vessel();
  const key = equippedKey(id, 'secondary');
  const initial = board();
  const equipped = equip(secondary);
  assert.deepEqual(equipped.storage[id], initial.storage[id]);
  assert.equal(equipped.storage[key]!.items[0]!.id, secondary);
  assert.equal(equipped.storage.vessel!.items.length, 0);
  const [lead] = going(roster(), [id]);
  assert.equal(lead!.held, gun);
  assert.equal(lead!.secondaryHeld, secondary);
  assert.equal(lead!.secondary?.sight, 3);
  assert.equal(lead!.secondary?.skin, 'dusk');
  assert.deepEqual(lead!.secondary?.perks, ['Deadeye']);
  assert.deepEqual(fieldRecord(lead!.person).secondary, lead!.secondary);
  assert.ok(!JSON.stringify(fieldRecord(lead!.person)).includes(secondary));
  assert.deepEqual(
    roster().crew[0]!.down!.map((item) => item.id),
    [gun, secondary],
  );
  const revision = equipped.revision;
  assert.throws(() => workshopDesk(open, owner.alias, { kind: 'dismantle', revision, gun: secondary }), /Equip/);
  const cargo = { item: secondary, from: key };
  assert.throws(
    () => gearDesk(open, owner.alias, { id, revision, cargo: { ...cargo, action: 'dismantle' } }),
    /unequip/,
  );
  gearDesk(open, owner.alias, { id, revision, cargo: { ...cargo, action: 'lock' } });
  assert.equal(board().storage[key]!.items[0]!.locked, true);
  assert.throws(() => gearDesk(open, owner.alias, { id, revision, gun: null, slot: 'secondary' }), /changed/);
  const swapped = equip(secondary, 'primary');
  const slots = swapped.guns.filter((copy) => copy.carrier === id).map((copy) => [copy.id, copy.slot]);
  assert.deepEqual(slots, [
    [secondary, 'primary'],
    [gun, 'secondary'],
  ]);
  const stowed = equip(null);
  assert.equal(stowed.storage[key]!.items.length, 0);
  assert.equal(stowed.storage.vessel!.items[0]!.id, gun);
  assert.equal(crew().soldiers[0]!.secondary, undefined);
  assert.equal(fieldRecord(roster().crew[0]!.person).secondary, undefined);
  assert.equal(roster().crew[0]!.held, secondary);
});

test('trading between two Cross-Trained soldiers keeps every issued serial in exactly one slot', () => {
  const { id, gun, secondary, equip, have, crew, roster } = vessel();
  have(({ soldiers }) => (soldiers[1]!.handling = 'H7'));
  const mate = crew().soldiers[1]!;
  equip(secondary);
  equip(secondary, 'secondary', mate.id);
  assert.equal(crew().soldiers[0]!.secondary, undefined);
  const board = equip(gun, 'secondary', mate.id);
  const issued = going(roster(), [id, mate.id]);
  assert.deepEqual(
    issued.map(({ held, secondaryHeld }) => [held, secondaryHeld]),
    [
      [secondary, undefined],
      [mate.weapon, gun],
    ],
  );
  const serials = Object.values(board.storage).flatMap(({ items }) => items.map((item) => item.id));
  const cargo = (crew().goods ?? []).map((piece) => piece.id);
  assert.deepEqual(serials.sort(), [gun, secondary, mate.weapon, ...cargo].sort());
  assert.ok(crew().guns.every((copy) => !copy.stowed));
});

test('settlement trains only fired serials even after switching slots, without granting duplicate rewards', () => {
  const { gun, secondary, equip, mission, crew, fly } = vessel();
  equip(secondary);
  const sortie = mission('return', 0, 9);
  const points = (serial: string) => crew().guns.find((copy) => copy.id === serial)!['xp'];
  equip(secondary, 'primary');
  assert.equal(fly([sortie]).error, undefined);
  assert.equal(points(gun), 0);
  assert.equal(points(secondary), 109);
  assert.equal(crew().reports[0]?.lost, undefined);
  assert.equal(fly([sortie]).error, undefined);
  assert.equal(points(secondary), 109);
  assert.deepEqual(crew().mastery, { 'Jovian/5': 100 });
});

test('an abandoned second weapon is lost by its launch serial even after a transfer to another soldier', () => {
  const { gun, secondary, equip, mission, crew, fly } = vessel();
  equip(secondary);
  const lost = mission('left', 3, 4, true);
  const mate = crew().soldiers[1]!;
  equip(secondary, 'primary', mate.id);
  assert.equal(fly([lost]).error, undefined);
  const after = crew();
  assert.deepEqual(
    after.reports[0]?.lost?.map((copy) => copy.id),
    [gun, secondary],
  );
  assert.ok(!after.guns.some((copy) => copy.id === gun || copy.id === secondary));
  assert.ok(after.guns.some((copy) => copy.id === mate.weapon));
  const replacement = after.soldiers.find((person) => person.id === mate.id)!.weapon;
  assert.ok(after.guns.some((copy) => copy.id === replacement));
});

test('a lost secondary frees armory space before an extracted gun is considered for recycling', () => {
  const { equip, secondary, mission, crew, have, fly } = vessel();
  equip(secondary);
  have((roster) => {
    while (roster.guns.length < GUNS_MOST) {
      storeGun(roster, 0, 'Trained.');
      roster.guns.at(-1)!.xp = 1;
    }
  });
  const before = crew();
  const mate = before.soldiers[1]!;
  const id = 'field-w0';
  const { variant, tier, weapon } = rollFind(before, id, 4);
  const items = [{ id, kind: 'weapon', variant, tier, weapon, count: 1, x: 0, y: 0 }];
  const left = mission('lost-and-found', 0, 0, true);
  const report = sortieOf({
    ...left,
    team: [...left.team, sent(mate, { gun: mate.weapon, shots: 0 })],
    cargo: [...left.cargo!, { id: mate.id, equipped: mate.weapon, deployed: [], items }],
  });
  assert.ok(report);
  assert.equal(fly([report]).error, undefined);
  const after = crew();
  assert.ok(!after.guns.some((copy) => copy.id === secondary));
  assert.equal(after.reports[0]?.found?.converted, undefined);
  assert.equal(after.reports[0]?.found?.recycled, undefined);
  assert.ok(after.guns.some((copy) => copy.stowed?.where === mate.id && copy.type === variant));
});

test('room receipts reject duplicated secondary serials and mismatched counts or manifests', () => {
  const { gun, secondary, equip, mission } = vessel();
  equip(secondary);
  const valid = mission('returned', 12, 5);
  const member = valid.team[0]!;
  const pack = valid.cargo![0]!;
  for (const update of [
    { secondary: gun },
    { secondary: undefined },
    { secondaryShots: -1 },
    { secondaryShots: undefined },
  ])
    assert.equal(sortieOf({ ...valid, team: [{ ...member, ...update }] }), null);
  assert.equal(sortieOf({ ...valid, cargo: [{ ...pack, secondary: 'gzz' }] }), null);
  assert.equal(sortieOf({ ...valid, cargo: [{ ...pack, deployed: [secondary] }] }), null);
  const foreign = { ...member, id: 'other-1', gun: 'g9', secondary: undefined, secondaryShots: undefined };
  assert.equal(sortieOf({ ...valid, team: [member, foreign] }), null);
  assert.equal(sortieOf({ ...valid, cargo: undefined, team: [{ ...member, gun: 'i1' }] }), null);
});

test('a stowed gun is cargo until issued and an exchange returns the previous serial to the freed space', () => {
  const { board, equip, crew, have, id, open, owner, roster, secondary } = vessel();
  have((crew) => {
    storeGun(crew, 8, 'Spare');
    crew.guns.at(-1)!.stowed = { where: id, x: 0, y: 0 };
  });
  const spare = crew().guns.at(-1)!.id;
  assert.equal(fieldRecord(roster().crew[0]!.person).secondary, undefined);
  equip(secondary);
  const after = equip(spare);
  assert.equal(after.storage[id]!.items[0]!.id, secondary);
  assert.deepEqual(roster().crew[0]!.pack, after.storage[id]);
  assert.equal(roster().crew[0]!.secondaryHeld, spare);
  assert.equal(crew().guns.at(-1)!.stowed, undefined);
  const cargo = {
    action: 'move',
    from: equippedKey(id, 'secondary'),
    item: spare,
    to: id,
    x: 0,
    y: 2,
    turned: false,
  } as const;
  assert.throws(() => gearDesk(open, owner.alias, { revision: after.revision, id, cargo }), /room/);
  assert.deepEqual(board(), after);
});

test('two fired serials of the same model train separately, crediting mastery once', () => {
  const { equip, mission, crew, fly, have, gun, secondary } = vessel();
  have((crew) => Object.assign(crew.guns.at(-1)!, { type: 0, attachments: {} }));
  equip(secondary);
  const report = mission('matched', 14, 193);
  const team = [{ ...report.team[0]!, creditedSecondaryShots: 4 }];
  assert.equal(fly([{ ...report, team }]).error, undefined);
  const after = crew();
  assert.equal(after.guns.find((copy) => copy.id === gun)!.xp, 114);
  assert.equal(after.guns.find((copy) => copy.id === secondary)!.xp, 104);
  assert.deepEqual(after.mastery, { 'Jovian/0': 100 });
});

test('choosing standard issue leaves packed spares intact and grants no unpurchased grenade type', () => {
  const { equip, board, open, owner, have, id, secondary, roster } = vessel();
  equip(secondary);
  have((crew) => {
    crew.soldiers[0]!.brought = { kind: 'vortex', tier: 1 };
    crew.goods = [
      { id: 'i1', kind: 'repairTool', tier: 0, count: 1 },
      { id: 'i2', kind: 'inferno', tier: 1, count: 2, where: id, x: 0, y: 0 },
    ];
    crew.itemSerial = 2;
  });
  const before = board();
  assert.throws(
    () => gearDesk(open, owner.alias, { id, revision: before.revision, throwable: 'inferno' }),
    /faction desk/,
  );
  for (const choice of [{ utility: 'repairTool' }, { throwable: 'vortex' }]) {
    const order = orderOf({ desk: 'gear', order: { id, revision: board().revision, ...choice } });
    assert.ok(order);
    runOrder(open, owner, order, now);
  }
  const record = fieldRecord(roster().crew[0]!.person);
  assert.deepEqual([record.utility, record.throwable, record.brought], ['repairTool', 'vortex', 1]);
  assert.ok(record.secondary);
  assert.deepEqual(board().storage, before.storage);
});
