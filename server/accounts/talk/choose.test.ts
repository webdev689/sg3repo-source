import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choose } from './choose.ts';
import { commander, heardAs, momentAs, said } from './talkForTests.ts';
import type { Offer } from './types.ts';

const offer = (say: string, sure: number, more: Partial<Offer> = {}): Offer => ({
  say,
  sure,
  mark: { move: 'a.b', reply: 0 },
  ...more,
});
const here = momentAs(heardAs('what now'), []);
/** What is chosen over many seeds, so that luck alone never passes a test. */
const chosen = (offers: Offer[], moment = here) => {
  const all = new Set<string>();
  for (let seed = 0; seed < 40; seed++) all.add(choose(offers, { ...moment, ask: { ...moment.ask, seed } }).say);
  return all;
};

test('the surest answer comes first', () => {
  const offers = [offer('Nine.', 0.9), offer('Ember.', 0.6, { news: true, tone: 'warm' })];
  assert.deepEqual([...chosen(offers)], ['Nine.']);
});

test('among answers about as sure, temper, news and what was said lately decide, and luck the rest', () => {
  assert.equal(chosen([offer('One.', 0.8), offer('Two.', 0.8)]).size, 2);
  const warm = { ...here, ask: { ...here.ask, self: { ...commander, warmth: 100, nerve: 0 } } };
  assert.deepEqual(
    [...chosen([offer('Go.', 0.8, { tone: 'blunt' }), offer('Here.', 0.8, { tone: 'warm' })], warm)],
    ['Here.'],
  );
  const past = [said('me', 'The galley burned the noodles again.')];
  const lately = [offer('More noodles from the galley.', 0.8), offer('Quiet watch here.', 0.8)];
  assert.deepEqual([...chosen(lately, momentAs(heardAs('hi'), [], past))], ['Quiet watch here.']);
});

test('a library reply gives way to the part that answers its move', () => {
  const part = offer('The van is on the 15th.', 0.7, { mark: { move: 'recall.what' } });
  const spare = offer('You have not said.', 0.9, { mark: { move: 'recall.what', reply: 2 } });
  assert.deepEqual([...chosen([spare, part])], ['The van is on the 15th.']);
});
