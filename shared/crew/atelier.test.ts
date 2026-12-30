import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldSkins, isMovingSkin, movingSkins } from '../armory.ts';
import { addCargo, countCargo, STACK_MOST } from './cargo.ts';
import { crewOf, now, sent } from './crewForTests.ts';
import { orderOf, runOrder } from './crewOrder.ts';
import { gearDesk } from './gearDesk.ts';
import { courtCut, outfitBits, withOutfits } from './look.ts';
import { marketDesk } from './marketDesk.ts';
import { marketKey, priceOf } from './market.ts';
import { marketDay } from './marketLimits.ts';
import { stockFor } from './marketStock.ts';
import { going, muster } from './muster.ts';
import { recruitFile, savedMarket } from './recruitSave.ts';
import { returnedPacks } from './recovery.ts';
import { crewKeys } from './starfarer.ts';

test('every Atelier finish pairs with each field finish, alongside six different outfits', () => {
  const combinations = new Set<string>();
  const suits = new Set<number>();
  for (let i = 0; i < 9; i++) {
    const day = now + i * marketDay;
    const [suit, glyph, tin, motion] = stockFor('atelier', day).items;
    assert.ok(suit?.kind === 'outfit' && glyph?.kind === 'glyph');
    assert.ok(tin?.kind === 'skin' && motion?.kind === 'skin');
    assert.ok(!isMovingSkin(tin.id) && isMovingSkin(motion.id));
    assert.equal(priceOf(motion), 40);
    assert.equal(priceOf(suit), 75);
    combinations.add(tin.id + '/' + motion.id);
    if (i < 6) suits.add(suit.id);
  }
  assert.equal(combinations.size, fieldSkins.length * movingSkins.length);
  assert.deepEqual(suits, new Set([1, 2, ...Object.values(courtCut)]));
});

test('a paid outfit survives reload and an animated tin reaches only the fitted serial', () => {
  const { open, owner, have, crew } = crewOf(1);
  have((roster) => {
    roster.shards = 1200;
  });
  const serial = crew().guns[0]!.id;
  const soldier = crew().soldiers[0]!.id;
  const deployed = (time: number) => going(muster(open, owner.alias, time)!, [soldier])[0]!.gun;
  const plain = deployed(now);
  const seen = new Set<string>();
  const worn = new Set<number>();
  for (let i = 0; i < 6; i++) {
    const time = now + i * marketDay;
    const read = () => marketDesk(open, owner.alias, 'atelier', time);
    const buy = (key: string, revision = read().revision) =>
      runOrder(open, owner, orderOf({ desk: 'market', id: 'atelier', order: { key, revision } })!, time);
    const { items, revision } = read();
    const suit = items[0]!.item,
      standard = items[2]!.item,
      finish = items[3]!.item;
    assert.ok(suit.kind === 'outfit' && standard.kind === 'skin' && finish.kind === 'skin' && isMovingSkin(finish.id));
    const start = crew().shards!;
    buy(marketKey(suit));
    worn.add(suit.id);
    assert.deepEqual(new Set(crew().market!.outfits), worn);
    const save = JSON.parse(withOutfits('{"wardrobe":{"headset":4,"outfit":1}}', crew().market!.outfits)) as {
      wardrobe: { headset: number; outfit: number };
    };
    assert.equal(save.wardrobe.headset, 4);
    assert.equal(
      save.wardrobe.outfit,
      [...worn].reduce((bits, n) => bits | (1 << n), 1),
    );
    assert.throws(() => buy(marketKey(suit)), /owned/);
    assert.throws(() => buy(marketKey(finish), revision), /changed/);
    buy(marketKey(standard));
    assert.equal(read().items[3]!.remaining, 1);
    buy(marketKey(finish));
    assert.equal(crew().shards, start - 75 - 40 - priceOf(standard));
    assert.throws(() => buy(marketKey(finish)), /Sold out/);
    assert.equal(countCargo(crew(), finish.id), 1);
    const apply = () =>
      runOrder(
        open,
        owner,
        orderOf({
          desk: 'workshop',
          order: { kind: 'skin', gun: serial, skin: finish.id, revision: gearDesk(open, owner.alias)!.revision },
        })!,
        time,
      );
    apply();
    assert.equal(countCargo(crew(), finish.id), 0);
    assert.throws(apply, /already applied/);
    assert.deepEqual(deployed(time), { ...plain, skin: finish.id });
    seen.add(finish.id);
  }
  assert.deepEqual(seen, new Set(movingSkins));
});

test('legacy Envoy receipts collapse to one paid slot and only valid wardrobe bits can unlock a cut', () => {
  const { open, owner, kept, crew } = crewOf(1);
  const serial = crewKeys(owner.alias).primary;
  const old = crew();
  old.market = { version: 1, patches: 0, glyphs: [], outfits: [3, 2, 8], weapons: [], lastPurchase: 0 };
  const raw = JSON.stringify(old);
  kept.set(serial, raw);
  assert.deepEqual(savedMarket(old, owner.alias)?.outfits, [2, 8]);
  assert.deepEqual(old.market.outfits, [3, 2, 8]);
  const file = recruitFile(open, owner.alias);
  assert.equal(file.aged, true);
  assert.deepEqual(file.crew!.market!.outfits, [2, 8]);
  assert.equal(kept.get(serial), raw);
  const board = marketDesk(open, owner.alias, 'atelier', marketDay);
  assert.equal(board.items[0]!.item.id, 2);
  assert.equal(board.items[0]!.owned, 1);
  file.write(file.crew!);
  assert.equal(recruitFile(open, owner.alias).aged, false);
  assert.deepEqual(crew().market!.outfits, [2, 8]);
  assert.equal(withOutfits('{}', [37, 9, 4, -24, 5.3]), '{}');
  assert.equal(withOutfits('{}', [3, 8, 37]), '{"wardrobe":{"headset":0,"outfit":260}}');
  assert.equal(outfitBits((1 << 3) | (1 << 2) | (1 << 10)), 1 << 2);
  for (const bad of [-1, NaN, Infinity, '255', 2.5, 2 ** 32 + 1]) assert.equal(outfitBits(bad), 0);
  for (const invalid of [[3, 3], [9], [37], [4], ['5']]) {
    kept.set(serial, JSON.stringify({ ...old, market: { ...old.market, outfits: invalid } }));
    assert.throws(crew, /unreadable/);
  }
});

test('the room can return a packed animated tin but cannot award one or add free units to a carried stack', () => {
  const lead = sent(crewOf(1).crew().soldiers[0]!);
  for (const kind of movingSkins) {
    const tin = { id: 'i1', kind, tier: 0, count: 1, x: 0, y: 0 };
    const pack = { id: lead.id, deployed: ['i1'], down: [tin] };
    const read = (item: unknown) => returnedPacks([{ ...pack, items: [item] }], [lead]);
    assert.ok(read(tin));
    assert.equal(read({ ...tin, id: 'field-l1' }), null);
    assert.equal(read({ ...tin, found: 1, count: 2 }), null);
  }
});

test('an old field-tin receipt and an animated tin stay independent across a failed sale, reload and UTC reset', () => {
  const { open, owner, crew, have } = crewOf(1);
  const last = now + marketDay - 1;
  const read = (time = last) => marketDesk(open, owner.alias, 'atelier', time);
  const motion = read().items[3]!.item;
  assert.ok(motion.kind === 'skin' && isMovingSkin(motion.id));
  const buy = (revision = read().revision, time = last) =>
    marketDesk(open, owner.alias, 'atelier', time, { key: marketKey(motion), revision });
  have((roster) => {
    roster.shards = 80;
    const trade = { day: Math.floor(now / marketDay), counts: { finish: 1 } };
    roster.market = { version: 1, patches: 0, glyphs: [], outfits: [], weapons: [], trade, lastPurchase: now };
    addCargo(roster, motion.id, 0, STACK_MOST, true);
  });
  const before = crew();
  assert.throws(() => buy(), /Storage limit/);
  assert.deepEqual(crew(), before);
  have((roster) => {
    roster.goods!.find(({ kind }) => kind === motion.id)!.count--;
  });
  assert.deepEqual(
    read()
      .items.slice(2)
      .map((offer) => offer.remaining),
    [0, 1],
  );
  const stale = read().revision;
  buy();
  assert.equal(countCargo(crew(), motion.id), STACK_MOST);
  assert.equal(crew().shards, 40);
  assert.throws(() => buy(stale), /changed/);
  assert.throws(() => buy(read().revision, last + 1), /changed/);
  assert.throws(() => buy(read(now).revision, now), /changed/);
  assert.deepEqual(
    read()
      .items.slice(2)
      .map((offer) => offer.remaining),
    [0, 0],
  );
  assert.deepEqual(
    read(last + 1)
      .items.slice(2)
      .map((offer) => offer.remaining),
    [1, 1],
  );
  assert.equal(crew().shards, 40);
});
