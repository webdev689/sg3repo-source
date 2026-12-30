import { fieldSkins } from '../armory.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCargo, countCargo, isPart, STACK_MOST } from './cargo.ts';
import { crewOf, now } from './crewForTests.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { marketKey, priceOf, type MarketId } from './market.ts';
import { marketDesk } from './marketDesk.ts';
import { marketDay } from './marketLimits.ts';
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
