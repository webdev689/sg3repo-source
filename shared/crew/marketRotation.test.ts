import { fieldSkins } from '../armory.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCargo, countCargo, isPart, STACK_MOST } from './cargo.ts';
import { crewOf, now } from './crewForTests.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { gearDesk } from './gearDesk.ts';
import { marketKey, priceOf, type MarketId } from './market.ts';
import { marketDesk } from './marketDesk.ts';
import { cap, marketDay } from './marketLimits.ts';
import { stockFor } from './marketStock.ts';
import { isProtection } from './protection.ts';
import { gearCount, saveGrids, storageLimit, storageOf } from './storage.ts';

function counter() {
  const setup = crewOf(2, 'Mercer');
  const { open, owner } = setup;
  const read = (id: MarketId = 'Jovian', time = now) => marketDesk(open, owner.alias, id, time);
  const ask = (key: string, id: MarketId = 'Jovian', revision = read(id).revision, time = now) => {
    const order = orderOf({ desk: 'market', id, order: { key, revision } });
    assert.ok(order);
    runOrder(open, owner, order, time);
  };
  return { ...setup, read, ask };
}

test('each field finish gets one discount in every eighteen days and every shipment changes at midnight UTC', () => {
  const reduced = new Map(fieldSkins.map((id) => [id, 0]));
  const days = fieldSkins.length * 6;
  for (let day = 0; day < days; day++) {
    const start = day * marketDay;
    const stock = stockFor('atelier', start);
    assert.deepEqual(stockFor('atelier', start + marketDay - 1), stock);
    assert.equal(stock.resetsAt, start + marketDay);
    const finish = stock.items.find((item) => item.kind === 'skin')!;
    assert.equal(finish.id, fieldSkins[day % fieldSkins.length]);
    if (finish.surplus) reduced.set(finish.id, reduced.get(finish.id)! + 1);
    assert.equal(priceOf(finish), finish.surplus ? 32 : 40);
  }
  assert.deepEqual(
    [...reduced.values()],
    fieldSkins.map(() => 1),
  );
});

test('a full gear allowance protects purchases and rolled crates without blocking other services', () => {
  const { have, read, ask, crew } = counter();
  have((roster) => {
    roster.credits = 1500;
    roster.shards = 90;
    // Include the second recruit's issued gear before filling the rack.
    const recruit = roster.soldiers[0]!.id;
    addCargo(roster, 'scoutVest', 1, 1);
    Object.assign(roster.goods!.at(-1)!, { where: 'armor-' + recruit, x: 0, y: 0 });
    addCargo(roster, 'fieldHelm', 1, 1);
    Object.assign(roster.goods!.at(-1)!, { where: recruit, x: 0, y: 0 });
    const room = storageLimit - gearCount(storageOf(roster));
    for (let i = 0; i < room; i++) {
      addCargo(roster, 'fieldHelm', 0, 1);
      Object.assign(roster.goods!.at(-1)!, { where: 'vessel', x: (i % 5) * 2, y: Math.floor(i / 5) });
    }
    addCargo(roster, 'crateJovian', 0, 1);
    addCargo(roster, 'crateDorset', 0, 1);
  });
  const board = read();
  assert.equal(board.gearCount, storageLimit);
  assert.equal(gearCount(storageOf(crew())), board.gearCount);
  assert.ok(board.contents!.some(({ item }) => isProtection(item)));
  assert.match(board.crateBlocked!, /Gear full/);
  assert.equal(board.armoryFull, true);
  const before = crew();
  for (const kind of ['weapon', 'protection'] as const) {
    const offer = board.items.find(({ item, level }) => item.kind === kind && level === 1)!;
    assert.ok(offer.storageFull);
    assert.throws(() => ask(marketKey(offer.item), 'Jovian', board.revision), /armory|Gear full/);
  }
  const district = read('Saturnian');
  const blade = district.items.find(({ item, level }) => item.kind === 'melee' && level === 1)!;
  assert.ok(blade.storageFull);
  assert.throws(() => ask(marketKey(blade.item), 'Saturnian', district.revision), /Gear full/);
  assert.throws(() => ask('open', 'Jovian', board.revision), /Gear full/);
  assert.deepEqual(crew(), before);
  const spare = read('Dorset');
  assert.ok(spare.contents!.some(({ item }) => isPart(item)));
  assert.equal(spare.crateBlocked, undefined);
  ask('open', 'Dorset', spare.revision);
  ask('material/material');
  ask(marketKey(read('atelier').items[0]!.item), 'atelier');
  const quote = read();
  const bid = quote.items.find(({ item }) => item.kind === 'sale' && item.id === 'fieldHelm')!;
  ask(marketKey(bid.item), 'Jovian', quote.revision);
  const ready = read();
  assert.equal(ready.armoryFull, undefined);
  assert.equal(ready.gearCount, storageLimit - 1);
  assert.equal(ready.crateBlocked, undefined);
  assert.deepEqual(ready.contents, board.contents);
  assert.throws(() => ask('open', 'Jovian', quote.revision), /changed/);
  ask('open', 'Jovian', ready.revision);
  assert.equal(read().gearCount, storageLimit);
  assert.equal(countCargo(crew(), 'badge'), 2);
  assert.equal(countCargo(crew(), 'crateJovian'), 0);
});

test('a full reserve refuses the whole hand-in or unseal until every item can fit', () => {
  const { have, read, ask, crew } = counter();
  const job = read().tasks![0]!;
  have((roster) => {
    addCargo(roster, job.item, 0, 1);
    addCargo(roster, 'crateJovian', 0, STACK_MOST - 1, true);
    addCargo(roster, 'crateJovian', 0, 1);
    addCargo(roster, 'badge', 0, STACK_MOST - 1, true);
    addCargo(roster, 'badge', 0, 1);
  });
  const full = read();
  assert.equal(full.lockedBadges, STACK_MOST - 1);
  assert.equal(full.lockedCrates, STACK_MOST - 1);
  assert.match(full.tasks![0]!.blocked!, /Crate limit/);
  assert.match(full.crateBlocked!, /Badge of Honor/);
  const before = crew();
  assert.throws(() => ask(job.key), /Crate limit/);
  assert.throws(() => ask('open'), /Badge of Honor/);
  assert.deepEqual(crew(), before);
  ask('badge/' + before.soldiers[1]!.id);
  ask('open');
  ask(job.key);
  const done = read();
  assert.equal(done.crates, 1);
  assert.equal(done.badges, 1);
  assert.equal(done.standing!.points, job.points);
  assert.ok(done.tasks![0]!.done);
  assert.equal(done.tasks![0]!.blocked, undefined);
  assert.equal(done.lockedBadges, full.lockedBadges);
  assert.equal(done.lockedCrates, full.lockedCrates);
});

test('the Shard Atelier has no resale grid or weapon catalog dependency, even with spares aboard', () => {
  const { have, read, ask, crew } = counter();
  have((roster) => {
    roster.credits = 1000;
    roster.shards = 500;
  });
  const weapon = read().items.find((offer) => offer.item.kind === 'weapon')!;
  ask(marketKey(weapon.item));
  assert.ok(read().vessel!.items.some(({ kind }) => kind === 'weapon'));
  const last = now + marketDay - 1;
  const board = read('atelier', last);
  const skin = board.items.find(({ item }) => item.kind === 'skin')!;
  assert.equal(board.vessel, undefined);
  assert.equal(board.gearCount, undefined);
  assert.equal(board.items.length, 4);
  const before = crew();
  assert.throws(() => ask(marketKey(skin.item), 'atelier', board.revision, last + 1), /changed/);
  assert.deepEqual(crew(), before);
  ask(marketKey(skin.item), 'atelier', board.revision, last);
  assert.equal(crew().shards, before.shards! - skin.price);
  assert.equal(crew().credits, before.credits);
  // The next write pins the purchased gun at its displayed coordinates.
  saveGrids(before, storageOf(before));
  assert.deepEqual(crew().guns, before.guns);
  assert.equal(read('atelier', last).items.find(({ item }) => item.kind === 'skin')!.remaining, 0);
  assert.equal(read('atelier', last + 1).items.find(({ item }) => item.kind === 'skin')!.remaining, 1);
});

test('envoys share the refinery limit but each keeps their own protection and request receipts', () => {
  const { have, read, ask, crew } = counter();
  const material = 'material/material';
  const last = now + marketDay - 1;
  const districts = ['Dorset', 'Crimson', 'Jovian', 'Saturnian'] as const;
  have((roster) => {
    roster.credits = 5000;
  });
  const stale = read('Crimson').revision;
  for (let i = 0; i < 10; i++) ask(material, districts[i % districts.length]);
  assert.throws(() => ask(material, 'Crimson', stale), /changed/);
  for (const district of districts) {
    assert.throws(() => ask(material, district), /Sold out/);
    const offer = read(district).items.find(({ level, item }) => item.kind === 'protection' && level === 1)!;
    const key = marketKey(offer.item);
    assert.equal(offer.remaining, 1);
    ask(key, district);
    assert.throws(() => ask(key, district), /Sold out/);
    const job = read(district).tasks![0]!;
    have((roster) => addCargo(roster, job.item, 0, 1));
    ask(job.key, district);
  }
  assert.equal(countCargo(crew(), 'material'), 10);
  for (const district of districts) {
    const before = read(district, last);
    const next = read(district, last + 1);
    assert.deepEqual(
      before.tasks!.map(({ done }) => done),
      [true, false],
    );
    assert.deepEqual(
      next.tasks!.map(({ done }) => done),
      [false, false],
    );
    assert.deepEqual(next.standing, before.standing);
    assert.deepEqual(next.contents, before.contents);
    assert.equal(next.items.find(({ item }) => marketKey(item) === material)!.remaining, 10);
  }
});

test('each faction rotates every paid melee grade in five days, with no Shard or free-issue sales', () => {
  for (const district of ['Jovian', 'Crimson', 'Saturnian', 'Dorset'] as const) {
    const seen = new Set<string>();
    for (let day = 0; day < 5; day++) {
      const time = now + day * marketDay;
      const list = stockFor(district, time).items.filter((item) => item.kind === 'melee');
      assert.equal(new Set(list.map((item) => item.id)).size, list.length);
      assert.equal(
        stockFor('atelier', time).items.some((item) => item.kind === 'melee'),
        false,
      );
      for (const item of list) {
        assert.equal(priceOf(item), [100, 180, 340, 600, 1000][item.tier]);
        assert.equal(marketKey(item), 'melee/' + item.id + '/' + item.tier);
        seen.add(marketKey(item));
      }
    }
    for (const blade of ['honorblade', 'shiv', 'cleaver', 'estoc'])
      for (let tier = 0; tier < 5; tier++)
        assert.equal(seen.has('melee/' + blade + '/' + tier), blade !== 'honorblade' || tier > 0);
  }
});

test('a faction sells one exact blade per shipment. A stale bid cannot sell its equipped serial or a spare twice', () => {
  const { have, read, ask, crew, open, owner } = counter();
  have((roster) => {
    roster.credits = 4000;
    addCargo(roster, 'estoc', 0, 1, true);
  });
  const district = 'Saturnian';
  const before = read(district);
  const offer = before.items.find(({ item }) => item.kind === 'melee' && item.id === 'estoc')!;
  const key = marketKey(offer.item);
  assert.equal(key, 'melee/estoc/0');
  assert.equal(offer.level, 1);
  assert.equal(offer.held, 1);
  assert.equal(offer.remaining, 1);
  const gated = before.items.find(({ item }) => item.kind === 'melee' && item.tier === 4)!;
  assert.equal(gated.level, 5);
  assert.throws(() => ask(marketKey(gated.item), district), /level 5/);
  assert.throws(() => ask(key, district, before.revision, now + marketDay), /changed/);
  ask(key, district);
  const first = read(district);
  assert.equal(first.credits, before.credits - 100);
  assert.equal(first.gearCount, before.gearCount! + 1);
  assert.equal(first.items.find(({ item }) => marketKey(item) === key)!.remaining, 0);
  assert.throws(() => ask(key, district, before.revision), /changed/);
  assert.throws(() => ask(key, district), /Sold out/);
  const spares = first.vessel!.items.filter(({ kind }) => kind === 'estoc');
  assert.equal(spares.length, 2);
  const serial = spares.find(({ locked }) => !locked)!.id;
  const bid = 'sale/' + serial;
  const id = crew().soldiers[0]!.id;
  const board = () => gearDesk(open, owner.alias)!;
  const wear = (melee: string, item?: string) => {
    const order = orderOf({ desk: 'gear', order: { revision: board().revision, id, melee, ...(item && { item }) } });
    assert.ok(order);
    runOrder(open, owner, order, now);
  };
  wear('estoc', serial);
  assert.equal(board().storage['melee-' + id]!.items[0]!.id, serial);
  assert.throws(() => ask(bid, district, first.revision), /changed/);
  assert.equal(
    read(district).items.some(({ item }) => item.kind === 'sale' && item.id === 'estoc'),
    false,
  );
  wear('honorblade');
  const sale = read(district);
  ask(bid, district);
  assert.equal(read(district).credits, sale.credits + 25);
  assert.throws(() => ask(bid, district, sale.revision), /changed/);
  assert.equal(countCargo(crew(), 'estoc', 0), 1);
  assert.ok(crew().goods!.find((item) => item.kind === 'estoc')!.locked);
  have((roster) => {
    roster.market!.factions = { [district]: { points: cap, opened: 0 } };
  });
  assert.ok(gated.item.kind === 'melee');
  const premium = gated.item;
  const wallet = read(district).credits;
  assert.throws(() => ask('melee/' + premium.id + '/0', district), /not available/);
  ask(marketKey(premium), district);
  const paid = read(district);
  assert.equal(paid.credits, wallet - gated.price);
  const rare = paid.vessel!.items.find((slot) => slot.kind === premium.id && slot.tier === 4)!;
  wear(premium.id, rare.id);
  assert.equal(board().crew.find((person) => person.id === id)!.meleeTier, 4);
  const next = read(district, now + marketDay * 5);
  assert.equal(next.items.find(({ item }) => marketKey(item) === key)!.remaining, 1);
});
