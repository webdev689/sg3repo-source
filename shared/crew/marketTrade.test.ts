import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCargo, countCargo, itemName, materials, salvage, trinkets, scrap, STACK_MOST } from './cargo.ts';
import { enlist } from './crewForTests.ts';
import { marketKey, type MarketId } from './market.ts';
import { marketDesk, type MarketOrder } from './marketDesk.ts';
import { marketDay } from './marketLimits.ts';
import { newRoster, storeGun, type Roster } from './recruitRoster.ts';
import { GUNS_MOST } from './weaponFind.ts';
import { crewKeys } from './starfarer.ts';
import { issueOf, suppliesOf } from './supplies.ts';

const commander = 'Scout';
function setup() {
  const key = crewKeys(commander).primary;
  const initial = { ...newRoster(commander), credits: 20000, shards: 100 };
  const data = new Map([[key, JSON.stringify(initial)]]);
  const open = () => ({
    getItem: (id: string) => data.get(id) ?? null,
    setItem: (id: string, value: string) => {
      data.set(id, value);
    },
  });
  enlist(open, commander, 'Jovian', 0);
  const saved = () => JSON.parse(data.get(key)!) as Roster;
  function arrange(change: (crew: Roster) => void) {
    const crew = saved();
    change(crew);
    data.set(key, JSON.stringify(crew));
  }
  const shop = (id: MarketId, time = 0, order?: MarketOrder) => marketDesk(open, commander, id, time, order);
  const buy = (id: MarketId, key: string, time = 0) => shop(id, time, { key, revision: shop(id, time).revision });
  return { saved, arrange, shop, buy };
}

test('the Market case and sling extend the best permanent supplies, even when bought first', () => {
  const { buy, saved, shop } = setup();
  buy('convenience', 'reserve/case');
  buy('convenience', 'reserve/sling');
  assert.deepEqual(issueOf(suppliesOf(saved().market)), { frags: 3, patches: 4 });
  const rack = shop('convenience').items;
  assert.equal(rack.find(({ item }) => item.kind === 'throwable')!.held, 5);
  buy('convenience', 'utility/medkit/2');
  buy('convenience', 'throwable/Frag');
  assert.deepEqual(issueOf(suppliesOf(saved().market)), { frags: 5, patches: 4 });
  assert.throws(() => buy('convenience', 'reserve/case'), /owned/);
});

test('Black Market sells the exact inspected serial roll, attachment grade and single-use finish', () => {
  const { saved, buy, shop } = setup();
  const board = shop('black');
  const gun = board.items.find(({ item }) => item.kind === 'weapon')!;
  const part = board.items.find(({ item }) => item.kind === 'part')!;
  const skin = board.items.find(({ item }) => item.kind === 'skin')!;
  assert.ok(gun.item.kind === 'weapon' && gun.item.roll && gun.weapon);
  assert.ok(part.item.kind === 'part' && skin.item.kind === 'skin');
  const key = marketKey(gun.item);
  const bought = buy('black', key);
  assert.equal(bought.items.find(({ item }) => marketKey(item) === key)!.remaining, 0);
  assert.throws(() => buy('black', key), /Sold out/);
  assert.throws(() => shop('black', marketDay, { key, revision: board.revision }), /changed/);
  const issued = saved().guns[0]!;
  assert.equal(issued.type, gun.item.variant);
  assert.equal(issued.purchased, true);
  assert.equal(issued.f, 'Jovian');
  assert.equal(issued.rarity, gun.item.roll.tier);
  assert.equal(issued.archetype, gun.item.roll.archetype);
  assert.deepEqual(
    issued.perks,
    gun.weapon.perks.map(({ name }) => name),
  );
  assert.equal(saved().market!.weapons.length, 0);
  buy('black', marketKey(part.item));
  buy('black', marketKey(skin.item));
  assert.equal(countCargo(saved(), part.item.id, part.item.tier), 1);
  assert.equal(countCargo(saved(), skin.item.id, 0), 1);
  assert.equal(saved().credits, board.credits - gun.price - part.price);
  assert.equal(saved().shards, board.shards - skin.price);
  assert.throws(() => buy('black', marketKey(skin.item), marketDay), /available/);
  assert.equal(shop('black', marketDay).items[0]!.remaining, 1);
});

test('Black Market purchases reserve space for paid legacy handguns before spending funds or claiming stock', () => {
  const { saved, shop, arrange, buy } = setup();
  buy('convenience', 'reserve/sling');
  arrange((crew) => {
    while (crew.guns.length < GUNS_MOST - 1) storeGun(crew, 4, 'Spare.');
    crew.market!.weapons.push({ foundry: 'Jovian', variant: 9 });
  });
  const before = saved();
  assert.equal(shop('black').armoryFull, true);
  for (const offer of shop('black').items.filter(({ item }) => item.kind === 'weapon')) {
    assert.equal(offer.owned, 0);
    assert.throws(() => buy('black', marketKey(offer.item)), /room in the armory/);
    assert.deepEqual(saved(), before);
  }
  assert.equal(shop('tailor').armoryFull, undefined);
  buy('tailor', 'material/material');
  const after = saved();
  assert.equal(after.guns.length, GUNS_MOST);
  assert.equal(after.market!.weapons[0]!.gun, after.guns.at(-1)!.id);
  assert.equal(shop('black').items[0]!.remaining, 1);
  const full = shop('black');
  arrange((crew) => {
    crew.guns.shift();
  });
  const available = shop('black');
  assert.deepEqual(available.items, full.items);
  assert.equal(available.armoryFull, undefined);
  assert.notEqual(available.revision, full.revision);
  const key = marketKey(full.items[0]!.item);
  assert.throws(() => shop('black', 0, { key, revision: full.revision }), /changed/);
  assert.equal(buy('black', key).armoryFull, true);
});

test('Pawn sells limited lots, tracks each exchange separately and resets with the next UTC day', () => {
  const { saved, shop, buy, arrange } = setup();
  const initial = shop('tailor');
  assert.deepEqual(
    initial.items.slice(0, 3).map((row) => row.item.name),
    materials.map(itemName),
  );
  assert.throws(() => buy('tailor', 'exchange/highGrade'), /Not enough/);
  assert.deepEqual(saved().market, undefined);
  arrange((crew) => addCargo(crew, 'material', 0, 40));
  for (const key of [
    'material/material',
    'material/highGrade',
    'material/anomalous',
    'exchange/highGrade',
    'exchange/anomalous',
  ]) {
    const offer = initial.items.find((row) => marketKey(row.item) === key)!;
    for (let i = offer.remaining!; i > 0; i--) buy('tailor', key);
    assert.throws(() => buy('tailor', key), /Sold out/);
  }
  assert.deepEqual(
    materials.map((item) => countCargo(saved(), item)),
    [30, 3, 2],
  );
  assert.equal(saved().credits, initial.credits - 10 * 10 - 3 * 60 - 400);
  const prior = shop('tailor', marketDay - 1);
  assert.throws(() => shop('tailor', marketDay, { revision: prior.revision, key: 'material/material' }), /changed/);
  const today = buy('tailor', 'material/material', marketDay);
  assert.deepEqual(
    today.items.map((row) => row.remaining),
    [9, 3, 1, 4, 1],
  );
  assert.throws(() => buy('tailor', 'material/material', 0), /changed/);
  arrange((crew) => {
    crew.market!.trade!.counts['material'] = 11;
  });
  assert.throws(() => shop('tailor', marketDay), /unreadable/);
});

test('Pawn only buys vessel salvage. The amount and the Credits are bound to the current stack.', () => {
  const { saved, shop, buy, arrange } = setup();
  arrange((crew) => {
    addCargo(crew, 'material', 0, 2);
    addCargo(crew, 'dot', 4, 1);
    addCargo(crew, 'core', 0, 2);
    addCargo(crew, 'wire', 0, 3);
  });
  const before = shop('tailor');
  assert.equal(before.items.filter((row) => row.item.kind === 'sale').length, 2);
  for (const key of ['sale/material/0', 'sale/dot/4', 'sale/core/4', 'sale/core/0/9999'])
    assert.throws(() => buy('tailor', key), /available/);
  arrange((crew) => addCargo(crew, 'core', 0, 1));
  assert.throws(() => shop('tailor', 0, { revision: before.revision, key: 'sale/core/0' }), /changed/);
  const after = buy('tailor', 'sale/core/0');
  assert.equal(after.credits, before.credits + 300);
  assert.equal(after.shards, before.shards, 'no shop pays Shards');
  assert.equal(countCargo(saved(), 'core'), 0);
  assert.throws(() => buy('tailor', 'sale/core/0'), /available/);
  const wire = buy('tailor', 'sale/wire/0');
  assert.equal(wire.credits, after.credits + 15);
  assert.equal(wire.shards, after.shards);
  assert.equal(countCargo(saved(), 'material'), 2);
  assert.equal(countCargo(saved(), 'dot', 4), 1);
});

test('Pawn pays the listed price for every unlocked trade good and refuses scrap', () => {
  const { saved, shop, buy, arrange } = setup();
  const goods = [...salvage, ...trinkets];
  const prices = [5, 10, 15, 20, 30, 45, 70, 100, 1, 1, 1, 2, 2, 2, 3, 3, 12, 35];
  arrange((crew) => {
    for (const item of goods) {
      addCargo(crew, item, 0, 2);
      addCargo(crew, item, 0, 1, true);
    }
    for (const item of scrap) addCargo(crew, item, 0, 1);
  });
  const before = shop('tailor');
  assert.equal(before.items.filter(({ item }) => item.kind === 'sale').length, prices.length);
  let credits = before.credits;
  for (const [i, item] of goods.entries()) {
    const after = buy('tailor', 'sale/' + item + '/0');
    credits += prices[i]! * 2;
    assert.equal(after.credits, credits, item);
    assert.equal(countCargo(saved(), item), 1, 'the locked unit stays aboard');
  }
  const remaining = saved();
  for (const item of scrap) assert.throws(() => buy('tailor', 'sale/' + item + '/0'), /available/);
  assert.deepEqual(saved(), remaining);
});

test('Pawn offers, sells and trades only what is not locked, and says what to unlock', () => {
  const { saved, shop, buy, arrange } = setup();
  const lock = (locked: boolean) =>
    arrange((crew) => {
      for (const stack of crew.goods!) stack.locked = locked;
    });
  const offered = (key: string) => shop('tailor').items.find(({ item }) => marketKey(item) === key);
  arrange((crew) => {
    addCargo(crew, 'core', 0, 2);
    addCargo(crew, 'material', 0, 7);
  });
  lock(true);
  assert.equal(offered('sale/core/0'), undefined);
  assert.throws(() => buy('tailor', 'sale/core/0'), /available/);
  assert.deepEqual([offered('exchange/highGrade')!.held, offered('exchange/highGrade')!.locked], [0, 7]);
  const before = saved();
  assert.throws(() => buy('tailor', 'exchange/highGrade'), /^Error: Unlock your Materials in storage first\.$/);
  assert.deepEqual(saved(), before);
  arrange((crew) => addCargo(crew, 'core', 0, 1));
  assert.equal(offered('sale/core/0')!.held, 1);
  buy('tailor', 'sale/core/0');
  assert.equal(countCargo(saved(), 'core'), 2, 'the locked ones are still there');
  assert.equal(offered('material/material')!.held, 7, 'a purchase adds to all there is aboard');
  buy('tailor', 'material/material');
  assert.deepEqual([offered('exchange/highGrade')!.held, offered('exchange/highGrade')!.locked], [1, 7]);
  lock(false);
  assert.deepEqual([offered('exchange/highGrade')!.held, offered('exchange/highGrade')!.locked], [8, undefined]);
  buy('tailor', 'exchange/highGrade');
  assert.deepEqual([countCargo(saved(), 'material'), countCargo(saved(), 'highGrade')], [3, 1]);
});

test('failed purchases and sales preserve stock, balances, and inventories', () => {
  const { saved, buy, arrange } = setup();
  arrange((crew) => {
    addCargo(crew, 'material', 0, STACK_MOST);
    addCargo(crew, 'wire', 0, 1);
    crew.credits = Number.MAX_SAFE_INTEGER;
  });
  const prior = saved();
  assert.throws(() => buy('tailor', 'sale/wire/0'), /full/);
  assert.throws(() => buy('tailor', 'material/material'), /limit/);
  assert.deepEqual(saved(), prior);
});

test('Pawn sells multiple full cells in one sale and leaves the locked remainder alone', () => {
  const { saved, buy, arrange } = setup();
  arrange((crew) => {
    crew.itemSerial = 3;
    crew.goods = [
      { id: 'i1', kind: 'wire', tier: 0, count: STACK_MOST },
      { id: 'i2', kind: 'wire', tier: 0, count: STACK_MOST },
      { id: 'i3', kind: 'wire', tier: 0, count: 4, locked: true },
    ];
  });
  const before = saved().credits;
  buy('tailor', 'sale/wire/0');
  assert.equal(saved().credits, before + 2 * STACK_MOST * 5);
  assert.equal(countCargo(saved(), 'wire'), 4);
  assert.equal(saved().goods![0]!.locked, true);
});

test('the additional military shipment rotates, charges the advertised price and cannot be repeated', () => {
  const { shop, saved, buy } = setup();
  const issued = new Set<string>();
  for (let day = 0; day < 7; day++) {
    const time = day * marketDay;
    const before = shop('black', time);
    const lot = before.items.find(({ item }) => item.kind === 'part' && item.surplus)!;
    assert.ok(lot.item.kind === 'part');
    const key = marketKey(lot.item);
    assert.equal(lot.remaining, 1);
    assert.equal(lot.price, [48, 80, 136][lot.item.tier]);
    const after = buy('black', key, time);
    assert.equal(after.credits, before.credits - lot.price);
    assert.equal(after.items.find((offer) => marketKey(offer.item) === key)!.remaining, 0);
    assert.equal(countCargo(saved(), lot.item.id, lot.item.tier), 1);
    assert.throws(() => buy('black', key, time + 1), /Sold out/);
    assert.equal(shop('black', time + 2).credits, after.credits);
    issued.add(lot.item.id);
  }
  assert.equal(issued.size, 7);
});

test('surplus finishes and parts have independent limits and only the cosmetic spends Shards', () => {
  const { shop, saved, buy } = setup();
  const day = 3 * marketDay;
  const board = shop('black', day);
  const finish = board.items.find(({ item }) => item.kind === 'skin')!;
  const spare = board.items.find(({ item }) => item.kind === 'part' && item.surplus)!;
  assert.equal(finish.price, 32);
  assert.equal(finish.remaining, 1);
  buy('black', marketKey(finish.item), day);
  assert.equal(saved().shards, board.shards - 32);
  assert.equal(saved().credits, board.credits);
  assert.throws(() => buy('black', marketKey(finish.item), day));
  buy('black', marketKey(spare.item), day);
  assert.equal(saved().credits, board.credits - spare.price);
  assert.equal(saved().shards, board.shards - 32);
  assert.equal(shop('black', day * 2).items.find(({ item }) => item.kind === 'skin')!.price, 40);
});
