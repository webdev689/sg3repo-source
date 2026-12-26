import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FOUNDRY_MODELS } from '../../../shared/armory.ts';
import { factionKeys } from '../mission/scene/shared.ts';
import { fieldFrag, marketNames } from '../../../shared/crew/market.ts';
import { bannerIds, presets } from '../../../shared/crew/marketBanners.ts';
import { commander, defaults, options } from '../../../shared/crew/look.ts';
import { marketStock } from './marketStock.ts';

const dayMs = 86_400_000;
test('the Market always stocks utility grades and throwables alongside rotating cosmetics', () => {
  const utility = marketStock('convenience', 0);
  assert.equal(new Set(Object.values(marketNames)).size, 4);
  assert.equal(utility.resetsAt, dayMs);
  assert.deepEqual(utility.items.slice(0, 2), [
    { kind: 'utility', id: 'medkit', tier: 1, name: 'Uncommon Medpatch' },
    { kind: 'utility', id: 'medkit', tier: 2, name: 'Rare Medpatch' },
  ]);
  assert.deepEqual(utility.items[2], { kind: 'throwable', id: fieldFrag.id, name: 'Frag pouch' });
  assert.deepEqual(utility.items.slice(0, 5), marketStock('convenience', 42 * dayMs).items.slice(0, 5));
});

test('the Black Market rotates weapons, parts and occasional skins with fresh stock at midnight', () => {
  assert.equal(
    marketStock('black', 0).items.some((item) => item.kind === 'weapon'),
    false,
  );
  for (const pledge of factionKeys) {
    const parts = new Set(),
      rarities = new Set(),
      skins = new Set(),
      models = new Set();
    for (let day = 0; day < 60; day++) {
      const stock = marketStock('black', day * dayMs, { pledge });
      assert.equal(stock.resetsAt, (day + 1) * dayMs);
      assert.equal(stock.items.filter((item) => item.kind === 'weapon').length, 2);
      assert.equal(stock.items.filter((item) => item.kind === 'part').length, 4);
      for (const item of stock.items) {
        if (item.kind === 'weapon') {
          assert.equal(item.id, pledge);
          models.add(item.name);
          assert.ok(item.roll);
        }
        if (item.kind === 'part') {
          parts.add(item.id);
          rarities.add(item.tier);
        }
        if (item.kind === 'skin') skins.add(item.id);
      }
    }
    assert.deepEqual([models.size, parts.size, rarities.size, skins.size], [5, 7, 5, 3]);
    assert.equal(
      marketStock('black', dayMs, { pledge }).items.some((item) => item.kind === 'skin'),
      false,
    );
  }
});
test('the Armory requires an actual pledge', () => {
  assert.deepEqual(marketStock('armory', 0, {}).items, []);
  assert.deepEqual(marketStock('armory', 0, { pledge: 'toString' as 'Crimson' }).items, []);
});

test('weapon and cosmetic racks turn over together at midnight UTC, independent of local time and visits', () => {
  const turn = Date.UTC(2028, 1, 29);
  for (const id of ['armory', 'black', 'convenience'] as const) {
    const stock = (time: number) => marketStock(id, time, { pledge: 'Dorset' });
    const prior = stock(turn - 1);
    assert.equal(prior.resetsAt, turn);
    const next = stock(turn);
    assert.notDeepEqual(next.items, prior.items);
    assert.deepEqual(next, stock(Date.parse('2028-02-28T19:00:00-05:00')));
    assert.deepEqual(next, stock(turn + dayMs - 1));
    assert.equal(next.resetsAt, turn + dayMs);
    assert.throws(() => stock(NaN), RangeError);
  }
});

test('each pledged Armory rotates two distinct models, all pairs and both frames without the orbital gun', () => {
  for (const pledge of factionKeys) {
    const pairs = new Set<string>();
    const frames = new Set<number>();
    for (let day = 0; day < 10; day++) {
      const { items } = marketStock('armory', day * dayMs, { pledge });
      assert.equal(items.length, 4);
      const names = new Set<string>();
      for (const [i, item] of items.entries()) {
        assert.ok(item.kind === 'weapon');
        assert.equal(item.id, pledge);
        assert.equal(item.name, FOUNDRY_MODELS[pledge][Math.floor(item.variant / 2)]);
        assert.equal(item.variant % 2, i % 2);
        if (i % 2) assert.equal(item.name, items[i - 1]!.name);
        names.add(item.name);
        frames.add(item.variant);
      }
      assert.equal(names.size, 2);
      pairs.add([...names].sort().join('/'));
    }
    assert.equal(pairs.size, 10);
    assert.equal(frames.size, 10);
  }
});

test('the Market pairs each actual outfit with every non-starter glyph and never grants one by browsing', () => {
  const outfits = new Set(options.outfit);
  for (const { outfit } of [defaults, commander]) outfits.delete(options.outfit[outfit]!);
  const combinations = new Set<string>();
  const book = { earned: Object.freeze([1, 5]), outfits: Object.freeze([3]) };
  const size = outfits.size * (presets.length - 1);
  for (let day = 0; day < size; day++) {
    const stock = marketStock('convenience', day * dayMs, book);
    const [suit, glyph] = stock.items.slice(-2);
    assert.ok(suit?.kind === 'outfit' && glyph?.kind === 'glyph');
    assert.ok(outfits.has(suit.name));
    assert.equal(suit.id, options.outfit.indexOf(suit.name));
    assert.equal(suit.owned, suit.name === 'Envoy');
    assert.ok(glyph.id > 0);
    assert.equal(glyph.name, presets[glyph.id]![0]);
    assert.equal(glyph.owned, book.earned.includes(glyph.id));
    combinations.add(suit.name + '/' + glyph.name);
    const other = marketStock('convenience', day * dayMs);
    assert.deepEqual(
      other.items.slice(-2),
      stock.items.slice(-2).map(({ id, name, kind }) => ({ id, name, kind })),
    );
  }
  assert.equal(combinations.size, size);
  assert.deepEqual([...bannerIds(book.earned)], [0, 1, 5]);
});
