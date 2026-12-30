import assert from 'node:assert/strict';
import { test } from 'node:test';
import { footprint, stackLimit, validGrid } from '../cargo.ts';
import { addCargo, countCargo, itemInfo, itemName, materials, rewards, validStack } from './cargo.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { now } from './crewForTests.ts';
import { flightCargo } from './flightCargo.ts';
import { aboard } from './flightForTests.ts';
import { diagnose } from './medical.ts';
import { going } from './muster.ts';
import { protection, protectionCost, protectionInfo, protectionSlot, protectionStats } from './protection.ts';
import { sortieOf } from './sortie.ts';
import { fieldRecord } from './starfarer.ts';
import { gearCount, storageLimit, stow, stowStock } from './storage.ts';

function fixture() {
  const desk = aboard(2, (crew) => {
    // Start with both armor slots vacant so the four pieces below are the entire test inventory.
    delete crew.goods;
    for (const kind of ['siegeVest', 'fieldHelm', 'scoutVest', 'siegeVest'] as const)
      stow(crew, { item: kind, tier: 4, count: 1 });
    for (const item of materials) addCargo(crew, item, 0, 100);
  });
  const { board, gear } = desk;
  const [lead, mate] = board().crew;
  const [vest, helm, spare, twin] = board().storage.vessel!.items;
  const id = lead!.id;
  const perform = (item: string, protection: 'equip' | 'remove' | 'upgrade', who = id) =>
    gear({ id: who, protection, item })!;
  return { ...desk, id, mate: mate!.id, vest: vest!.id, helm: helm!.id, spare: spare!.id, twin: twin!.id, perform };
}

test('the live search catalog admits each armor and headgear grade without pooling copies', () => {
  const { board } = fixture();
  const person = board().crew[0]!;
  const { supplies } = flightCargo([{ seat: 0, person, faction: 'Jovian' }], 13, 0);
  for (const kind of protection) {
    const blank = supplies.find((item) => item.kind === kind)!;
    assert.equal(blank.limit, 1);
    assert.equal(stackLimit(blank, 'vessel'), 1);
    assert.deepEqual(footprint(blank), { width: 2, height: protectionSlot(kind) === 'armor' ? 2 : 1 });
    for (let tier = 0; tier <= 4; tier++) {
      assert.ok(validStack(kind, tier, 1));
      assert.ok(!validStack(kind, tier, 2));
      assert.ok(itemName(kind));
      const item = { ...blank, tier, plus: 10, x: 0, y: 0 };
      assert.ok(validGrid({ width: 2, height: 2, items: [item] }));
      assert.equal(itemInfo(kind, tier, 10), protectionInfo(kind, tier, 10));
      assert.notDeepEqual(protectionStats(kind, tier), protectionStats(kind, tier, 10));
    }
  }
});

test('gear orders accept only one action and identify an existing piece by its serial', () => {
  const { id, vest, board, open, owner } = fixture();
  const order = { revision: board().revision, id, protection: 'equip', item: vest };
  for (const invalid of [
    { protection: 'break' },
    { protection: 1 },
    { item: 1 },
    { gun: 'g1' },
    { utility: 'medkit' },
  ]) {
    assert.equal(orderOf({ desk: 'gear', order: { ...order, ...invalid } }), null);
  }
  const valid = orderOf({ desk: 'gear', order: { ...order, plus: 10 } });
  assert.ok(valid);
  runOrder(open, owner, valid, now);
  assert.equal(board().storage['armor-' + id]!.items[0]!.plus, undefined);
  assert.throws(() => runOrder(open, owner, valid, now), /changed/);
});

test('a fitted copy reaches +10 by unlocked materials alone and keeps its serial through removals and swaps', () => {
  const { id, mate, vest, helm, spare, perform, crew, board, launch } = fixture();
  const original = crew();
  perform(vest, 'equip');
  perform(helm, 'equip');
  assert.throws(() => perform(helm, 'remove', mate), /holds/);
  const account = new Map(materials.map((item) => [item, countCargo(original, item)]));
  for (let plus = 0; plus < 10; plus++) {
    const { item, count } = protectionCost(4, plus)!;
    account.set(item, account.get(item)! - count);
    const next = perform(vest, 'upgrade');
    assert.equal(next.storage['armor-' + id]!.items[0]!.plus, plus + 1);
    assert.equal(countCargo(crew(), item), account.get(item));
  }
  assert.equal(protectionCost(4, 10), null);
  const capped = crew();
  assert.throws(() => perform(vest, 'upgrade'), /\+10/);
  assert.deepEqual(crew(), capped);
  assert.deepEqual(capped.guns, original.guns);
  const { gone } = launch();
  const [other, soldier] = going({ crew: gone, squad: [], supplies: board().supplies }, [mate, id]);
  assert.equal(fieldRecord(other!.person).protection, undefined);
  assert.deepEqual(fieldRecord(soldier!.person).protection, { hp: 36, stamina: -7 });
  assert.equal(gone[0]!.down!.filter((item) => item.worn).length, 2);
  const swapped = perform(spare, 'equip');
  assert.equal(swapped.storage['armor-' + id]!.items[0]!.id, spare);
  assert.deepEqual(swapped.storage.vessel!.items.find((item) => item.id === vest)?.plus, 10);
  perform(spare, 'remove');
  assert.equal(board().storage['armor-' + id]!.items.length, 0);
  assert.equal(perform(vest, 'equip', mate).storage['armor-' + mate]!.items[0]!.plus, 10);
});

test('locked materials, wrong slots, out-of-range reinforcement and a second copy in one slot are rejected', () => {
  const { id, vest, helm, spare, have, perform, gear, crew } = fixture();
  const lock = (item: string, from: string) => gear({ id, cargo: { action: 'lock', item, from } });
  const material = crew().goods!.find((one) => one.kind === 'material')!.id;
  lock(material, 'vessel');
  assert.throws(() => perform(vest, 'upgrade'), /Unlock/);
  lock(material, 'vessel');
  perform(vest, 'equip');
  lock(vest, 'armor-' + id);
  assert.throws(() => perform(vest, 'upgrade'), /Unlock/);
  const before = crew();
  for (const plus of [-1, 1.5, 11])
    assert.throws(() => have(({ goods }) => (goods!.find((one) => one.id === vest)!.plus = plus)));
  for (const item of [helm, spare, material])
    assert.throws(() =>
      have(({ goods }) =>
        Object.assign(
          goods!.find((one) => one.id === item)!,
          { where: 'armor-' + id, x: 0, y: 0 },
        ),
      ),
    );
  assert.deepEqual(crew(), before);
});

test('a successful return banks field finds once and keeps equipped gear, a loss takes only the deployed serials', () => {
  const { id, vest, helm, twin, board, launch, settles, perform } = fixture();
  perform(vest, 'equip');
  perform(helm, 'equip');
  perform(helm, 'upgrade');
  const first = launch('win');
  const prize = { id: 'field-0-4-1', kind: 'scoutHelm', count: 1, tier: 2, x: 0, y: 0 } as const;
  const win = first.lands([[prize], []]);
  const cargo = win.cargo!.map((one) => (one.id === id ? { ...one, deployed: [vest] } : one));
  assert.equal(sortieOf({ ...win, cargo }), null);
  for (const forged of [
    { ...prize, plus: 1 },
    { ...prize, kind: 'badge', tier: 0 },
    { ...prize, kind: 'crateJovian', tier: 0 },
  ]) {
    const cargo = win.cargo!.map((one) => (one.id === id ? { ...one, items: [forged] } : one));
    assert.equal(sortieOf({ ...win, cargo }), null);
  }
  settles(win);
  settles(win);
  const after = board().storage;
  assert.equal(after['headgear-' + id]!.items[0]!.plus, 1);
  assert.equal(after.vessel!.items.filter(({ kind }) => kind === 'scoutHelm').length, 1);
  const second = launch('loss');
  perform(twin, 'equip');
  const loss = second.lands(['left', []]);
  settles(loss);
  const saved = Object.values(board().storage).flatMap(({ items }) => items.map((item) => item.id));
  assert.ok(saved.includes(twin));
  assert.ok(!saved.includes(vest));
  assert.ok(!saved.includes(helm));
});

test('service rewards stay aboard across quick transfers, precise moves and the launch manifest', () => {
  const { id, have, gear, board, crew } = fixture();
  have((roster) => {
    for (const kind of rewards) addCargo(roster, kind, 0, 2);
  });
  const { storage, gearUsed, crew: people } = board();
  assert.equal(gearUsed, gearCount(storage));
  const before = crew();
  for (const kind of rewards) {
    const item = storage.vessel!.items.find((one) => one.kind === kind)!;
    const cargo = { from: 'vessel', to: id, item: item.id, x: 0, y: 0, action: 'move', turned: false } as const;
    assert.equal(stackLimit(item), 0);
    assert.throws(() => gear({ id, cargo }), /vessel storage/);
    assert.throws(() => stowStock(storage, id, { item: kind, tier: 0, count: 1 }, false, 10), /vessel storage/);
    const pack = { ...storage[id]!, items: [{ ...item, count: 1, x: 0, y: 0 }] };
    assert.throws(
      () => flightCargo([{ seat: 0, person: people[0]!, faction: 'Jovian', pack }], 42, 1),
      /Invalid field pack/,
    );
    assert.deepEqual(crew(), before);
  }
});

test('recovery of a carried casualty returns both worn pieces to the vessel once, including reinforcement and locks', () => {
  const { id, vest, helm, perform, crew, gear, launch, settles, board } = fixture();
  perform(vest, 'equip');
  perform(helm, 'equip');
  perform(vest, 'upgrade');
  gear({ id, cargo: { action: 'lock', item: vest, from: 'armor-' + id } });
  const original = launch().lands([[], []]);
  const carried = { ...original.team[0]!, status: 'carried' as const };
  const mission = Array.from({ length: 200 }, (_none, index) => 'rescue-' + index).find(
    (key) => diagnose(carried, [], key, 0).outcome === 'dead',
  );
  assert.ok(mission);
  const report = sortieOf({ ...original, id: mission, team: [carried, original.team[1]!] });
  assert.ok(report);
  settles(report);
  settles(report);
  assert.equal(crew().memorial[0]!.id, id);
  const { storage } = board();
  const saved = storage.vessel!.items.filter(({ id }) => id === vest || id === helm);
  assert.equal(saved.length, 2);
  const recovered = saved.find((item) => item.id === vest)!;
  assert.equal(recovered.plus, 1);
  assert.equal(recovered.locked, true);
  assert.ok(saved.some((item) => item.id === helm));
  assert.equal(storage['armor-' + id], undefined);
  assert.equal(storage['headgear-' + id], undefined);
});

test('rejecting a pack split at capacity cannot consume a supply or advance its serial', () => {
  const { board, gear, crew } = aboard(2, (roster) => {
    roster.goods = Array.from({ length: storageLimit - 2 }, (_none, index) => ({
      id: 'i' + (index + 1).toString(36),
      kind: 'frag',
      count: index === 0 ? 7 : 1,
      tier: 0,
      where: 'vessel',
      x: index % 10,
      y: Math.floor(index / 10),
    }));
    roster.itemSerial = roster.goods.length;
  });
  const { gearUsed, crew: people } = board();
  assert.equal(gearUsed, storageLimit);
  const id = people[0]!.id;
  const cargo = { from: 'vessel', to: id, x: 0, y: 0, action: 'move', turned: false } as const;
  const before = crew();
  assert.throws(() => gear({ id, cargo: { ...cargo, item: 'i1' } }), /Gear full/);
  assert.deepEqual(crew(), before);
  gear({ id, cargo: { ...cargo, item: 'i2' } });
  assert.equal(board().storage[id]!.items[0]!.id, 'i2');
  gear({ id, cargo: { ...cargo, item: 'i1' } });
  assert.equal(board().storage[id]!.items[0]!.count, 3);
  assert.equal(board().gearUsed, storageLimit);
  assert.equal(crew().itemSerial, before.itemSerial);
});
