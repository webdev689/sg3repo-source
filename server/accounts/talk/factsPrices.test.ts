import assert from 'node:assert/strict';
import { test } from 'node:test';
import { challenges } from '../../../shared/commanders.ts';
import { weaponPrice } from '../../../shared/crew/market.ts';
import { economy } from '../../../shared/crew/recruitRoster.ts';
import { lootTier } from '../../../shared/loot.ts';
import { creditsFor } from '../../../shared/missionPay.ts';
import { thousands } from './factsAsk.ts';
import { answers, offersTo } from './factsForTests.ts';

test('prices, pay and what missions hide are told from the shops and the missions', () => {
  answers([
    ['how much is a rare gun', 'price_gun'],
    ['whats a gun cost', 'price_gun'],
    ['how much for a vest', 'price_armor'],
    ['price of a legendary helmet', 'price_armor'],
    ['how much is a recruit', 'price_recruit'],
    ['what does it cost to hire someone new', 'price_recruit'],
    ['how much does a medpatch case cost', 'price_item'],
    ['cost of the frag pouch?', 'price_item'],
    ['how much are med drones', 'price_item'],
    ['whats an inferno cost', 'price_item'],
    ['how much to start a union', 'price_union'],
    ['how much is the union frigate', 'price_union'],
    ['what do outfits cost', 'price_looks'],
    ['how many people fit in a union', 'union_size'],
    ['what does a hard mission pay', 'pay'],
    ['how much do missions pay', 'pay'],
    ['what do we get paid if nobody makes it out', 'pay'],
    ['how many wins for a rare gun', 'pay_runs'],
    ['the gun is 500 and i have 140, how many missions until i can buy it at normal', 'pay_runs'],
    ['how many runs to get 360 credits on easy', 'pay_runs'],
    ['how much alloy is there on brutal', 'alloy_found'],
    ['whats different between hard and brutal', 'harder'],
    ['does brutal give better loot', 'harder'],
    ['odds of finding an isotope gun on grim', 'rare_odds'],
    ['does a grim win move the front more', 'front_push'],
    ['hello. what would a gun cost me please', 'price_gun'],
    ['can i afford a rare gun with 800', 'price_gun'],
    ['how much r frag slings', 'price_item'],
    ['scope price?', 'price_item'],
    ['how much do i need to hire 3 people', 'price_recruit'],
    ['what would another soldier set me back', 'price_recruit'],
    ['how much is armour', 'price_armor'],
    ['how much for an isotope gun', 'price_gun'],
    ['what do i get paid on grim', 'pay'],
    ['is it true brutal pays double normal', 'pay'],
    ['does normal pay more than easy', 'pay'],
    ['how many normal missions for a medpatch case', 'pay_runs'],
    ['the thing i want is 500. how many missions is that on normal', 'pay_runs'],
    ['where do i get alloy and how much is there', 'alloy_found'],
    ['is hard much harder or just better loot', 'harder'],
  ]);
});

test('every grade and every difficulty has the number the tables have', () => {
  for (const tier of [1, 2, 3, 4])
    answers([[`how much is a ${lootTier(tier)} gun`, 'price_gun', new RegExp(`^${thousands(weaponPrice(tier))} `)]]);
  for (const [level, name] of challenges.entries())
    answers([
      [`what does a ${name} mission pay`, 'pay', new RegExp(`^${creditsFor(level, { primary: true, won: true })} `)],
    ]);
});

test('what they have already counts', () => {
  const rare = weaponPrice(2);
  const win = creditsFor(1, { primary: true, won: true });
  answers([
    [`can i afford a rare gun with ${rare}`, 'price_gun', /^Yes/],
    [`can i afford a rare gun with ${rare - 1}`, 'price_gun', /^Not yet/],
    [`i have ${rare - win} how many missions for a rare gun`, 'pay_runs', /^1 win /],
    ['i want 500 and i make like 90 a run, how many runs is that', 'pay_runs', /^6 more runs/],
    ['how much to hire 3 people', 'price_recruit', new RegExp(`^${3 * economy.hire} `)],
  ]);
});

test('nothing is priced that the game does not sell', () => {
  for (const line of ['how much is a train ticket', 'my landlord wants more rent', 'how much does your ship cost'])
    assert.deepEqual(offersTo([line]), [], line);
});

test('a price list is no answer to what they have, or to which of theirs is cheaper', () => {
  const lines = ['how much would be left if i bought the cheaper one', 'i have 90 credits, is that bad'];
  for (const line of lines) assert.deepEqual(offersTo(['what does a vest cost', line]), [], line);
});
