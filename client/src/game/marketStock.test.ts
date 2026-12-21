import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guns } from '../mission/arms/guns.ts';
import { factionKeys } from '../mission/scene/shared.ts';
import { lootName } from '../platform/loot.ts';
import { fieldFrag, marketNames } from '../platform/market.ts';
import { bannerIds, presets } from '../platform/marketBanners.ts';
import { defaults, options } from '../platform/portrait/look.ts';
import { marketStock } from './marketStock.ts';

const dayMs = 86_400_000;
test('the Convenience Market keeps the field utility stocked without an expiry', () => {
  const utility = marketStock('convenience', 0);
  assert.equal(new Set(Object.values(marketNames)).size, 4);
  assert.equal(utility.resetsAt, null);
  assert.deepEqual(utility.items, [{ kind: 'utility', id: 'medkit', name: lootName({ kind: 'medkit', tier: 0 }) }]);
  assert.deepEqual(utility, marketStock('convenience', 42 * dayMs));
});

const models = Object.fromEntries(
  factionKeys.map((id) => [id, [guns[id]!.name, id + ' II', id + ' III', id + ' IV', id + ' V', 'Gatling']]),
);
test('the Black Market stocks the issued Frag with or without a pledge', () => {
  const market = marketStock('black', 0);
  assert.equal(market.resetsAt, null);
  assert.deepEqual(market.items, [{ kind: 'throwable', ...fieldFrag }]);
  for (const pledge of factionKeys) assert.deepEqual(marketStock('black', dayMs, { models, pledge }), market);
});
test('the Armory requires an actual pledge and only a matching catalog can fill it', () => {
  assert.deepEqual(marketStock('armory', 0, { models }).items, []);
  assert.deepEqual(marketStock('armory', 0, { models, pledge: 'toString' as 'Crimson' }).items, []);
  for (const pledge of factionKeys) assert.deepEqual(marketStock('armory', 0, { pledge }).items, []);
  const partial = marketStock('armory', 0, {
    pledge: 'Jovian',
    models: { Crimson: ['Claret'], Jovian: ['', 'Firmament'] },
  });
  assert.deepEqual(
    partial.items.map((row) => row.kind === 'weapon' && row.variant),
    [2, 3],
  );
});

test('armory and tailor turn over together at midnight UTC, independent of local time and visits', () => {
  const turn = Date.UTC(2028, 1, 29);
  for (const id of ['armory', 'tailor'] as const) {
    const stock = (time: number) => marketStock(id, time, { models, pledge: 'Dorset' });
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
      const { items } = marketStock('armory', day * dayMs, { pledge, models });
      assert.equal(items.length, 4);
      const names = new Set<string>();
      for (const [i, item] of items.entries()) {
        assert.ok(item.kind === 'weapon');
        assert.equal(item.id, pledge);
        assert.equal(item.name, models[pledge]![Math.floor(item.variant / 2)]);
        assert.notEqual(item.name, 'Gatling');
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

test('the Tailor pairs each actual outfit with every non-starter glyph and never grants one by browsing', () => {
  const outfits = new Set(options.outfit);
  outfits.delete(options.outfit[defaults.outfit]!);
  const combinations = new Set<string>();
  const book = { earned: Object.freeze([1, 5]), outfits: Object.freeze([3]) };
  const size = outfits.size * (presets.length - 1);
  for (let day = 0; day < size; day++) {
    const stock = marketStock('tailor', day * dayMs, book);
    const [suit, glyph] = stock.items;
    assert.ok(suit?.kind === 'outfit' && glyph?.kind === 'glyph');
    assert.ok(outfits.has(suit.name));
    assert.equal(suit.id, options.outfit.indexOf(suit.name));
    assert.equal(suit.owned, suit.name === 'Envoy');
    assert.ok(glyph.id > 0);
    assert.equal(glyph.name, presets[glyph.id]![0]);
    assert.equal(glyph.owned, book.earned.includes(glyph.id));
    combinations.add(suit.name + '/' + glyph.name);
    const other = marketStock('tailor', day * dayMs);
    assert.deepEqual(
      other.items,
      stock.items.map(({ id, name, kind }) => ({ id, name, kind })),
    );
  }
  assert.equal(combinations.size, size);
  assert.deepEqual([...bannerIds(book.earned)], [0, 1, 5]);
});
