import assert from 'node:assert/strict';
import { test } from 'node:test';
import library from './library/facts.json' with { type: 'json' };
import { facts, TOPICS } from './facts.ts';
import { askedOf } from './factsAsk.ts';
import { answers, offersTo } from './factsForTests.ts';
import { heardAs, momentAs } from './talkForTests.ts';

test('every move the code answers has a library of its own for when it cannot, and the other way round', () => {
  assert.deepEqual(TOPICS.map(({ move }) => move).sort(), Object.keys(library).sort());
});

test("talk that is not about the game's numbers is left alone", () => {
  const lines = [
    'how much damage did the boss do to my car',
    'my sister has two cats and a tortoise',
    'who has the kids this weekend',
    'how much is a train ticket to leeds',
    'we lost the match last night, 3 of 5 sets',
    'i need one more coffee and then its bedtime',
    'how long does it take to heal a broken leg',
    'what does your mum do',
    'did you win anything today',
    'i got promoted at work today',
    'who is winning the football',
    'how many people are coming to the party',
    'the storm took our fence down',
    'how much sleep did you get',
    'what kind of music do you like',
    'i have a level 3 exam tomorrow how long should i study',
    'my landlord wants more rent, how much is normal',
    'whats the best gun for beginners',
    'ok thanks',
    'how are things on your ship',
    'how close are you to your crew',
    'where is the kettle',
    'what rank are you',
    'how many battles have you been in',
    'any news',
    'my union has 40 people and its the same 3 doing everything',
    'you make it sound easy',
  ];
  for (const line of lines) assert.deepEqual(offersTo([line]), [], line);
});

test('a short follow-up keeps the question and changes what it is about', () => {
  answers([
    ["who's holding thorn // and ember", 'planet_holder', /Ember/],
    ['how much is a rare gun // and a legendary', 'price_gun', /Legendary/],
    ['what does hard pay // what about grim', 'pay', /Grim/],
  ]);
});

test('what the words do not show the reader may, and it is no surer than the reader was', () => {
  const line = 'do the rewards get any nicer on brutal';
  assert.deepEqual(offersTo([line]), []);
  const [offer] = offersTo([line], { reads: [{ move: 'facts.harder', sure: 0.7 }] });
  assert.equal(offer?.sure, 0.7);
  assert.match(offer.say, /^Brutal pays/);
});

test('no topic breaks on a line that is not its own', () => {
  for (const line of ['hm', 'is it allowed', 'the claret on ember for 500', 'what about hard and a rare helm']) {
    const [asked] = askedOf(momentAs(heardAs(line), []));
    for (const { say } of TOPICS) assert.doesNotThrow(() => say(asked!), line);
  }
});

test('the same answer is not given twice where there is another way to say it', () => {
  const [first] = offersTo(['how much is a recruit']);
  const [second] = offersTo(['how much is a recruit', 'how much is a recruit']);
  assert.notEqual(first?.say, second?.say);
});

test('with no war to look at there is no answer about it', () => {
  const scene = { now: 0, planets: [], fronts: [] };
  for (const line of ['who holds ember', 'any war news', 'where is the axis now'])
    assert.deepEqual(facts(momentAs(heardAs(line), [], [], { scene })), [], line);
});
