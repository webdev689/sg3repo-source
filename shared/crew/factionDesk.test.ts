import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCargo, countCargo, isReward, spareCargo, STACK_MOST } from './cargo.ts';
import { crewOf, now } from './crewForTests.ts';
import { orderOf, runOrder, type CrewOrder } from './crewOrder.ts';
import { marketKey, currencyOf, type MarketId } from './market.ts';
import { marketDesk } from './marketDesk.ts';
import { cap, marketDay } from './marketLimits.ts';
import { stockFor } from './marketStock.ts';
import { factions } from './portrait.ts';
import { protection } from './protection.ts';
import { serviceThresholds } from './serviceRank.ts';
import { storageOf } from './storage.ts';
import { badgeXP, crateKey, requests } from './factionDesk.ts';

function setup() {
  const fixture = crewOf(2);
  const { have, open, owner } = fixture;
  have((crew) => {
    crew.credits = 16_000;
    crew.shards = 500;
  });
  const board = (id: MarketId = 'Jovian', time = now) => marketDesk(open, owner.alias, id, time);
  const send = (key: string, id: MarketId = 'Jovian', time = now, revision = board(id, time).revision) => {
    const parsed = orderOf({ desk: 'market', id, order: { revision, key } });
    assert.ok(parsed);
    runOrder(open, owner, parsed, time);
    return board(id, time);
  };
  return { ...fixture, board, send };
}

test('districts have real faction stock. Gear rotates across all grades and no faction can sell premium power', () => {
  const { crew } = setup();
  const roster = crew();
  const offered = new Map(protection.map((id) => [id, new Set<number>()]));
  for (let n = 0; n < 60; n++) {
    const time = now + n * marketDay;
    const wanted = new Set();
    for (const id of factions) {
      const { items } = stockFor(id, time, { pledge: 'Jovian' });
      assert.equal(items.filter((item) => item.kind === 'weapon').length, id === 'Jovian' ? 2 : 0);
      assert.equal(new Set(items.map(marketKey)).size, items.length);
      for (const item of items) {
        assert.equal(currencyOf(item), 'credits');
        if (item.kind === 'protection') offered.get(item.id)!.add(item.tier);
      }
      for (const task of requests(roster, id, time)) {
        assert.equal(wanted.has(task.item), false);
        assert.equal(
          items.some((item) => item.id === task.item),
          false,
        );
        wanted.add(task.item);
      }
    }
  }
  assert.ok([...offered.values()].every((tiers) => tiers.size === 5));
});

test('turn-in, unlock, crate and service XP persist with independent district standing and UTC limits', () => {
  const { board, send, have, crew } = setup();
  const task = board().tasks![1]!;
  const next = board().items.find((offer) => offer.level === 2 && offer.item.kind === 'protection')!;
  assert.throws(() => send(marketKey(next.item)), /level 2/);
  assert.throws(() => send(task.key), /Not enough/);
  have((crew) => addCargo(crew, task.item, 0, 1, true));
  assert.equal(board().tasks![1]!.locked, 1);
  assert.throws(() => send(task.key), /Unlock/);
  have((crew) => addCargo(crew, task.item, 0, 2));
  const { revision, contents } = board();
  const delivered = send(task.key);
  assert.deepEqual(delivered.standing, { level: 2, points: 15, floor: 15, next: 50 });
  assert.equal(delivered.crates, 1);
  assert.equal(delivered.tasks![1]!.done, true);
  assert.equal(countCargo(crew(), task.item), 2);
  assert.equal(spareCargo(crew(), task.item), 1);
  assert.equal(board('Crimson').standing!.points, 0);
  assert.throws(() => send('open', 'Crimson'), /Not enough/);
  assert.throws(() => send(task.key, 'Jovian', now, revision), /changed/);
  assert.throws(() => send(task.key), /already complete/);
  const bought = send(marketKey(next.item));
  assert.equal(bought.credits, delivered.credits - next.price);
  assert.throws(() => send(marketKey(next.item)), /Sold out/);
  assert.deepEqual(bought.contents, contents);
  assert.deepEqual(board('Jovian', now + marketDay).contents, contents, 'no midnight reroll');
  const opened = send('open');
  assert.equal(opened.crates, 0);
  assert.equal(opened.badges, 1);
  for (const reward of contents!) assert.ok(countCargo(crew(), reward.item, reward.tier) >= reward.count);
  assert.throws(() => send('open'), /Not enough/);
  assert.throws(() => send('badge/' + crew().candidates[0]!.id), /permanent/);
  const before = crew();
  const recipient = before.soldiers[1]!.id;
  send('badge/' + recipient);
  const after = crew();
  assert.equal(after.soldiers[1]!.points, badgeXP);
  assert.deepEqual(after.soldiers[0], before.soldiers[0]);
  assert.deepEqual(after.guns, before.guns);
  assert.equal(countCargo(after, 'badge'), 0);
  assert.throws(() => send('badge/' + recipient), /Not enough/);
  const tomorrow = board('Jovian', now + marketDay);
  assert.equal(tomorrow.tasks![1]!.done, false);
  assert.equal(tomorrow.standing!.level, 2);
  assert.throws(() => send('request/1', 'Jovian', now + marketDay, opened.revision), /changed/);
  send('material/material', 'Jovian', now + marketDay);
  assert.throws(() => send('material/material', 'Jovian', now), /changed/);
});

test('a capped district still rewards deliveries. Full storage, bad requests and veteran recipients cost nothing', () => {
  const { board, send, have, crew } = setup();
  for (let n = 0; n < 11; n++) {
    const time = now + n * marketDay;
    const tasks = board('Dorset', time).tasks!;
    have((crew) => {
      for (const task of tasks) addCargo(crew, task.item, 0, 1);
    });
    for (const task of tasks) send(task.key, 'Dorset', time);
  }
  const lastDay = now + 10 * marketDay;
  const full = board('Dorset', lastDay);
  assert.deepEqual(full.standing, { level: 5, points: cap, floor: cap });
  assert.equal(full.crates, 22);
  const premium = full.items.find((offer) => offer.level === 5)!;
  send(marketKey(premium.item), 'Dorset', lastDay);
  have((crew) => addCargo(crew, 'badge', 0, STACK_MOST));
  const saved = crew();
  assert.throws(() => send('open', 'Dorset', lastDay), /limit/);
  assert.throws(() => send('request/2', 'Dorset', lastDay), /available/);
  assert.deepEqual(crew(), saved);
  have((crew) => {
    const person = crew.soldiers[0]!;
    person.points = serviceThresholds[4] - 2;
    person.rank = 'Sergeant';
  });
  const key = 'badge/' + crew().soldiers[0]!.id;
  const awarded = send(key, 'Dorset', lastDay);
  assert.equal(awarded.recipients![0]!.points, 100);
  assert.equal(awarded.recipients![0]!.rank, 'Veteran');
  assert.match(crew().soldiers[0]!.record[0]!, /Promoted/);
  assert.throws(() => send(key, 'Dorset', lastDay), /Veteran/);
  assert.equal(countCargo(crew(), 'badge'), STACK_MOST - 1);
});

test('a sale removes only the selected vessel serial. Locked, worn, packed and premium items receive no bids', () => {
  const { board, send, have, crew } = setup();
  have((crew) => {
    const person = crew.soldiers[0]!;
    for (const kind of ['solar', 'badge', crateKey('Jovian'), 'wire'] as const) addCargo(crew, kind, 0, 1);
    addCargo(crew, 'wire', 0, 1, true);
    addCargo(crew, 'siegeVest', 3, 1);
    addCargo(crew, 'siegeVest', 3, 1);
    crew.goods!.at(-1)!.plus = 7;
    addCargo(crew, 'fieldHelm', 0, 1);
    Object.assign(crew.goods!.at(-1)!, { where: 'headgear-' + person.id, x: 0, y: 0 });
    addCargo(crew, 'lens', 0, 1);
    Object.assign(crew.goods!.at(-1)!, { where: person.id, x: 0, y: 0 });
  });
  const from = board();
  assert.deepEqual(from.vessel, storageOf(crew())['vessel']);
  const bids = from.items.flatMap(({ item }) => (item.kind === 'sale' ? [item] : []));
  assert.equal(bids.length, 3);
  assert.equal(
    bids.some(({ id }) => isReward(id)),
    false,
  );
  const upgraded = bids.find((sale) => sale.plus === 7)!;
  const after = send(marketKey(upgraded));
  assert.equal(after.credits, from.credits + upgraded.credits);
  assert.equal(
    crew().goods!.some(({ id }) => id === upgraded.serial),
    false,
  );
  assert.equal(countCargo(crew(), 'siegeVest', 3), 1);
  assert.throws(() => send(marketKey(upgraded)), /available/);
  const other = after.items.find(({ item }) => item.kind === 'sale' && item.id === 'siegeVest')!;
  have((crew) => {
    crew.goods!.find(({ kind }) => kind === 'siegeVest')!.locked = true;
  });
  assert.throws(() => send(marketKey(other.item), 'Jovian', now, after.revision), /changed/);
  assert.throws(() => send(marketKey(other.item)), /available/);
  assert.equal(board().standing!.points, 0);
});

test('the issued firearm matches its preview. Fittings return on sale and resale cannot farm standing or credits', () => {
  const { board, send, have, crew } = setup();
  const gun = board().items.find(({ item }) => item.kind === 'weapon')!;
  const before = board().credits;
  send(marketKey(gun.item));
  assert.throws(() => send(marketKey(gun.item)), /Sold out/);
  const bought = crew().guns.at(-1)!;
  assert.equal(bought.rarity, gun.weapon!.tier);
  assert.equal(bought.archetype, gun.weapon!.archetype);
  have((crew) => {
    crew.guns.at(-1)!.attachments = { under: { item: 'grip', tier: 2 } };
  });
  const offer = board().items.find(({ item }) => item.kind === 'sale' && item.serial === bought.id)!;
  const sale = send(marketKey(offer.item));
  assert.equal(sale.standing!.points, 0);
  assert.ok(sale.credits < before);
  assert.equal(countCargo(crew(), 'grip', 2), 1);
  assert.equal(
    crew().guns.some(({ id }) => id === bought.id),
    false,
  );
  assert.throws(() => send(marketKey(offer.item)), /available/);
});

test('the sole square seller charges Shards for cosmetics, honors prior ownership, and never buys gear', () => {
  const { board, send, crew } = setup();
  const before = board('atelier');
  assert.deepEqual(
    before.items.map(({ item }) => item.kind),
    ['outfit', 'glyph', 'skin', 'skin'],
  );
  assert.equal(
    before.items.every(({ item }) => currencyOf(item) === 'shards'),
    true,
  );
  for (const { item } of before.items) {
    send(marketKey(item), 'atelier');
    assert.throws(() => send(marketKey(item), 'atelier'), /owned|Sold out/);
  }
  assert.equal(crew().credits, before.credits);
  assert.equal(crew().shards, before.shards - before.items.reduce((sum, { price }) => sum + price, 0));
  assert.throws(() => send('open', 'atelier'), /available/);
  assert.throws(() => send('material/material', 'atelier'), /available/);
  assert.ok(!board('atelier').standing);
  assert.notDeepEqual(board('atelier', now + marketDay).items, before.items);
});

test('old access keys, invalid ledgers, and orders against a locked service award are refused', () => {
  const { have, crew, board, send, open, owner } = setup();
  const { revision } = board();
  for (const id of ['black', 'convenience', 'tailor']) {
    const order = { desk: 'market', id, order: { revision, key: 'throwable/Frag' } };
    assert.equal(orderOf(order), null);
    assert.throws(() => runOrder(open, owner, order as CrewOrder, now), /current/);
  }
  send('material/material');
  const before = crew();
  for (const bad of [
    { Jovian: { points: cap + 1, opened: 0 } },
    { Jovian: { points: 50, opened: -1 } },
    { Jovian: { points: NaN, opened: 1 } },
    { Jovian: { points: 0, opened: 1.5 } },
    { Space: { points: 0, opened: 1 }, Jovian: undefined },
  ]) {
    assert.throws(() => have((roster) => Object.assign(roster.market!, { factions: bad })), /unreadable/);
    assert.deepEqual(crew(), before);
  }
  const recipient = before.soldiers[0]!.id;
  have((roster) => {
    addCargo(roster, 'badge', 0, 1, true);
    addCargo(roster, 'crateJovian', 0, 1, true);
  });
  const sealed = crew();
  assert.equal(board().badges, 0);
  assert.equal(board().lockedBadges, 1);
  assert.equal(board().lockedCrates, 1);
  assert.equal(board().crates, 0);
  assert.throws(() => send('open'), /Unlock/);
  assert.throws(() => send('badge/' + recipient), /Unlock/);
  assert.deepEqual(crew(), sealed);
});

test('all current vendor purchases cost more than resale and supplies never convert into a second wallet', () => {
  const { have, board, send, crew } = setup();
  send('material/material');
  have((roster) => {
    roster.market!.factions = { Jovian: { points: cap, opened: 0 } };
    roster.credits = 200_000;
  });
  const initial = crew().credits;
  const goods = board().items.filter(({ item }) => item.kind !== 'sale' && item.kind !== 'exchange');
  for (const { item, price } of goods) {
    const before = board().credits;
    const bought = send(marketKey(item));
    assert.equal(bought.credits, before - price);
    const sale = bought.items.find(
      ({ item: object }) => object.kind === 'sale' && object.id === (item.kind === 'weapon' ? 'weapon' : item.id),
    );
    if (item.kind === 'grenade' || item.kind === 'utility' || item.kind === 'throwable' || item.kind === 'reserve') {
      assert.equal(sale, undefined);
      continue;
    }
    assert.ok(sale && sale.item.kind === 'sale');
    assert.ok(sale.item.credits < price);
    const proceeds = send(marketKey(sale.item));
    assert.ok(proceeds.credits < before);
  }
  assert.ok(crew().credits < initial);
  assert.equal(crew().shards, 500);
});

test('a partial sale quotes an exact count, rejects malformed and oversized requests and consumes its revision', () => {
  const { open, have, crew, board, owner } = setup();
  have((roster) => addCargo(roster, 'wire', 0, 7));
  const { revision, items } = board();
  const lot = items.find((row) => row.item.kind === 'sale' && row.item.id === 'wire')!.item;
  assert.ok(lot.kind === 'sale');
  const key = marketKey(lot);
  const decode = (quantity: unknown) => orderOf({ desk: 'market', id: 'Jovian', order: { revision, key, quantity } });
  for (const bad of [0, -1, 2.5, NaN, Infinity, '4', false, null]) assert.equal(decode(bad), null);
  const before = crew();
  assert.throws(() => runOrder(open, owner, decode(lot.count + 1)!, now), /quantity/);
  assert.deepEqual(crew(), before);
  const sale = decode(3)!;
  runOrder(open, owner, sale, now);
  assert.equal(countCargo(crew(), 'wire'), countCargo(before, 'wire') - 3);
  assert.equal(crew().credits, before.credits + lot.credits * 3);
  assert.throws(() => runOrder(open, owner, sale, now), /changed/);
});
