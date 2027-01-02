import assert from 'node:assert/strict';
import { test } from 'node:test';
import { react, reactions } from './react.ts';
import { heardAs, momentAs, said } from './talkForTests.ts';
import type { HeardTurn, Moment, Question } from './types.ts';

const question: Question = { wants: 'yes', about: [], of: 'other', recalls: false };
const line = (text: string, wants: Record<string, number> = {}, feel = 0, past: HeardTurn[] = []): Moment => ({
  ...momentAs(heardAs(text, text.endsWith('?') ? { questions: [question] } : {}), [], past),
  sense: { about: {}, feel, wants },
});
const first = (moment: Moment) => reactions(moment)[0]!.move;

test('a question has the answer that its own words ask for, whatever it is about', () => {
  for (const [asked, move] of [
    ['and you?', 'short.and_you'],
    ['my sister moved out. what about you?', 'short.and_you'],
    ['what would you do in my place?', 'short.would_you_do'],
    ['would you live in a windmill?', 'react.would'],
    ['should i sell the boat?', 'react.should'],
    ['is that too weird?', 'react.sure'],
    ['what do you think of my plan for the attic?', 'react.think'],
    ['how do you even know that?', 'short.how_know'],
    ['what if the bridge is gone?', 'react.what_if'],
    ['have you ever seen a heron?', 'react.ever'],
    ['do you know who painted it?', 'react.fact'],
    ['do you like herons?', 'react.you'],
    ['how many herons are there?', 'react.many'],
    ['why do herons stand on one leg?', 'react.why'],
    ['which of them is the oldest?', 'react.fact'],
  ] as const)
    assert.equal(first(line(asked)), move, asked);
});

test('only the last thing asked counts, and nothing said is taken for a question', () => {
  assert.equal(first(line('do you like herons? i saw one. should i tell my mom?')), 'react.should');
  assert.equal(first(line('i would sell it if i were you', { told: 0.6 })), 'react.told');
});

test('kinds of line that want the same back each other up', () => {
  // No kind of line is likely, but most of them want comfort.
  const moment = line('the whole week went like that', { comfort: 0.5, laugh: 0.2, told: 0.3 }, -0.8);
  assert.deepEqual(
    reactions(moment).map(({ move }) => move),
    ['react.comfort', 'react.told', 'react.groan'],
  );
  const [comfort, told] = reactions(moment);
  assert.ok(comfort!.sure > told!.sure && comfort!.sure < 0.62, `${comfort!.sure}`);
});

test('a question wants an answer before a reaction, and a statement a reaction before an answer', () => {
  const wants = { how: 0.5, groan: 0.5 };
  assert.equal(first(line('which way round does it go?', wants)), 'react.how');
  assert.equal(first(line('it goes the wrong way round', wants)), 'react.groan');
});

test('how a line sounds, and words that leave no doubt, tell what it wants', () => {
  const wants = { cheer: 0.5, groan: 0.5 };
  assert.equal(first(line('guess what came today', wants, 0.8)), 'react.cheer');
  assert.equal(first(line('guess what came today', wants, -0.8)), 'react.groan');
  assert.equal(first(line('my grandma died on sunday', { told: 0.5, worry: 0.4 })), 'react.grief');
  assert.equal(first(line('brb, the door', { told: 0.6, bye: 0.3 })), 'react.away');
});

test('with nothing at all to go by there is still an answer that fits', () => {
  for (const text of ['blorp', 'zzkt vmm?', '', '?'])
    for (const { say, mark } of react(line(text))) {
      assert.ok(say, text);
      assert.match(mark.move, text.endsWith('?') ? /^react\.fact$/ : /^react\.told$/, text);
    }
});

test('a long talk hears every reaction of a kind before it hears one again', () => {
  const past: HeardTurn[] = [];
  const heard = new Set<string>();
  for (let turn = 0; turn < 30; turn++) {
    const [offer] = react(line('the bus was late again', { groan: 1 }, -0.5, past));
    assert.ok(!heard.has(offer!.say), `${turn}: ${offer!.say}`);
    heard.add(offer!.say);
    past.push(said('you', 'the bus was late again'), said('me', offer!.say, offer!.mark));
  }
});
