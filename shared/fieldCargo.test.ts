import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type CargoGrid, type CargoMove, type CargoOrder, salvage } from './cargo.ts';
import { findsAt } from './missionPay.ts';
import { packSize } from './crew/storage.ts';
import { flightCargo } from './crew/flightCargo.ts';
import { cargoCommand, fieldValue, recoveredStock } from './fieldCargo.ts';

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

test('the room deploys each pack intact, distinct firearms per commander and the authored salvage values', () => {
  const one = { seat: 0, person, pack, faction: 'Dorset' as const };
  const crew = [one, { ...one, seat: 1 }, one];
  const cargo = flightCargo(crew, 101, 4);
  assert.equal(cargo.packs.length, 3);
  assert.deepEqual(cargo.packs[0]!.items[0], { ...pack.items[0], width: 3, height: 2, yield: [6, 1, 0] });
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
    recoveredStock([supply, { ...supply, id: 'i1' }, { ...supply, id: 'field-scrap0-g1', kind: 'material', count: 8 }]),
    { medkit: 2, frag: 0, repairTool: 0, goods: [{ item: 'material', tier: 0, count: 8 }] },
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
