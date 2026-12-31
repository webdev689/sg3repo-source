import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footprint, validGrid, stackLimit } from '../cargo.ts';
import { flightCargo } from './flightCargo.ts';
import { toldOf } from '../rooms/rally.ts';
import { addCargo, countCargo, materials } from './cargo.ts';
import { protectionCost } from './protection.ts';
import { stow } from './storage.ts';
import { storeGun } from './recruitRoster.ts';
import { now, sent } from './crewForTests.ts';
import { returnedPacks } from './recovery.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { aboard } from './flightForTests.ts';
import { stale } from './gearDesk.ts';
import { isMelee, meleeIds, meleeOf, type MeleeId } from './melee.ts';
import { meleeStats } from './meleeStats.ts';
import { reportedRoster } from './recruitSave.ts';
import { fieldRecord, selectedStarfarer } from './starfarer.ts';

test('legacy crews keep Honorblade without writing a save, then choose independently by recruit', () => {
  const { board, open, owner, crew, launch, gear, settles } = aboard(2, (roster) => {
    for (const item of ['estoc', 'cleaver'] as const) stow(roster, { item, tier: 3, count: 1 });
  });
  const initial = crew();
  const earlier = board();
  const [lead, reserve] = earlier.crew;
  assert.ok(lead && reserve);
  assert.equal(meleeOf(lead.melee).id, 'honorblade');
  assert.equal(meleeOf(reserve.melee).id, 'honorblade');
  assert.deepEqual(crew(), initial);
  const equip = (id: string, melee: MeleeId) => {
    const item = board().storage.vessel!.items.find((piece) => piece.kind === melee)?.id;
    const parsed = orderOf({ desk: 'gear', order: { id, melee, revision: board().revision, ...(item && { item }) } });
    assert.ok(parsed);
    runOrder(open, owner, parsed, now);
  };
  equip(reserve.id, 'estoc');
  assert.throws(() => gear({ id: lead.id, melee: 'shiv' }, earlier), { message: stale });
  equip(lead.id, 'cleaver');
  assert.equal(selectedStarfarer(crew(), owner.alias)?.melee, 'cleaver');
  assert.deepEqual(board().guns, earlier.guns);
  assert.equal(board().storage['melee-' + lead.id]!.items[0]?.tier, 3);
  assert.equal(board().crew[1]!.meleeTier, 3);
  assert.equal(board().gearUsed, earlier.gearUsed);
  assert.deepEqual(board().supplies, earlier.supplies);
  assert.deepEqual(crew().mastery, initial.mastery);
  assert.equal(crew().credits, initial.credits);
  const { gone, packs, lands } = launch();
  assert.deepEqual(
    gone.map(({ person }) => fieldRecord(person).melee),
    ['cleaver', 'estoc'],
  );
  const report = lands(packs);
  settles(report);
  assert.deepEqual(
    board().crew.map((one) => one.melee),
    ['cleaver', 'estoc'],
  );
  equip(lead.id, 'honorblade');
  assert.equal(meleeOf(board().crew[0]?.melee).name, 'Honorblade');
});

test('no melee serial enters weapon upgrades, overcharge, salvage, mastery or attachment processing', () => {
  const { works, board, crew, gear } = aboard(1, (roster) => {
    for (const item of meleeIds) stow(roster, { item, tier: 4, count: 1 });
  });
  const id = board().crew[0]!.id;
  for (const melee of meleeIds) {
    const serial = board().storage.vessel!.items.find((piece) => piece.kind === melee)!.id;
    gear({ id, melee, item: serial });
    for (const protection of ['equip', 'remove'] as const)
      assert.throws(() => gear({ id, protection, item: serial }), /Choose armor or headgear/);
    const { revision } = board();
    const before = crew();
    for (const kind of ['upgrade', 'push', 'dismantle'] as const) {
      assert.equal(orderOf({ desk: 'workshop', order: { revision, kind, gun: melee } }), null);
      assert.throws(() => works({ kind, gun: melee }), /Unknown armory order/);
    }
    assert.equal(orderOf({ desk: 'workshop', order: { revision, kind: 'remove', gun: melee, slot: 'sight' } }), null);
    assert.equal(orderOf({ desk: 'mastery', order: { revision, variant: melee } }), null);
    assert.throws(() => gear({ id, gun: melee }), /not in your armory/);
    assert.deepEqual(crew(), before);
  }
});

test('malformed melee records and mixed or stat-bearing orders cannot change gear', () => {
  const { board, crew, gear } = aboard(1, () => {});
  const { revision, crew: people } = board();
  const id = people[0]!.id;
  const before = crew();
  for (const melee of [
    'honorblade+10',
    'constructor',
    '__proto__',
    null,
    '',
    10,
    { id: 'shiv', plus: 10 },
    ['estoc'],
  ]) {
    assert.equal(isMelee(melee), false);
    assert.equal(orderOf({ desk: 'gear', order: { id, revision, melee } }), null);
    assert.throws(() => gear({ id, melee: melee as MeleeId }), /Unknown melee/);
    const altered = crew();
    Object.assign(altered.soldiers[0]!, { melee });
    assert.equal(reportedRoster(JSON.stringify(altered)), null);
  }
  for (const choice of [{ melee: 'shiv' }, { melee: 'estoc', meleeTier: 4 }, { meleeTier: 1 }]) {
    const altered = crew();
    Object.assign(altered.soldiers[0]!, choice);
    assert.equal(selectedStarfarer(altered, altered.commander), null);
    assert.equal(reportedRoster(JSON.stringify(altered)), null);
  }
  for (const extra of [
    { plus: 10 },
    { xp: 99 },
    { level: 2 },
    { damage: 999 },
    { utility: 'medkit' },
    { gun: 'g1' },
    { slot: 'primary' },
    { cargo: {} },
  ])
    assert.equal(orderOf({ desk: 'gear', order: { id, revision, melee: 'shiv', ...extra } }), null);
  assert.deepEqual(crew(), before);
});

test('the inspection reads fixed combat rows, preserving the original default', () => {
  assert.deepEqual(meleeOf().quick, { ms: 510, damage: 36, reach: 3 });
  assert.deepEqual(meleeOf().heavy, { ms: 950, damage: 84, reach: 3.5 });
  for (const id of meleeIds) {
    for (const strike of ['quick', 'heavy'] as const) {
      const { ms, damage, reach } = meleeOf(id)[strike];
      assert.deepEqual([ms, damage, reach], meleeStats[id][strike]);
    }
  }
});

test('cross-training, armor upgrades and headgear cannot change or consume the melee slot', () => {
  const { board, gear, launch, crew } = aboard(1, (roster) => {
    const lead = roster.soldiers[0]!;
    lead.handling = 'H7';
    lead.secondary = storeGun(roster, 8, 'Spare');
    stow(roster, { item: 'shiv', tier: 2, count: 1 });
    stow(roster, { item: 'fieldVest', tier: 1, count: 1 });
    stow(roster, { item: 'scoutHelm', tier: 1, count: 1 });
    addCargo(roster, 'material', 0, 100);
  });
  const id = board().crew[0]!.id;
  gear({ id, melee: 'shiv', item: board().storage.vessel!.items.find((one) => one.kind === 'shiv')!.id });
  for (const piece of board().storage.vessel!.items.filter((slot) => ['fieldVest', 'scoutHelm'].includes(slot.kind)))
    gear({ id, protection: 'equip', item: piece.id });
  const before = crew();
  assert.throws(() => gear({ id, protection: 'upgrade', item: 'shiv' }));
  assert.deepEqual(crew(), before);
  const { person } = launch().gone[0]!;
  const field = fieldRecord(person);
  assert.deepEqual(field.protection, { hp: 8, stamina: 4 });
  assert.ok(field.secondary);
  assert.equal(field.melee, 'shiv');
  assert.equal(field.meleeTier, 2);
  assert.ok(
    !orderOf({
      desk: 'gear',
      order: { id, revision: board().revision, melee: 'shiv', protection: 'upgrade', item: 'i1' },
    }),
  );
});

test('a blade reaches +10 as armor does: unlocked materials alone, each step sure, the serial kept to the field and back', () => {
  const { board, gear, crew, launch, settles } = aboard(1, (roster) => {
    stow(roster, { item: 'cleaver', tier: 4, count: 1 });
    for (const item of materials) addCargo(roster, item, 0, 200);
  });
  const id = board().crew[0]!.id;
  const item = board().storage.vessel!.items.find((one) => one.kind === 'cleaver')!.id;
  const raise = () => gear({ id, protection: 'upgrade', item })!;
  const lock = (from: string) => gear({ id, cargo: { action: 'lock', item, from } });
  lock('vessel');
  assert.throws(raise, /Unlock/);
  lock('vessel');
  assert.equal(raise().storage.vessel!.items.find((one) => one.id === item)!.plus, 1, 'in storage');
  gear({ id, melee: 'cleaver', item });
  const { guns } = crew();
  for (let plus = 1; plus < 10; plus++) {
    const { item: spent, count } = protectionCost(4, plus)!;
    const had = countCargo(crew(), spent);
    const next = raise();
    assert.equal(next.storage['melee-' + id]!.items[0]!.plus, plus + 1);
    assert.equal(next.crew[0]!.meleePlus, plus + 1);
    assert.equal(countCargo(crew(), spent), had - count);
  }
  const capped = crew();
  assert.throws(raise, /\+10/);
  assert.deepEqual(crew(), capped);
  assert.deepEqual(capped.guns, guns);
  const { gone, packs, lands } = launch();
  const field = fieldRecord(gone[0]!.person);
  assert.deepEqual([field.melee, field.meleeTier, field.meleePlus], ['cleaver', 4, 10]);
  assert.equal(toldOf({ name: 'A', call: 'B', faction: 'Jovian', seed: 1, points: 0, field } as never).meleePlus, 10);
  settles(lands(packs));
  assert.equal(board().crew[0]!.meleePlus, 10);
  gear({ id, melee: 'honorblade' });
  assert.equal(crew().goods!.find((one) => one.id === item)!.plus, 10);
  assert.equal(board().crew[0]!.meleePlus, undefined);
});

test('each +1 adds 3% of a blade’s base damage, as a gun’s overcharge does, and never speed or reach', () => {
  for (const id of meleeIds)
    for (let tier = 0; tier < 5; tier++) {
      let last = meleeOf(id, tier);
      for (let plus = 1; plus <= 10; plus++) {
        const next = meleeOf(id, tier, plus);
        assert.deepEqual([next.quick.ms, next.quick.reach], [last.quick.ms, last.quick.reach]);
        assert.ok(next.heavy.damage > last.heavy.damage && next.quick.damage >= last.quick.damage);
        last = next;
      }
      assert.ok(last.quick.damage > meleeOf(id, tier).quick.damage);
    }
  assert.equal(meleeOf('cleaver', 4, 10).heavy.damage, 198);
  assert.throws(() => meleeOf('shiv', 0, 11), /Unknown melee/);
});

test('all twenty grades keep their pattern and grade, use individual two-cell pieces and fit the room manifest', () => {
  const { board, gear, crew } = aboard(1, (roster) => {
    for (const item of meleeIds) for (let tier = 0; tier < 5; tier++) addCargo(roster, item, tier, 1);
  });
  const earlier = board(),
    person = earlier.crew[0]!,
    id = person.id;
  const supply = flightCargo([{ seat: 0, person, faction: 'Jovian' }], 16, 4).supplies;
  for (const melee of meleeIds) {
    const blank = supply.find((one) => one.kind === melee)!;
    assert.deepEqual([blank.width, blank.height, blank.limit], [2, 1, 1]);
    for (let tier = 0; tier < 5; tier++) {
      const item = board().storage.vessel!.items.find((one) => one.kind === melee && one.tier === tier)!;
      assert.equal(stackLimit(item, 'vessel'), 1);
      assert.deepEqual(footprint(item), { width: 2, height: 1 });
      const equip = gear({ id, melee, item: item.id })!;
      assert.equal(equip.crew[0]!.meleeTier, tier);
      assert.equal(equip.crew[0]!.melee, melee);
      assert.equal(equip.gearUsed, earlier.gearUsed);
      assert.equal(
        equip.cargo.some((one) => isMelee(one.item)),
        false,
      );
      assert.equal(meleeOf(melee, tier).heavy.ms, meleeOf(melee).heavy.ms);
      if (tier) assert.ok(meleeOf(melee, tier).quick.damage > meleeOf(melee, tier - 1).quick.damage);
      for (const changes of [
        { tier: 5 },
        { plus: 11 },
        { plus: -1 },
        { plus: 1.5 },
        { plus: '1' },
        { level: 10 },
        { count: 2 },
        { xp: 1 },
        { variant: 1 },
        { damage: 1000 },
      ]) {
        const altered = crew();
        Object.assign(
          altered.goods!.find((one) => one.id === item.id)!,
          changes,
        );
        assert.equal(reportedRoster(JSON.stringify(altered)), null);
      }
      for (const [plus, fits] of [
        [10, true],
        [11, false],
      ] as const)
        assert.equal(validGrid({ width: 2, height: 1, items: [{ ...item, x: 0, y: 0, plus }] }), fits);
    }
  }
  assert.equal(meleeOf('cleaver', 4).heavy.damage, 163);
  assert.equal(crew().goods!.filter((one) => isMelee(one.kind)).length, 20);
});

test('a blade is issued only by owned serial, cannot be taken from another holder and returns intact on relief', () => {
  const { board, gear, crew, launch, settles } = aboard(2, (roster) => {
    stow(roster, { item: 'shiv', tier: 3, count: 1 }, true);
  });
  const [one, two] = board().crew,
    id = one!.id,
    item = board().storage.vessel!.items.find((one) => one.kind === 'shiv')!.id;
  const rev = board().revision;
  assert.equal(orderOf({ desk: 'gear', order: { id, revision: rev, melee: 'shiv' } }), null);
  assert.throws(() => gear({ id, melee: 'shiv' }));
  assert.throws(() => gear({ id, melee: 'estoc', item }));
  assert.equal(board().revision, rev);
  gear({ id, melee: 'shiv', item });
  assert.throws(() => gear({ id: two!.id, melee: 'shiv', item }));
  const { lands, packs } = launch();
  const receipt = lands(packs);
  settles(receipt);
  settles(receipt);
  assert.equal(board().crew[0]!.meleeTier, 3);
  gear({ id, melee: 'honorblade' });
  const returned = crew().goods!.find((one) => one.id === item)!;
  assert.deepEqual([returned.where, returned.tier, returned.locked], ['vessel', 3, true]);
  assert.equal(board().crew[0]!.melee, undefined);
});

test('two matching finds survive extraction with different serials, settle once and support loss of just one worn piece', () => {
  const { board, gear, crew, launch, settles } = aboard(1, () => {});
  const id = board().crew[0]!.id;
  const { lands } = launch();
  const result = lands([
    [0, 1].map((y) => ({ id: 'field-0-17-' + y, kind: 'estoc' as const, tier: 4, count: 1, x: 0, y })),
  ]);
  settles(result);
  settles(result);
  const both = crew().goods!.filter((one) => one.kind === 'estoc');
  assert.equal(both.length, 2);
  assert.notEqual(both[0]!.id, both[1]!.id);
  gear({ id, melee: 'estoc', item: both[0]!.id });
  const left = launch('next').lands(['left']);
  settles(left);
  assert.deepEqual(
    crew()
      .goods!.filter((one) => one.kind === 'estoc')
      .map((one) => one.id),
    [both[1]!.id],
  );
});

test('a read-only recruit view rejects ambiguous or modified equipped blades before loading a roster', () => {
  const { board, crew, gear, owner } = aboard(1, (roster) => stow(roster, { item: 'estoc', tier: 4, count: 1 }));
  const id = board().crew[0]!.id;
  const item = board().storage.vessel!.items.find((slot) => slot.kind === 'estoc')!.id;
  gear({ id, melee: 'estoc', item });
  const saved = crew();
  const equipped = saved.goods!.find((slot) => slot.id === item)!;
  const read = (...goods: unknown[]) => selectedStarfarer({ ...saved, goods }, owner.alias);
  assert.equal(read(equipped)?.meleeTier, 4);
  assert.equal(read(equipped)?.meleePlus, undefined);
  assert.equal(read({ ...equipped, plus: 10 })?.meleePlus, 10);
  assert.equal(read(equipped, { ...equipped, id: 'i1' }), null);
  assert.equal(read(equipped, { ...equipped, where: 'vessel' }), null);
  for (const change of [
    { plus: 11 },
    { count: 2 },
    { level: 10 },
    { tier: undefined },
    { turned: true },
    { x: 1 },
    { locked: 1 },
    { id: 'i0' },
    { id: 'i01' },
    { id: 'i' + (saved.itemSerial! + 1).toString(36) },
  ]) {
    assert.equal(read({ ...equipped, ...change }), null);
  }
});

test('loadout, field grids and recovery reject the same altered blade records', () => {
  const { crew, board } = aboard(1, (roster) => stow(roster, { item: 'shiv', tier: 2, count: 1 }));
  const person = board().crew[0]!;
  const slot = board().storage.vessel!.items.find((one) => one.kind === 'shiv')!;
  const found = { ...slot, id: 'field-0-17-0', x: 0, y: 0 };
  const received = (item: unknown) => returnedPacks([{ id: person.id, items: [item], deployed: [] }], [sent(person)]);
  assert.ok(received(found));
  for (const change of [
    { level: 10 },
    { xp: 1 },
    { perks: [] },
    { parts: [] },
    { attachments: {} },
    { upgrade: 1 },
    { plus: 11 },
    { mastery: 1 },
    { tuning: { damage: 100 } },
    { damage: 500 },
    { overcharge: 1 },
    { variant: 3 },
  ]) {
    const altered = crew();
    Object.assign(
      altered.goods!.find((one) => one.id === slot.id)!,
      change,
    );
    assert.equal(reportedRoster(JSON.stringify(altered)), null);
    assert.equal(validGrid({ width: 2, height: 1, items: [{ ...found, ...change }] }), false);
    assert.equal(received({ ...found, ...change }), null);
  }
  assert.equal(received({ ...found, plus: 1 }), null, 'nothing in the field is upgraded');
});

test('a packed blade can pass between squadmates, but its serial must return with its original pattern and grade', () => {
  const { board } = aboard(2, () => {});
  const [first, second] = board().crew;
  assert.ok(first && second);
  const blade = { id: 'i1', kind: 'shiv', count: 1, tier: 2 };
  const report = (item: unknown) =>
    returnedPacks(
      [
        { id: first.id, deployed: [blade.id], down: [blade], items: [] },
        { id: second.id, deployed: [], down: [], items: [item] },
      ],
      [sent(first), sent(second)],
    );
  const moved = { ...blade, x: 0, y: 1, turned: true, locked: true };
  assert.ok(report(moved));
  assert.equal(report({ ...moved, tier: 4 }), null);
  assert.equal(report({ ...moved, kind: 'estoc' }), null);
  assert.equal(report({ ...moved, kind: 'medkit' }), null);
});
