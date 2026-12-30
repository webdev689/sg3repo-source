import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archetypesFor, isWeaponTuning, weaponStats } from '../armory.ts';
import {
  addCargo,
  countCargo,
  gridSize,
  hardware,
  materials,
  parts,
  salvage,
  trinkets,
  scrap,
  skins,
  STACK_MOST,
  vessel,
  vesselEntries,
} from './cargo.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { gearDesk } from './gearDesk.ts';
import { gunRecord } from './marketWeapon.ts';
import { going, muster } from './muster.ts';
import { newRoster, pledge } from './recruitRoster.ts';
import { recruitFile } from './recruitSave.ts';
import { compatible, recruitKit, tuningOf } from './weaponKit.ts';
import { awardGun, upgradePlan, yieldFor, type WorkshopAction } from './workshop.ts';

const alias = 'Kestrel',
  now = 1_780_000_000_000,
  owner = { alias, survivor: { seed: 73, kills: 2, points: 17 } };
function fixture() {
  const saved = new Map<string, string>();
  const open = () => ({
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, value: string) => void saved.set(k, value),
  });
  const crew = pledge(newRoster(alias), 'Jovian', Math.floor(now / 86400000), now, owner.survivor);
  const gun = crew.guns[0]!.id,
    pack = crew.soldiers[0]!.id;
  const spare = awardGun(crew, 4, 4, 'spare', 'Recovered in the field.', 'burst');
  const weapon = crew.guns.at(-1)!;
  Object.assign(weapon, { level: 19, xp: 1000 });
  for (const item of parts) for (let tier = 0; tier <= 4; tier++) addCargo(crew, item, tier, 1);
  addCargo(crew, 'dusk', 0, 1);
  addCargo(crew, 'material', 0, 10);
  addCargo(crew, 'highGrade', 0, 4);
  addCargo(crew, 'anomalous', 0, 110);
  recruitFile(open, alias).write(crew);
  const get = () => recruitFile(open, alias).crew!;
  const board = () => gearDesk(open, alias)!;
  const order = (action: WorkshopAction) =>
    orderOf({ desk: 'workshop', order: { ...action, revision: board().revision } })!;
  const act = (action: WorkshopAction) => runOrder(open, owner, order(action), now);
  return { open, saved, get, board, order, act, gun, spare, pack };
}

test('every mount swaps without destroying its existing grade, applies to the issued serial and resists replay', () => {
  const { open, act, get, gun, spare, order, pack } = fixture();
  const stale = order({ kind: 'fit', gun, item: 'dot', tier: 2 });
  act({ kind: 'fit', gun, item: 'dot', tier: 2 });
  assert.throws(() => runOrder(open, owner, stale, now), /changed/);
  act({ kind: 'fit', gun, item: 'optic', tier: 4 });
  assert.equal(countCargo(get(), 'dot', 2), 1);
  assert.equal(countCargo(get(), 'optic', 4), 0);
  const deployed = going(muster(open, alias, now)!, [pack])[0]!;
  assert.equal(deployed.gun.sight, 2);
  assert.deepEqual(deployed.gun.tuning, { range: 18 });
  const before = get();
  assert.throws(() => act({ kind: 'fit', gun, item: 'scope', tier: 3 }), /snipers/);
  assert.throws(() => act({ kind: 'fit', gun: spare, item: 'optic', tier: 4 }), /Not enough/);
  assert.deepEqual(get(), before);
  act({ kind: 'remove', gun, slot: 'sight' });
  assert.equal(countCargo(get(), 'optic', 4), 1);
  assert.equal(going(muster(open, alias, now)!, [pack])[0]!.gun.sight, 0);
  act({ kind: 'fit', gun: spare, item: 'scope', tier: 4 });
  assert.deepEqual(get().guns.at(-1)!['attachments'], { sight: { item: 'scope', tier: 4 } });
});

test('all 15 family and cadence combinations preserve the attachment and tuning limits at +10', () => {
  const { get } = fixture();
  const gun = get().guns[1]!;
  for (let variant = 0; variant < 10; variant += 2) {
    for (const archetype of archetypesFor(variant)) {
      for (const item of parts) {
        let previous = 0;
        for (let tier = 0; tier <= 4; tier++) {
          const [, slot, key] = hardware[item];
          const copy = gunRecord({
            ...gun,
            type: variant,
            archetype,
            attachments: { [slot]: { item, tier } },
            level: 20,
            xp: 0,
            plus: 10,
            upgrades: { damage: 5, mag: 5 },
          });
          if (!compatible(variant, item)) {
            assert.equal(copy, undefined);
            continue;
          }
          const tuning = tuningOf(copy!);
          assert.ok(isWeaponTuning(tuning));
          const stats = weaponStats(variant, archetype, tuning);
          assert.ok(stats.damage > weaponStats(variant, archetype).damage);
          assert.ok(tuning[key]! > previous);
          previous = tuning[key]!;
        }
      }
    }
  }
});

test('upgrade spends the correct material, requires a full bar and never drops rank on a failed attempt', () => {
  const { act, get, spare, gun, open } = fixture();
  assert.throws(() => act({ kind: 'upgrade', gun }), /not ready/);
  assert.throws(() => act({ kind: 'push', gun }), /not ready/);
  const file = recruitFile(open, alias);
  file.crew!.guns[0]!['xp'] = 1300;
  file.write(file.crew!);
  act({ kind: 'upgrade', gun });
  assert.equal(countCargo(get(), 'material'), 2);
  assert.equal(get().guns[0]!['xp'], 300, 'what went past the bar is kept');
  assert.equal(get().guns[0]!['level'], 2);
  act({ kind: 'upgrade', gun: spare });
  assert.equal(countCargo(get(), 'highGrade'), 0);
  const copy = () => gunRecord(get().guns[1]!)!;
  assert.equal(copy().level, 20);
  let n = 0;
  while ((copy().plus ?? 0) < 10) {
    const plan = upgradePlan(copy())!,
      old = copy(),
      stock = countCargo(get(), 'anomalous');
    assert.ok(++n <= 50);
    act({ kind: 'push', gun: spare });
    assert.equal(countCargo(get(), 'anomalous'), stock - plan.cost);
    if (copy().failures) {
      assert.equal(copy().plus, old.plus);
      assert.ok(upgradePlan(copy())!.chance > plan.chance);
    } else assert.equal(copy().plus, (old.plus ?? 0) + 1);
  }
  assert.equal(upgradePlan(copy()), null);
  assert.throws(() => act({ kind: 'push', gun: spare }), /not ready/);
});
test('skins are consumed once, assigned weapons stay intact and dismantling returns every installed part', () => {
  const { get, act, spare, gun } = fixture();
  act({ kind: 'skin', gun: spare, skin: 'dusk' });
  assert.equal(countCargo(get(), 'dusk'), 0);
  assert.throws(() => act({ kind: 'skin', gun, skin: 'dusk' }));
  assert.throws(() => act({ kind: 'dismantle', gun }), /another weapon/);
  act({ kind: 'fit', gun: spare, item: 'extended', tier: 4 });
  act({ kind: 'dismantle', gun: spare });
  assert.equal(countCargo(get(), 'extended', 4), 1);
  assert.equal(countCargo(get(), 'anomalous'), 111);
  assert.equal(countCargo(get(), 'highGrade'), 6);
  assert.equal(countCargo(get(), 'material'), 15);
  assert.equal(get().guns.length, 1);
  assert.throws(() => act({ kind: 'dismantle', gun: spare }));
  assert.ok(yieldFor(0).length < yieldFor(4).length);
});
test('pack moves and stack merges are committed once, with no foreign, equipped or repeated holds', () => {
  const { open, get, act, pack } = fixture();
  const source = { hold: vessel, cell: 0 };
  const before = get();
  for (const to of ['outsider', 'equipped-' + pack, vessel])
    assert.throws(() => act({ kind: 'move', from: source, to }));
  assert.throws(() => act({ kind: 'move', from: { hold: vessel, cell: 63 }, to: pack }));
  assert.deepEqual(get(), before);
  act({ kind: 'move', from: source, to: pack });
  assert.equal(countCargo(get(), 'grip'), 0);
  const file = recruitFile(open, alias);
  addCargo(file.crew!, 'grip', 0, 2);
  file.write(file.crew!);
  act({ kind: 'move', from: { hold: pack, cell: 0 }, to: vessel });
  assert.equal(countCargo(get(), 'grip'), 3);
  const invalid = get();
  invalid.goods!.push({ ...invalid.goods![0]! });
  assert.throws(() => recruitFile(open, alias).write(invalid));
});
test('crew order parser rejects impossible rarities, non-parts, invalid slots and fake actions', () => {
  for (const bad of [
    { kind: 'fit', item: 'glacier', tier: 0 },
    { kind: 'fit', item: 'laser', tier: 5 },
    { kind: 'fit', item: 'dot', tier: 1.1 },
    { kind: 'remove', slot: 'constructor' },
    { kind: 'skin', skin: '__proto__' },
    { kind: 'push', gun: 'bad' },
    { kind: 'award' },
  ])
    assert.equal(orderOf({ desk: 'workshop', order: { gun: 'g1', revision: '1', ...bad } }), null);
  const grades = new Set(),
    pieces = new Set();
  for (let i = 0; i < 2500; i++) {
    const kit = recruitKit(i, 0, 'Crimson');
    grades.add(kit.rarity);
    pieces.add(Object.keys(kit.attachments).length);
    assert.ok(gunRecord({ id: 'g1', history: [], type: 0, f: 'Crimson', ...kit, upgrades: {}, level: 1, xp: 0 }));
  }
  assert.equal(grades.size, 5);
  assert.equal(pieces.size, 4);
});

test('split, combine and return a stack exactly once without overwriting a different item', () => {
  const { get, board, open, order, act, pack } = fixture();
  const stack = (hold: string, item: string) =>
    board().cargo.find((entry) => entry.hold === hold && entry.item === item)!;
  const address = (item: string, hold = vessel) => ({ hold, cell: stack(hold, item).cell });
  const from = address('material'),
    to = pack;
  const partial = order({ kind: 'move', from, to, units: 3 });
  runOrder(open, owner, partial, now);
  assert.throws(() => runOrder(open, owner, partial, now), /changed/);
  assert.equal(countCargo(get(), 'material'), 7);
  act({ kind: 'move', from: address('highGrade'), to });
  const before = get();
  assert.throws(() => act({ kind: 'move', from, to, units: 8 }), /quantity/);
  assert.deepEqual(get(), before);
  act({ kind: 'move', from, to, units: 2 });
  assert.equal(countCargo(get(), 'material'), 5);
  assert.equal(stack(pack, 'material').count, 5);
  assert.equal(stack(pack, 'highGrade').count, 4);
  act({ kind: 'move', from: address('material', pack), to: vessel });
  assert.equal(countCargo(get(), 'material'), 10);
  for (const units of [0, -1, 1.5, NaN, Infinity, 2 ** 53, '2', null]) {
    assert.equal(orderOf({ desk: 'workshop', order: { kind: 'move', revision: '1', from, to, units } }), null);
  }
});

test('locked goods are kept from fitting, finishing and upgrading, which say what to unlock, and are shown apart', () => {
  const { act, get, board, open, gun, spare } = fixture();
  const lock = (kind: string, locked = true) => {
    const file = recruitFile(open, alias);
    for (const stack of file.crew!.goods!) if (stack.kind === kind && !stack.tier) stack.locked = locked;
    file.crew!.guns[0]!['xp'] = 1000;
    file.write(file.crew!);
  };
  const stacks = (item: string) =>
    board().cargo.flatMap((stack) => (stack.item === item && !stack.tier ? [[stack.count, !!stack.locked]] : []));
  for (const kind of ['grip', 'dusk', 'material', 'highGrade']) lock(kind);
  const before = get();
  assert.throws(() => act({ kind: 'fit', gun, item: 'grip', tier: 0 }), /^Error: Unlock your Grip in storage first\.$/);
  assert.throws(() => act({ kind: 'skin', gun, skin: 'dusk' }), /Unlock your Dusk/);
  assert.throws(() => act({ kind: 'upgrade', gun }), /Unlock your Materials/);
  assert.throws(() => act({ kind: 'upgrade', gun: spare }), /Unlock your High Grade Materials/);
  assert.deepEqual(get(), before);
  // What comes aboard since lies beside the locked stack, and is what the bench uses.
  const file = recruitFile(open, alias);
  addCargo(file.crew!, 'material', 0, 9);
  file.write(file.crew!);
  assert.deepEqual(stacks('material'), [
    [9, false],
    [10, true],
  ]);
  act({ kind: 'upgrade', gun });
  assert.deepEqual(stacks('material'), [
    [1, false],
    [10, true],
  ]);
  lock('material');
  assert.throws(() => act({ kind: 'upgrade', gun }), /Unlock your Materials/);
  lock('material', false);
  act({ kind: 'upgrade', gun });
  assert.equal(countCargo(get(), 'material'), 3);
});

test('a maxed sniper carries all three mounted bonuses, its active traits and its finish through a serial swap', () => {
  const { open, act, get, board, gun, spare, pack } = fixture();
  const before = board().guns.find((copy) => copy.id === spare)!.weapon!;
  assert.equal(before.perks.filter((one) => one.active).length, 3, 'full XP still requires a level claim');
  assert.equal(before.perks[3]!.remaining, 0);
  act({ kind: 'upgrade', gun: spare });
  act({ kind: 'skin', gun: spare, skin: 'dusk' });
  for (const item of ['laser', 'dot', 'extended'] as const) act({ kind: 'fit', gun: spare, item, tier: 4 });
  const file = recruitFile(open, alias);
  Object.assign(
    file.crew!.guns.find((copy) => copy.id === spare)!,
    { plus: 10, upgrades: { damage: 5, mag: 5 } },
  );
  file.write(file.crew!);
  const equip = (id: string) => gearDesk(open, alias, { revision: board().revision, id: pack, gun: id });
  const deployed = () => going(muster(open, alias, now)!, [pack])[0]!;
  equip(spare);
  const carried = deployed();
  assert.equal(carried.held, spare);
  assert.deepEqual(carried.gun, {
    foundry: 'Jovian',
    variant: 5,
    archetype: 'burst',
    sight: 1,
    under: 'laser',
    feed: 'extended',
    skin: 'dusk',
    tuning: { damage: 69, spread: 37, mag: 77, capacity: 30 },
    perks: before.perks.map((one) => one.name),
  });
  assert.ok(isWeaponTuning(carried.gun.tuning));
  equip(gun);
  assert.deepEqual(deployed().gun, { foundry: 'Jovian', variant: 0, sight: 0, tuning: {} });
  equip(spare);
  assert.deepEqual(deployed().gun, carried.gun);
  for (const item of ['grip', 'scope', 'light'] as const) act({ kind: 'fit', gun: spare, item, tier: 4 });
  assert.deepEqual(deployed().gun.tuning, { damage: 69, mag: 25, recoil: 30, range: 30, reload: 30 });
  assert.equal(deployed().gun.sight, 3);
  assert.equal(deployed().gun.under, 'grip');
  assert.equal(deployed().gun.feed, 'light');
  for (const item of ['laser', 'dot', 'extended'] as const) assert.equal(countCargo(get(), item, 4), 1);
  act({ kind: 'fit', gun: spare, item: 'optic', tier: 4 });
  assert.equal(deployed().gun.sight, 2);
  assert.equal(deployed().gun.tuning?.range, 18);
  assert.equal(countCargo(get(), 'scope', 4), 1);
});

test('the last locked stack is reachable even with every grade and lock state present', () => {
  const { open, get, act, board, pack, order } = fixture();
  const crew = get();
  crew.goods = [];
  for (const locked of [false, true]) {
    for (const part of parts) for (let tier = 0; tier <= 4; tier++) addCargo(crew, part, tier, 1, locked);
    for (const item of [...skins, ...materials, ...salvage, ...trinkets, ...scrap]) addCargo(crew, item, 0, 1, locked);
  }
  recruitFile(open, alias).write(crew);
  const all = board().cargo.filter((one) => one.hold === vessel);
  assert.equal(all.length, vesselEntries);
  assert.equal(gridSize(vessel, all.length), 144);
  const last = all.at(-1)!;
  assert.equal(last.cell, vesselEntries - 1);
  assert.equal(last.locked, true);
  act({ kind: 'move', from: { hold: vessel, cell: last.cell }, to: pack });
  const moved = board().cargo.find((one) => one.hold === pack)!;
  assert.equal(moved.item, last.item);
  assert.equal(moved.locked, true);
  assert.ok(!order({ kind: 'move', from: { hold: vessel, cell: vesselEntries }, to: pack }));
});

test('returned fittings and dismantled weapons open a new stack past full vessel cells', () => {
  const { open, get, act, spare } = fixture();
  act({ kind: 'fit', gun: spare, item: 'dot', tier: 2 });
  const crew = get();
  addCargo(crew, 'dot', 2, STACK_MOST);
  addCargo(crew, 'material', 0, STACK_MOST - 10);
  recruitFile(open, alias).write(crew);
  act({ kind: 'remove', gun: spare, slot: 'sight' });
  assert.equal(countCargo(get(), 'dot', 2), STACK_MOST + 1);
  act({ kind: 'dismantle', gun: spare });
  assert.equal(countCargo(get(), 'material'), STACK_MOST + 5);
  assert.ok(get().goods!.every((slot) => slot.count > 0 && slot.count <= STACK_MOST));
});
