import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Foundry } from '../armory.ts';
import { enlist } from './crewForTests.ts';
import { counters, marketFor, marketNames, marketKey, priceOf, type MarketId } from './market.ts';
import { localMarketGlyphs, marketDesk, type MarketBoard, type MarketOrder } from './marketDesk.ts';
import { stockFor } from './marketStock.ts';
import { orderOf } from './crewOrder.ts';
import { recruitDesk } from './recruitDesk.ts';
import { newRoster, storeGun, type Roster } from './recruitRoster.ts';
import { crewKeys, localCrew, selectedStarfarer } from './starfarer.ts';
import { issueOf, suppliesOf } from './supplies.ts';

/** A counter as a commander with no crew finds it. */
const browse = (id: MarketId, now: number) =>
  marketDesk(() => ({ getItem: () => null, setItem: () => undefined }), 'Rook', id, now);
const owner = 'Mercer';
const { primary, legacy } = crewKeys(owner);
const day = 86400000;
function order(board: MarketBoard, slot = 0) {
  return { revision: board.revision, key: marketKey(board.items[slot]!.item) };
}

function setup(credits = 1200) {
  // A new crew has no Credits: this one has earned some to spend.
  const records = new Map([[legacy, JSON.stringify({ ...newRoster(owner), credits })]]);
  let count = 0;
  const open = () => ({
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => {
      records.set(key, value);
      count++;
    },
  });
  const saved = () => JSON.parse(records.get(primary)!) as Roster;
  const show = (id: MarketId, receipt?: MarketOrder, time = 0) => marketDesk(open, owner, id, time, receipt);
  const buy = (id: MarketId, slot = 0, time = 0) => show(id, order(show(id, undefined, time), slot), time);
  const pledge = (faction: Foundry = 'Crimson') => enlist(open, owner, faction, 0);
  return { open, saved, show, buy, records, pledge, writes: () => count };
}

test('visits are read-only, an order bound to another commander’s board is refused and a missing pledge reveals no faction stock', () => {
  const { show, open, writes } = setup();
  for (const id of counters) {
    const board = show(id);
    assert.equal(board.pledge, null);
    assert.equal(board.credits, 1200);
    const other = browse(id, 0);
    if (other.items.length) assert.throws(() => show(id, order(other)), /changed/);
  }
  const locked = show('black');
  assert.ok(locked.items.every(({ item }) => item.kind !== 'weapon'));
  assert.equal(locked.items[0]?.item.kind, 'part');
  assert.throws(() => show('black', { revision: locked.revision, key: 'weapon/Crimson/1' }), /available/);
  assert.throws(() => marketDesk(open, ' ', 'convenience', 0), /commander/);
  assert.equal(writes(), 0);
});
test('a supply is sold once for every mission, and the better Medpatch stands for the lesser', () => {
  const { show, buy, pledge, saved, writes } = setup();
  const pouch = show('convenience');
  assert.deepEqual(
    pouch.items.slice(2, 3).map(({ price, owned }) => [price, owned]),
    [[300, 0]],
  );
  assert.equal(buy('convenience', 2).items[2]!.owned, 1);
  const count = writes();
  assert.throws(() => show('convenience', order(pouch, 2)), /changed/);
  assert.throws(() => buy('convenience', 2), /owned/);
  assert.throws(() => show('black', { revision: show('black').revision, key: 'utility/medkit/2' }), /available/);
  assert.equal(writes(), count);
  assert.deepEqual(
    show('convenience')
      .items.slice(0, 2)
      .map(({ price, owned }) => [price, owned]),
    [
      [300, 0],
      [600, 0],
    ],
  );
  const patches = buy('convenience', 1);
  assert.deepEqual(
    patches.items.slice(0, 2).map(({ owned }) => owned),
    [1, 1],
  );
  assert.throws(() => buy('convenience'), /owned/);
  assert.equal(pledge().credits, 300);
  assert.deepEqual(suppliesOf(saved().market), { pouch: true, patch: 2 });
  assert.equal(saved().guns.length, 0);
});
test('the grades may be bought one after the other', () => {
  const { buy, saved } = setup();
  buy('convenience');
  assert.equal(saved().market!.patch, 1);
  assert.equal(buy('convenience', 1).credits, 300);
  assert.deepEqual([saved().market!.patch, issueOf(suppliesOf(saved().market))], [2, { frags: 2, patches: 3 }]);
});
test('an Inferno or a Vortex is bought once by grade, the better standing for the lesser', () => {
  const { show, buy, saved } = setup(2100);
  const slotOf = (id: string, tier: number) =>
    show('convenience').items.findIndex(({ item }) => item.kind === 'grenade' && item.id === id && item.tier === tier);
  const shelf = () =>
    show('convenience').items.flatMap(({ item, price, owned, held }) =>
      item.kind === 'grenade' ? [[item.name, price, owned, held]] : [],
    );
  assert.deepEqual(shelf(), [
    ['Common Inferno', 300, 0, 2],
    ['Uncommon Inferno', 600, 0, 2],
    ['Rare Inferno', 900, 0, 2],
    ['Common Vortex', 300, 0, 2],
    ['Uncommon Vortex', 600, 0, 2],
    ['Rare Vortex', 900, 0, 2],
  ]);
  buy('convenience', slotOf('inferno', 0));
  assert.equal(buy('convenience', slotOf('inferno', 1)).credits, 1200);
  assert.throws(() => buy('convenience', slotOf('inferno', 0)), /owned/);
  assert.equal(buy('convenience', slotOf('vortex', 2)).credits, 300);
  assert.deepEqual(
    shelf().map(([, , owned]) => owned),
    [1, 1, 0, 1, 1, 1],
  );
  assert.deepEqual(suppliesOf(saved().market), { pouch: false, patch: 0, inferno: 1, vortex: 2 });
});
test('one square seller and four district desks reject retired counter orders', () => {
  assert.deepEqual(counters, ['atelier', 'Crimson', 'Jovian', 'Saturnian', 'Dorset']);
  assert.equal(marketNames.atelier, 'Shard Atelier');
  assert.equal(marketFor('vendor-atelier'), 'atelier');
  for (const id of ['vendor-0', 'vendor-1', 'vendor-2', 'vendor-3', 'vendor-4', 'envoy-0'])
    assert.equal(marketFor(id), undefined);
  const { pledge, show, saved, writes } = setup();
  pledge();
  const before = saved();
  const current = order(show('Crimson'));
  for (const id of ['black', 'convenience', 'tailor'])
    assert.equal(orderOf({ desk: 'market', id, order: current }), null);
  assert.throws(() => priceOf({ kind: 'weapon', id: 'Crimson', name: 'Claret', variant: 0 }), /unavailable/);
  const count = writes();
  for (const id of ['armory', 'vendor-2']) {
    assert.equal(orderOf({ desk: 'market', id, order: current }), null);
    assert.throws(() => stockFor(id as MarketId, 0, { pledge: 'Crimson' }), /vendor/);
    assert.throws(() => show(id as MarketId, current), /vendor/);
  }
  assert.equal(writes(), count);
  assert.deepEqual(saved(), before);
});

test('the Black Market issues one rolled serial per lot independently of recruit equipment', () => {
  const { show, buy, pledge, open, saved } = setup();
  pledge();
  const offer = show('black').items[1]!;
  assert.ok(offer.item.kind === 'weapon' && offer.item.roll);
  buy('black', 1);
  const board = recruitDesk(open, owner, 'Crimson', 0);
  assert.equal(board.credits, 1200 - offer.price);
  assert.equal(saved().guns.length, 1);
  const gun = saved().guns[0]!;
  assert.deepEqual(
    [gun.f, gun.type, gun.level, gun.owner, gun.standard, gun.issuedTo, gun.purchased],
    ['Crimson', offer.item.variant, 1, owner, false, undefined, true],
  );
  assert.deepEqual(saved().market?.weapons, []);
  const hire = recruitDesk(open, owner, 'Crimson', 0, {
    kind: 'hire',
    id: board.candidates[0]!.id,
    revision: board.revision,
  });
  assert.equal(hire.credits, board.credits - 100);
  assert.equal(saved().soldiers[0]!.weapon, saved().guns[1]!.id);
  assert.equal(saved().guns[1]!.type, 0);
  assert.deepEqual(saved().guns[0], gun);
  assert.notEqual(saved().guns[1]!.id, gun.id);
  assert.equal(selectedStarfarer(localCrew(open, owner), owner)?.id, board.candidates[0]!.id);
  assert.equal(show('black').items[1]!.remaining, 0);
  assert.throws(() => buy('black', 1), /Sold out/);
  assert.equal(saved().credits, hire.credits);
});

test('only two rolled Black Market lots are offered and orders recheck pledge, date, funds and limits', () => {
  const { show, buy, pledge, saved, writes } = setup(450 + 1200);
  pledge('Dorset');
  const rack = show('black');
  const guns = rack.items.filter(({ item }) => item.kind === 'weapon');
  assert.equal(guns.length, 2);
  for (const { item, price } of guns) {
    assert.ok(item.kind === 'weapon' && item.roll);
    assert.equal(item.id, 'Dorset');
    assert.equal(price, [300, 450, 750, 1200, 2000][item.roll.tier]);
  }
  const before = writes();
  for (const key of ['weapon/Crimson/1', 'weapon/Dorset/0', 'weapon/Dorset/11', 'throwable/Frag'])
    assert.throws(() => show('black', { revision: rack.revision, key }), /available/);
  assert.throws(() => show('black', order(rack), day), /changed/);
  assert.equal(writes(), before);
  for (const slot of [0, 1]) {
    assert.equal(buy('black', slot).items[slot]!.remaining, 0);
    const held = saved();
    assert.throws(() => buy('black', slot));
    assert.deepEqual(saved(), held);
  }
  assert.deepEqual(
    saved().guns.map((gun) => gun.type),
    guns.map(({ weapon }) => weapon!.variant),
  );
  assert.deepEqual(saved().market?.weapons, []);
  assert.equal(saved().credits, 0);
  const after = writes();
  assert.throws(() => buy('black', 0, day), /enough Credits/);
  assert.equal(writes(), after);
});
test('legacy public weapon receipts survive but cannot influence the current foundry or unlock any shelf', () => {
  const { records, pledge, show, saved, buy } = setup();
  const old = { ...newRoster(owner), credits: 400 };
  old.market = {
    version: 1,
    patches: 1,
    glyphs: [],
    outfits: [],
    weapons: [{ foundry: 'Jovian', variant: 1 }],
    lastPurchase: 0,
  };
  records.set(primary, JSON.stringify(old));
  assert.ok(show('black').items.every(({ item }) => item.kind !== 'weapon'));
  assert.equal(show('black').items[0]?.owned, 0);
  pledge('Crimson');
  assert.ok(show('black').items.every(({ item }) => item.kind !== 'weapon' || item.id === 'Crimson'));
  buy('convenience', 2);
  assert.deepEqual(saved().market?.weapons, old.market.weapons);
  assert.equal(saved().guns.length, 0);
});

test('a forged foreign legacy receipt or a broken service serial cannot authorize further purchases', () => {
  const { pledge, buy, show, saved, writes, records } = setup();
  pledge();
  buy('convenience', 2);
  const original = saved();
  const gun = storeGun(original, 2, 'Purchased at Sol Court.');
  original.market!.weapons.push({ foundry: 'Crimson', variant: 2, gun });
  records.set(primary, JSON.stringify(original));
  const before = writes();
  const patch = order(show('convenience'));
  for (const change of [
    (crew: Roster) => {
      crew.market!.weapons[0]!.foundry = 'Jovian';
    },
    (crew: Roster) => {
      crew.market!.frags = -1;
    },
    (crew: Roster) => {
      (crew.market as { patch?: number }).patch = 3;
    },
    (crew: Roster) => {
      crew.market!.weapons[0]!.gun = 'g9';
    },
    (crew: Roster) => {
      crew.guns[0]!.type = 9;
    },
    (crew: Roster) => {
      crew.market!.weapons.push(crew.market!.weapons[0]!);
    },
  ]) {
    const forged = structuredClone(original);
    change(forged);
    records.set(primary, JSON.stringify(forged));
    assert.throws(() => show('convenience', patch), /unreadable/);
    assert.equal(writes(), before);
  }
});

test('a purchase is bound to its commander and its moment, and deploys nobody', () => {
  const { show, buy, open, saved, writes } = setup();
  const list = show('convenience');
  const bought = buy('convenience');
  const after = writes();
  assert.throws(() => show('convenience', order(list)), /changed/);
  assert.throws(() => marketDesk(open, 'Elsewhere', 'convenience', 0, order(bought, 1)), /changed/);
  assert.equal(writes(), after);
  const second = buy('convenience', 1, day);
  assert.deepEqual(saved().squad, []);
  assert.throws(() => show('convenience', order(second), day - 1), /changed/);
});

test('only a paid, validated glyph reaches this commander’s banner collection, and the outfit is permanent', () => {
  const { show, buy, records, saved } = setup();
  const legacySave = { ...newRoster(owner), credits: 400, shards: 130, commanderNote: 'Kept' };
  records.set(legacy, JSON.stringify(legacySave));
  const list = show('convenience');
  assert.deepEqual(
    list.items.slice(-2).map((offer) => offer.price),
    [75, 50],
  );
  const glyph = list.items.at(-1)!.item;
  assert.ok(glyph.kind === 'glyph');
  buy('convenience', list.items.length - 2);
  buy('convenience', list.items.length - 1);
  assert.deepEqual([saved().credits, saved().shards], [400, 5]);
  assert.throws(() => buy('convenience', list.items.length - 1, day), /enough Shards/);
  assert.deepEqual(
    show('convenience')
      .items.slice(-2)
      .map((entry) => entry.owned),
    [1, 1],
  );
  assert.deepEqual(localMarketGlyphs(saved(), ' MERCER '), [glyph.id]);
  assert.deepEqual(localMarketGlyphs(saved(), 'Other'), []);
  for (const back of [2, 1]) assert.throws(() => buy('convenience', list.items.length - back), /owned/);
  assert.equal(records.get(legacy), JSON.stringify(legacySave));
  assert.equal(records.get(primary + '.backup'), records.get(primary));
  assert.match(records.get(primary)!, /commanderNote/);
  const malformed = saved();
  malformed.market!.glyphs.push(glyph.id);
  records.set(primary, JSON.stringify(malformed));
  assert.deepEqual(localMarketGlyphs(malformed, owner), []);
  assert.throws(() => show('tailor'), /unreadable/);
  assert.equal(records.get(primary), JSON.stringify(malformed));
});

test('stale confirmations, device time errors, write failures and concurrent transactions never spend twice', () => {
  const { open, records, show, writes } = setup();
  const old = order(show('tailor', undefined, day - 1));
  assert.throws(() => show('tailor', old, day), /changed/);
  assert.throws(() => show('black', old, day - 1), /changed/);
  for (const time of [-1, NaN, Infinity]) assert.throws(() => show('convenience', undefined, time), /date/);
  const patch = order(show('convenience'));
  assert.throws(
    () =>
      marketDesk(
        () => ({
          ...open(),
          setItem: () => {
            throw Error('full');
          },
        }),
        owner,
        'convenience',
        0,
        patch,
      ),
    /save/,
  );
  assert.deepEqual([...records.keys()], [legacy]);
  let reads = 0;
  assert.throws(
    () =>
      marketDesk(
        () => ({ ...open(), getItem: (key) => (key === primary && ++reads === 2 ? 'changed' : open().getItem(key)) }),
        owner,
        'convenience',
        0,
        patch,
      ),
    /changed/,
  );
  assert.equal(writes(), 0);
});
