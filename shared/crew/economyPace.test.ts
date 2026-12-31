// How many missions everything a commander earns takes, from the game's own rolls and prices, so that no price or find
// can change the pace unseen.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creditsFor, findsAt } from '../missionPay.ts';
import { resale, yieldFor, type ItemKey } from './cargo.ts';
import { contents } from './fieldCargo.ts';
import { counters, marketKey, priceOf } from './market.ts';
import { stockFor } from './marketStock.ts';
import { upgradePlan } from './workshop.ts';
import { masteryLevels } from './mastery.ts';

/** What a commander who looks around brings home of what lies on the ground. */
const SHARE = 0.7;
const [NORMAL, GRIM] = [1, 4];
const ROLLS = 20_000;
/** What lies with one Alloy pile, on average. */
const lying = (worth: (item: ItemKey) => number) => {
  let sum = 0;
  for (let seed = 0; seed < ROLLS; seed++)
    for (const { item, count } of contents({ kind: 'alloy', seed })) sum += worth(item) * count;
  return sum / ROLLS;
};
const each = lying((item) => resale(item) ?? 0);
const stipend = (level: number) => creditsFor(level, { primary: true, won: true });
const salvage = (level: number) => findsAt(level).alloy * SHARE * each;
const income = (level: number) => stipend(level) + salvage(level);

test('salvage pays about as much as the mission does, and never takes its place', () => {
  for (const level of [0, 1, 2, 3, 4]) {
    const share = salvage(level) / stipend(level);
    assert.ok(share > 0.5 && share < 1, `${share.toFixed(2)} of the pay at difficulty ${level}`);
  }
});

test('the first goals come within an evening or two, and the last ones do not', () => {
  // The original staples cover seven berths, patch grades and the reserve upgrades.
  const { items } = stockFor('Dorset', 0);
  const supplies = items.filter(({ kind, id }) => kind === 'throwable' || kind === 'reserve' || id === 'medkit');
  const staples = 700 + supplies.reduce((sum, item) => sum + priceOf(item), 0);
  assert.equal(staples, 2330);
  assert.ok(staples / income(NORMAL) > 10 && staples / income(NORMAL) < 15);
  // A crew that goes straight to Rare gets both drones and the largest Ammo Box issue.
  const field = items.filter((item) => item.kind === 'utility' && item.id !== 'medkit' && item.tier === 2);
  assert.equal(
    field.reduce((sum, item) => sum + priceOf(item), 0),
    2400,
  );
  const grenades = items.filter((item) => item.kind === 'grenade' && item.tier === 2);
  const thrown = grenades.reduce((sum, item) => sum + priceOf(item), 0);
  assert.equal(thrown, 1800);
  assert.ok(thrown / income(NORMAL) > 8 && thrown / income(NORMAL) < 12);
  const mastered = 10 * masteryLevels.reduce((sum, { price }) => sum + price, 0);
  assert.ok(mastered / income(GRIM) > 100, 'mastering every model takes Credits for a hundred missions on Grim');
});

test('a gun asks for Materials that a crew of four has to go looking for, and has to spare', () => {
  const costs = { material: 0, highGrade: 0, anomalous: 0 };
  const weapon = { source: 'owned', id: 'g1', cap: 20, xp: 1000, perLevel: 1000, tier: 0, rarity: 'Common' } as const;
  for (let level = 1; level < 20; level++) {
    const plan = upgradePlan({ ...weapon, level, perks: [], upgrades: {} })!;
    costs[plan.item] += plan.cost;
  }
  // Each rank until it succeeds: the fifth try always does.
  for (let plus = 0; plus < 10; plus++)
    for (let failures = 0, reached = 1; failures < 5; failures++) {
      const plan = upgradePlan({ ...weapon, xp: 0, level: 20, plus, failures, perks: [], upgrades: {} })!;
      costs[plan.item] += reached * plan.cost;
      reached *= 1 - plan.chance / 100;
    }
  assert.deepEqual([costs.material, costs.highGrade, Math.round(costs.anomalous)], [120, 22, 33]);
  // Levels 2 to 10 take a gun that fires fifty rounds a mission sixty wins on Normal.
  const found = findsAt(NORMAL).alloy * SHARE * lying((item) => Number(item === 'material')) * 60;
  assert.ok(found > 4 * costs.material && found < 8 * costs.material, `${Math.round(found)} Materials`);
});

test('the best gun costs more than several missions pay', () => {
  const price = (tier: number) =>
    priceOf({ kind: 'weapon', id: 'Dorset', name: '', variant: 0, roll: { tier, archetype: 'low', lot: 'firstGun' } });
  assert.deepEqual([1, 2, 3, 4].map(price), [450, 750, 1200, 2000]);
  assert.ok(price(4) / income(GRIM) > 3);
});

test('no shop pays Shards, and nothing sold for them fights', () => {
  const kinds = new Set<string>();
  for (let day = 0; day < 60; day++)
    for (const id of counters)
      for (const item of stockFor(id, day * 86_400_000, { pledge: 'Dorset' }).items) {
        assert.ok(!('shards' in item), marketKey(item));
        kinds.add(item.kind);
      }
  assert.ok(kinds.has('outfit') && kinds.has('skin'));
  assert.ok(!yieldFor(4).some(([item]) => resale(item)), 'and a gun broken down is not salvage');
});
