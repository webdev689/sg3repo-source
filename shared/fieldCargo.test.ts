import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldSkins, movingSkins } from './armory.ts';
import {
  type CargoGrid,
  type CargoMove,
  type CargoOrder,
  cargoTier,
  stackLimit,
  occupied,
  salvage,
  transferFit,
  validGrid,
} from './cargo.ts';
import { moveAndStack } from './stackMove.ts';
import { findsAt } from './missionPay.ts';
import { currencies, currencyStackLimit } from './loot.ts';
import { trinkets, scrap, parts, skins, salvage as trade } from './crew/cargo.ts';
import { packSize } from './crew/storage.ts';
import { flightCargo } from './crew/flightCargo.ts';
import { findOdds, rollFind } from './crew/weaponFind.ts';
import { cargoCommand, fieldValue, quickCargo, recoveredStock } from './fieldCargo.ts';

const person = { seed: 74, traits: [] };
const { width, height } = packSize(person);
const pack: CargoGrid = {
  width,
  height,
  items: [{ id: 'g1', kind: 'weapon', tier: 2, count: 1, variant: 6, x: 1, y: 0, locked: true }],
};
const source: CargoGrid = {
  width: 3,
  height: 2,
  items: [{ id: 'field-0-1', kind: 'alloy', tier: 0, count: 2, x: 0, y: 1 }],
};

test('an order identifies a single item on the correct pad and revision and never contains its value', () => {
  const view = { pad: 3, revision: 5, opened: 1, pack, source, index: 6 };
  const move: CargoMove = { item: 'field-0-1', from: 'source', to: 'pack', x: 3, y: 2, turned: true };
  const command = cargoCommand(view, { action: 'move', ...move });
  assert.equal(command, 3 * 2 ** 30 + 5 * 2 ** 17 + 2 ** 15 + 256 + 64 + 2 * 8 + 3);
  for (const change of [{ x: 8 }, { y: -1 }, { item: 'g1' }, { from: 'vessel' }, { to: 'vessel' }]) {
    assert.equal(cargoCommand(view, { action: 'move', ...move, ...change }), null);
  }
  assert.equal(cargoCommand(view, { action: 'rank', item: 'g1', from: 'pack' } as unknown as CargoOrder), null);
});

test('quick looting names only the active pad and revision, even if just a partial top-up fits', () => {
  const view = { pad: 3, revision: 8193, opened: 1, pack, source, index: 6 };
  const word = 3 * 2 ** 30 + 2 ** 17 + 2;
  assert.equal(quickCargo(view), word);
  assert.equal(quickCargo({ ...view, pad: 4 }), null);
  assert.equal(quickCargo({ ...view, revision: -1 }), null);
  assert.equal(quickCargo({ ...view, source: { ...source, items: [] } }), null);
  const full = {
    width: 2,
    height: 1,
    items: [{ ...source.items[0]!, y: 0, id: 'field-2', count: currencyStackLimit - 1 }],
  };
  assert.equal(quickCargo({ ...view, pack: full }), word);
  for (const change of [{ locked: true }, { tier: 1 }, { count: currencyStackLimit }])
    assert.equal(quickCargo({ ...view, pack: { ...full, items: [{ ...full.items[0]!, ...change }] } }), null);
});

test('the room deploys each pack intact, distinct firearms per commander and the authored salvage values', () => {
  const one = { seat: 0, person, pack, faction: 'Dorset' as const };
  const crew = [one, { ...one, seat: 1 }, one];
  const cargo = flightCargo(crew, 101, 4);
  assert.equal(cargo.packs.length, 3);
  assert.deepEqual(cargo.packs[0]!.items[0], { ...pack.items[0], width: 3, height: 2, yield: [3, 1, 0] });
  assert.equal(cargo.weapons.length, 8);
  assert.equal(new Set(cargo.weapons.map((one) => one.id)).size, 8);
  assert.equal(new Set(cargo.weapons.slice(0, 4).map((one) => one.variant)).size, 4);
  assert.deepEqual(cargo, flightCargo(crew, 101, 4));
  for (const gun of cargo.weapons) {
    assert.equal(gun.weapon?.perks.length, gun.tier);
    assert.deepEqual(gun.yield, salvage(gun));
  }
  assert.throws(() => flightCargo([{ ...one, pack: { ...pack, width: 12 } }], 101, 4));
  assert.deepEqual(fieldValue([...pack.items, ...source.items]), { credits: 0, alloy: 2, shards: 0, weapon: 0 });
});

test('the guns that lie for one commander are all different, on every mission and at every difficulty', () => {
  const crew = [0, 1].map((seat) => ({ seat, person: { ...person, seed: seat }, faction: 'Dorset' as const }));
  for (const level of findOdds.keys())
    for (let seed = 0; seed < 300; seed++) {
      const { weapons, perSeat } = flightCargo(crew, seed, level);
      for (const { seat } of crew) {
        const found = weapons.slice(seat * perSeat, (seat + 1) * perSeat).map(({ variant }) => variant);
        assert.equal(new Set(found).size, perSeat, `mission ${seed} at difficulty ${level}: ${found.join(' ')}`);
      }
    }
});

test('stale or impossible field moves do not encode and only fresh supplies count as recovered', () => {
  const view = { pad: 0, revision: 3, opened: 1, pack, source };
  const send = {
    action: 'move',
    from: 'source',
    to: 'pack',
    item: source.items[0]!.id,
    turned: false,
    x: 1,
    y: 0,
  } as const;
  assert.equal(cargoCommand(view, send), null);
  assert.equal(cargoCommand({ ...view, pad: 4 }, { ...send, y: 2 }), null);
  assert.equal(cargoCommand({ ...view, revision: -1 }, { ...send, y: 2 }), null);
  assert.equal(cargoCommand(view, { action: 'dismantle', from: 'pack', item: 'g1' }), null);
  const supply = { ...source.items[0]!, kind: 'medkit' as const };
  assert.deepEqual(
    recoveredStock([
      supply,
      { ...supply, id: 'i1' },
      { ...supply, id: 'field-0-2', kind: 'vortex' },
      { ...supply, id: 'field-scrap0-g1', kind: 'material', count: 8 },
    ]),
    { medkit: 2, frag: 0, inferno: 0, vortex: 2, repairTool: 0, goods: [{ item: 'material', tier: 0, count: 8 }] },
  );
});

test('an Isotope handgun breaks down only where a cell is free for its third material', () => {
  const gun = { id: 'g1', kind: 'weapon', variant: 8, tier: 4, count: 1, x: 0, y: 0 } as const;
  const frag = (id: string, x: number) => ({ id, kind: 'frag', tier: 0, count: 1, x, y: 1 }) as const;
  const ask = (items: CargoGrid['items']) =>
    cargoCommand(
      { pad: 0, revision: 4, opened: 1, pack: { width: 2, height: 2, items } },
      { action: 'dismantle', from: 'pack', item: 'g1' },
    );
  assert.equal(ask([gun, frag('f1', 0), frag('f2', 1)]), null);
  assert.equal(ask([gun, frag('f1', 0)]), (3 << 15) | (4 << 17));
  assert.notEqual(ask([{ ...gun, tier: 3 }, frag('f1', 0), frag('f2', 1)]), null, 'two materials lie where it lay');
});

test('malformed field actions never turn into a dismantle or change the placement bits', () => {
  const view = { pad: 0, revision: 4, opened: 1, pack, source };
  const item = { from: 'source', item: source.items[0]!.id };
  const encode = (data: unknown) => cargoCommand(view, data as CargoOrder);
  assert.equal(encode({ ...item, action: 'inspect' }), null);
  assert.equal(encode({ ...item, action: 'move', to: 'pack', x: 0, y: 2, turned: 2 }), null);
  assert.equal(encode(item), null);
  assert.notEqual(encode({ ...item, action: 'dismantle' }), null);
});

test('a full pack accepts matching currency in place and leaves every excess unit available', () => {
  const item = source.items[0]!;
  const take = { action: 'move', item: item.id, from: 'source', to: 'pack', x: 0, y: 0, turned: false } as const;
  for (const tier of [0, 1, 2, 3, 4]) {
    const cap = currencyStackLimit;
    const incoming = { ...item, tier, x: 0, y: 0 };
    assert.equal(stackLimit(incoming), cap);
    const inPack = { ...incoming, id: 'field-0-0', count: cap - 1, turned: true };
    const grids = {
      pack: { width: 1, height: 2, items: [inPack] },
      source: { width: 2, height: 1, items: [incoming] },
    };
    assert.equal(transferFit(grids.pack, incoming, 'pack'), inPack);
    assert.ok(cargoCommand({ pad: 0, opened: 1, revision: 1, ...grids }, take));
    const changed = moveAndStack(grids, take)!;
    assert.deepEqual(changed['pack']!.items, [{ ...inPack, count: cap }]);
    assert.deepEqual(changed['source']!.items, [{ ...incoming, count: 1 }]);
    assert.equal(occupied(changed['pack']!), 2);
    assert.equal(moveAndStack(changed, take), null);
    assert.equal(transferFit(changed['pack']!, incoming, 'pack'), null);
    for (const override of [{ tier: (tier + 1) % 5 }, { locked: true }, { kind: 'medkit' as const }]) {
      assert.equal(transferFit(grids.pack, { ...incoming, ...override }, 'pack'), null);
    }
  }
});

test('a named pile fills first, then other compatible stacks, before more cells are spent', () => {
  const stack = (id: string, count: number, x: number) => ({ id, kind: 'material', tier: 0, count, x, y: 0 }) as const;
  const input = {
    pack: { width: 3, height: 1, items: [stack('i1', 6, 0), stack('field-a', 9, 1)] },
    source: { width: 1, height: 1, items: [stack('field-b', 7, 0)] },
  };
  const take = { item: 'field-b', from: 'source', to: 'pack', x: 1, y: 0, turned: false };
  const changed = moveAndStack(input, take)!;
  assert.equal(changed['source']!.items.length, 0);
  assert.deepEqual(
    changed['pack']!.items.map(({ id, count, x }) => [id, count, x]),
    [
      ['i1', 10, 0],
      ['field-a', 10, 1],
      ['field-b', 2, 2],
    ],
  );
  assert.deepEqual(recoveredStock(changed['pack']!.items).goods, [{ item: 'material', tier: 0, count: 16 }]);
  assert.ok(validGrid(changed['pack']!));
  const manual = moveAndStack(input, { ...take, from: 'pack', item: 'field-a', x: 0 })!;
  assert.deepEqual(manual['pack']!.items, [{ ...stack('i1', 10, 0), found: 4 }, stack('field-a', 5, 1)]);
  assert.deepEqual(
    input.pack.items.map(({ count }) => count),
    [6, 9],
  );
});

test('a merge within the pack tops up other matching piles and counts each recovered unit once', () => {
  const stack = (id: string, count: number, x: number) => ({ id, kind: 'frag', tier: 0, count, x, y: 0 }) as const;
  const locked = { ...stack('i1', 1, 0), locked: true };
  const graded = { ...stack('field-1', 1, 1), tier: 1 };
  const items = [locked, graded, stack('field-a', 2, 2), stack('i2', 1, 3), stack('field-b', 2, 4)];
  const view = { pad: 0, revision: 0, opened: 0, pack: { width: 5, height: 1, items } };
  const merge = { item: 'field-a', from: 'pack', to: 'pack', x: 4, y: 0, turned: false };
  assert.ok(validGrid(view.pack));
  assert.equal(cargoCommand(view, { action: 'move', ...merge }), 2 ** 15 + 2 * 512 + 4);
  const after = moveAndStack({ pack: view.pack }, merge)!['pack']!;
  assert.ok(validGrid(after));
  assert.deepEqual(after.items, [locked, graded, { ...stack('i2', 2, 3), found: 1 }, stack('field-b', 3, 4)]);
  assert.equal(recoveredStock(after.items).frag, 5);
  assert.deepEqual(recoveredStock(after.items), recoveredStock(items));
});

test('the mission room receives the displayed material limits without regrading workshop serials', () => {
  const manifest = flightCargo([{ seat: 0, person, faction: 'Dorset' }], 42, 3);
  const stock = new Map(manifest.supplies.map((slot) => [slot.kind, slot]));
  for (const [kind, grade, limit] of [
    ['credits', 0, currencyStackLimit],
    ['shards', 0, currencyStackLimit],
    ['alloy', 0, currencyStackLimit],
    ['medkit', 0, 3],
    ['material', 0, 10],
    ['highGrade', 3, 3],
    ['anomalous', 4, 2],
  ] as const) {
    const item = stock.get(kind)!;
    assert.deepEqual([item.tier, cargoTier(item), item.limit], [0, grade, limit]);
  }
  for (const kind of ['frag', 'inferno', 'vortex', 'repairTool'] as const)
    assert.equal(stock.get(kind)!.limit, kind === 'repairTool' ? 1 : 3);
  const over = { ...pack, items: [{ id: 'i5', kind: 'anomalous', tier: 0, count: 3, x: 0, y: 0 } as const] };
  assert.throws(() => flightCargo([{ seat: 0, person, faction: 'Dorset', pack: over }], 42, 3), /Invalid field pack/);
});

test('a legacy supply stack must fit in its material cell before a field breakdown', () => {
  const order = { action: 'dismantle', from: 'pack', item: 'i1' } as const;
  for (const kind of ['frag', 'medkit', 'repairTool'] as const) {
    for (const count of [10, 11, 65535]) {
      const items = [{ id: 'i1', kind, tier: 0, x: 0, y: 0, count }];
      const word = cargoCommand({ pad: 0, revision: 0, opened: 0, pack: { width, height, items } }, order);
      assert.equal(word !== null, count === 10);
    }
  }
});

test('four seats have distinct loose cargo and the vault and hidden tray stock on every difficulty', () => {
  const crew = [0, 1, 2, 3].map((seat) => ({ seat, person, faction: 'Dorset' as const }));
  for (let level = 0; level < 5; level++) {
    const { lots, supplies } = flightCargo(crew, 71, level);
    assert.equal(lots.length, 4);
    const serials = new Set<string>();
    for (const [seat, stock] of lots.entries()) {
      assert.equal(stock.alloy.length, findsAt(level).alloy);
      assert.equal(stock.shards.length, 1);
      for (const item of [...stock.alloy, ...stock.shards, ...stock.weapon].flat()) {
        assert.ok(item.id.startsWith('field-l' + seat + '-'));
        assert.ok(!serials.has(item.id));
        serials.add(item.id);
      }
    }
    for (const key of ['coil', 'lens', 'prism', 'regulator', 'highGrade', 'archive', 'relic']) {
      const blanks = supplies.filter((item) => item.kind === key);
      assert.equal(blanks.length, 1);
      assert.deepEqual(blanks[0]!.yield, [0, 0, 0]);
    }
  }
});

test('every fungible find fills matching stacks on pickup and manual transfer without changing its grade or lock', () => {
  for (const kind of [
    ...currencies,
    ...trade,
    ...trinkets,
    ...scrap,
    ...parts,
    ...skins,
    'medkit',
    'frag',
    'inferno',
    'vortex',
    'repairTool',
    'material',
    'highGrade',
    'anomalous',
  ] as const) {
    const tier = kind === 'medkit' || kind === 'grip' ? 2 : 0;
    const incoming = { id: 'field-new', kind, tier, count: 1, x: 0, y: 0 } as const;
    const initial = currencies.some((key) => kind === key) ? 4_000_000_000 : 1;
    const held = { ...incoming, id: 'field-old', count: initial };
    const full = { width: 3, height: 2, items: [held] };
    const origin = { width: 3, height: 2, items: [incoming] };
    const order = { action: 'move', from: 'source', to: 'pack', item: incoming.id, x: 0, y: 0, turned: false } as const;
    const grids = { pack: full, source: origin };
    if (stackLimit(incoming) === 1) {
      assert.equal(cargoCommand({ ...grids, revision: 0, opened: 1, pad: 0 }, order), null, kind);
      assert.equal(moveAndStack(grids, order), null, kind);
      continue;
    }
    assert.ok(cargoCommand({ ...grids, revision: 0, opened: 1, pad: 0 }, order), kind);
    const added = moveAndStack(grids, order)!;
    assert.deepEqual(added['pack']!.items, [{ ...held, count: initial + 1 }], kind);
    assert.equal(added['source']!.items.length, 0);
    assert.ok(validGrid(added['pack']!));
    for (const apart of [{ locked: true }, { tier: tier + 1 }])
      assert.equal(moveAndStack({ ...grids, source: { ...origin, items: [{ ...incoming, ...apart }] } }, order), null);
    assert.equal(moveAndStack({ pack: origin, source: full }, { ...order, from: 'pack', to: 'source' }), null);
    const idle = { width: 4, height: 2, items: [held, { ...incoming, x: 2 }] };
    assert.deepEqual(moveAndStack({ pack: idle }, { ...order, from: 'pack' })!['pack']!.items, added['pack']!.items);
    assert.equal(
      moveAndStack(
        { pack: { ...idle, items: [held, { ...incoming, x: 2, id: 'i1' }] } },
        { ...order, item: 'i1', from: 'pack' },
      ),
      null,
    );
  }
});

test('currency limits do not widen guns, stock, dimensions or the encoded move', () => {
  for (const kind of currencies) {
    const item = { ...source.items[0]!, kind, count: currencyStackLimit };
    for (const count of [65536, 2 ** 31, currencyStackLimit])
      assert.ok(validGrid({ ...source, items: [{ ...item, count }] }));
    for (const count of [0, NaN, 1.2, currencyStackLimit + 1])
      assert.ok(!validGrid({ ...source, items: [{ ...item, count }] }));
    assert.ok(!validGrid({ ...source, items: [{ ...item, kind: 'wire', count: 65536 }] }));
    assert.ok(!validGrid({ ...source, items: [{ ...item, kind: 'frag', count: 65536 }] }));
  }
  assert.ok(!validGrid({ ...pack, items: [{ ...pack.items[0]!, count: 2 }] }));
  for (const [tier, cap] of [10, 8, 5, 3, 2].entries()) assert.equal(stackLimit({ kind: 'material', tier }), cap);
});

test('each commander gets four independent container weapon records at ordinary case odds and no AI deck', () => {
  const lead = { seat: 0, person, faction: 'Dorset' as const };
  const team = [lead, { ...lead, seat: 1 }, lead, lead];
  for (const level of findOdds.keys()) {
    const full = flightCargo(team, 424, level);
    const solo = flightCargo([lead], 424, level);
    assert.equal(full.containerGuns.length, 8);
    assert.deepEqual(full.containerGuns.slice(0, 4), solo.containerGuns);
    const serials = new Set(full.weapons.map(({ id }) => id));
    for (const gun of full.containerGuns) {
      const crew = { seed: 424, commander: String(person.seed), faction: lead.faction };
      const expected = rollFind(crew, gun.id, level);
      assert.deepEqual(gun.weapon, expected.weapon);
      assert.equal(gun.tier, expected.tier);
      assert.equal(gun.variant, expected.variant);
      assert.ok(!serials.has(gun.id));
      serials.add(gun.id);
      assert.equal(gun.weapon.id, gun.id);
      assert.deepEqual(gun.yield, salvage(gun));
      assert.equal(gun.weapon.perks.length, gun.tier);
    }
    for (const kind of parts) {
      const blanks = full.supplies.filter((x) => x.kind === kind);
      assert.deepEqual(
        blanks.map((x) => x.tier),
        [0, 1, 2, 3, 4],
      );
      assert.deepEqual(
        blanks.map((x) => x.yield[0]),
        [1, 1, 2, 2, 3],
      );
    }
    for (const kind of [...scrap, ...trinkets, ...fieldSkins])
      assert.ok(full.supplies.some((slot) => slot.kind === kind));
    for (const kind of movingSkins) assert.ok(!full.supplies.some((slot) => slot.kind === kind));
  }
});
