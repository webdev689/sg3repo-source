import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Foundry } from './armory.ts';
import { commandRecord } from './commandRecord.ts';
import { counters, marketKey, type MarketId } from './market.ts';
import { browseMarket, localMarketGlyphs, marketDesk, type MarketBoard, type MarketOrder } from './marketDesk.ts';
import { recruitDesk } from './recruitDesk.ts';
import { newRoster, type Roster } from './recruitRoster.ts';
import { crewKeys, localCrew, selectedStarfarer } from './starfarer.ts';

const owner = 'Mercer';
const { primary, legacy } = crewKeys(owner);
const day = 86400000;
// The last frame of each rack is local to the current version. Studio v18
// can only equip the first four models, each with two firing variants.
const models = {
  Crimson: ['Claret', 'Sanguine', 'Rouge', 'Insurgent', 'Handgun'],
  Jovian: ['Horizon', 'Firmament', 'Oracle', 'Warden', 'Handgun'],
  Saturnian: ['Furrow', 'Thresher', 'Solstice', 'Sickle', 'Handgun'],
  Dorset: ['Sentry', 'Heavy carbine', 'Longwatch', 'Breacher', 'Handgun'],
};
function order(board: MarketBoard, slot = 0) {
  return { revision: board.revision, key: marketKey(board.items[slot]!.item) };
}

function setup() {
  const records = new Map<string, string>();
  let count = 0;
  const open = () => ({
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => {
      records.set(key, value);
      count++;
    },
  });
  const saved = () => JSON.parse(records.get(primary)!) as Roster;
  const show = (id: MarketId, receipt?: MarketOrder, time = 0) => marketDesk(open, owner, id, models, time, receipt);
  const buy = (id: MarketId, slot = 0, time = 0) => show(id, order(show(id, undefined, time), slot), time);
  const pledge = (faction: Foundry = 'Crimson') => {
    const { revision } = recruitDesk(open, owner, faction, 0);
    return recruitDesk(open, owner, faction, 0, { kind: 'pledge', revision });
  };
  return { open, saved, show, buy, records, pledge, writes: () => count };
}

test('visits are read-only, a visitor cannot spend from a local account and a missing pledge reveals no faction stock', () => {
  const { show, open, writes } = setup();
  for (const id of counters) {
    const board = show(id);
    assert.equal(board.pledge, null);
    assert.equal(board.credits, 400);
    const guest = browseMarket(id, models, 0);
    assert.equal(guest.pledge, null);
    assert.equal(guest.credits, 0);
    if (guest.items.length) assert.throws(() => show(id, order(guest)), /changed/);
  }
  const locked = show('armory');
  assert.equal(locked.items.length, 0);
  assert.equal(browseMarket('armory', models, 0).items.length, 0);
  assert.equal(show('black').items[0]?.item.kind, 'throwable');
  assert.throws(() => show('armory', { revision: locked.revision, key: 'weapon/Crimson/1' }), /available/);
  assert.throws(() => marketDesk(open, ' ', 'convenience', models, 0), /commander/);
  assert.equal(writes(), 0);
});
test('Black Market grenades stack independently of Medpatches and share recruitment Credits before and after pledging', () => {
  const { show, buy, pledge, open, saved, writes } = setup();
  const first = show('black');
  assert.equal(first.items.length, 1);
  assert.equal(first.items[0]!.price, 15);
  assert.equal(buy('black').items[0]!.owned, 1);
  const count = writes();
  assert.throws(() => show('black', order(first)), /changed/);
  assert.equal(writes(), count);
  buy('convenience');
  assert.equal(saved().faction, null);
  assert.equal(saved().market?.frags, 1);
  assert.equal(saved().market?.patches, 1);
  const board = pledge();
  assert.equal(board.credits, 370);
  assert.equal(buy('black').items[0]!.owned, 2);
  assert.equal(saved().market?.patches, 1);
  assert.equal(commandRecord(localCrew(open, owner), owner)?.credits, 355);
  assert.equal(saved().guns.length, 0);
  assert.equal(show('armory').items.length, 4);
  assert.throws(() => show('black', { revision: show('black').revision, key: order(show('armory')).key }), /available/);
});
test('an Armory purchase receives a portable serial and preserves the separate weapon issued on hiring', () => {
  const { show, buy, pledge, open, saved } = setup();
  pledge();
  buy('armory', 1);
  const board = recruitDesk(open, owner, 'Crimson', 0);
  assert.equal(board.credits, 300);
  assert.equal(saved().guns.length, 1);
  const gun = saved().guns[0]!;
  assert.deepEqual(
    [gun.f, gun.type, gun.level, gun.owner, gun.standard, gun.issuedTo],
    ['Crimson', 1, 1, owner, true, undefined],
  );
  assert.deepEqual(saved().market?.weapons, [{ foundry: 'Crimson', variant: 1, gun: gun.id }]);
  const hire = recruitDesk(open, owner, 'Crimson', 0, {
    kind: 'hire',
    id: board.candidates[0]!.id,
    revision: board.revision,
  });
  assert.equal(hire.credits, 200);
  assert.equal(saved().soldiers[0]!.weapon, saved().guns[1]!.id);
  assert.equal(saved().guns[1]!.type, 0);
  assert.deepEqual(saved().guns[0], gun);
  assert.notEqual(saved().guns[1]!.id, gun.id);
  assert.equal(selectedStarfarer(localCrew(open, owner), owner)?.id, board.candidates[0]!.id);
  for (const slot of [0, 1]) {
    assert.equal(show('armory').items[slot]!.owned, 1);
    assert.throws(() => buy('armory', slot), /owned/);
  }
  assert.equal(saved().credits, 200);
});
test('the Armory rechecks pledge, daily frame, availability and funds at checkout', () => {
  const { show, buy, pledge, open, saved, writes } = setup();
  pledge('Dorset');
  const rack = show('armory');
  assert.equal(rack.items.length, 4);
  for (const { item, price } of rack.items) {
    assert.equal(item.id, 'Dorset');
    assert.equal(price, 100);
  }
  const before = writes();
  for (const key of ['weapon/Crimson/1', 'weapon/Dorset/4', 'weapon/Dorset/11', 'throwable/Frag'])
    assert.throws(() => show('armory', { revision: rack.revision, key }), /available/);
  assert.throws(() => marketDesk(open, owner, 'armory', {}, 0, order(rack)), /changed/);
  assert.throws(() => show('armory', order(rack), day), /changed/);
  assert.equal(writes(), before);
  for (const slot of [2, 3]) {
    assert.equal(buy('armory', slot, day).items[slot]!.owned, 1);
    assert.throws(() => buy('armory', slot, day), /owned/);
  }
  for (const slot of [0, 1]) assert.equal(buy('armory', slot, 2 * day).items[slot]!.owned, 1);
  assert.deepEqual(
    saved().guns.map((gun) => gun.type),
    [6, 7],
  );
  assert.deepEqual(
    saved().market?.weapons.map((entry) => entry.variant),
    [6, 7, 8, 9],
  );
  assert.equal(saved().credits, 0);
  const after = writes();
  assert.throws(() => buy('armory', 2, 2 * day), /enough Credits/);
  assert.throws(() => buy('black', 0, 2 * day), /enough Credits/);
  assert.equal(writes(), after);
});
test('legacy public weapon receipts survive but cannot influence the current foundry or unlock any shelf', () => {
  const { records, pledge, show, saved, buy } = setup();
  const old = newRoster(owner);
  old.market = {
    version: 1,
    patches: 1,
    glyphs: [],
    outfits: [],
    weapons: [{ foundry: 'Jovian', variant: 1 }],
    lastPurchase: 0,
  };
  records.set(primary, JSON.stringify(old));
  assert.equal(show('armory').items.length, 0);
  assert.equal(show('black').items[0]?.owned, 0);
  pledge('Crimson');
  assert.ok(show('armory').items.every((entry) => entry.item.id === 'Crimson'));
  buy('black');
  assert.deepEqual(saved().market?.weapons, old.market.weapons);
  assert.equal(saved().guns.length, 0);
});

test('a forged foreign Armory receipt or a broken service serial cannot authorize further purchases', () => {
  const { pledge, buy, show, saved, writes, records } = setup();
  pledge();
  buy('armory', 2);
  buy('armory', 1);
  const original = saved();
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

test('medical patches stack without changing a deployed soldier or granting a replayed receipt', () => {
  const { show, buy, open, saved, writes } = setup();
  const list = show('convenience');
  assert.equal(list.items[0]!.price, 15);
  const bought = buy('convenience');
  assert.equal(bought.items[0]!.owned, 1);
  const after = writes();
  assert.throws(() => show('convenience', order(list)), /changed/);
  assert.throws(() => marketDesk(open, 'Elsewhere', 'convenience', models, 0, order(bought)), /changed/);
  assert.equal(writes(), after);
  const second = buy('convenience', 0, day);
  assert.equal(second.items[0]!.owned, 2);
  assert.equal(second.credits, 370);
  assert.equal(saved().market!.patches, 2);
  assert.deepEqual(saved().squad, []);
  assert.throws(() => show('convenience', order(second), day - 1), /changed/);
});

test('only a paid, validated glyph reaches this commander’s banner collection, and the outfit is permanent', () => {
  const { show, buy, records, saved } = setup();
  const legacySave = { ...newRoster(owner), commanderNote: 'Kept' };
  records.set(legacy, JSON.stringify(legacySave));
  const list = show('tailor');
  assert.deepEqual(
    list.items.map((offer) => offer.price),
    [75, 50],
  );
  const glyph = list.items[1]!.item;
  assert.ok(glyph.kind === 'glyph');
  buy('tailor');
  buy('tailor', 1);
  assert.equal(saved().credits, 275);
  assert.deepEqual(
    show('tailor').items.map((entry) => entry.owned),
    [1, 1],
  );
  assert.deepEqual(localMarketGlyphs(saved(), ' MERCER '), [glyph.id]);
  assert.deepEqual(localMarketGlyphs(saved(), 'Other'), []);
  assert.throws(() => buy('tailor'), /owned/);
  assert.throws(() => buy('tailor', 1), /owned/);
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
  assert.throws(() => show('armory', old, day - 1), /changed/);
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
        models,
        0,
        patch,
      ),
    /save/,
  );
  assert.equal(records.size, 0);
  let reads = 0;
  assert.throws(
    () =>
      marketDesk(
        () => ({ ...open(), getItem: (key) => (key === primary && ++reads === 2 ? 'changed' : null) }),
        owner,
        'convenience',
        models,
        0,
        patch,
      ),
    /changed/,
  );
  assert.equal(writes(), 0);
});
