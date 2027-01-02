import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commander } from './talkForTests.ts';
import { curly, tonesOf, voice } from './voice.ts';

const plain = { ...commander, nerve: 70, warmth: 60, loyalty: 30 };
const formal = { ...commander, nerve: 20, warmth: 30, loyalty: 95 };

test('temper decides the tone', () => {
  const warm = tonesOf({ ...commander, warmth: 95, nerve: 40 });
  assert.ok(warm.warm > warm.blunt && warm.warm > warm.dry);
  const cold = tonesOf({ ...commander, warmth: 10, nerve: 90 });
  assert.ok(cold.dry > cold.warm && cold.blunt > cold.playful);
  const shaken = tonesOf({ ...commander, mood: 'Shaken' });
  const elated = tonesOf({ ...commander, mood: 'Elated' });
  assert.ok(elated.playful > shaken.playful);
  for (const score of Object.values(tonesOf({ ...commander, warmth: 100, nerve: 100, mood: 'Elated' })))
    assert.ok(score >= 0 && score <= 1);
});

test('most commanders say it short', () => {
  const says: [string, string][] = [
    ['I do not know. It is late.', 'I don’t know. It’s late.'],
    ['I am awake. That is who I am.', 'I’m awake. That’s who I am.'],
    ['It is what it is.', 'It’s what it is.'],
    ['They will not wait. We cannot either.', 'They won’t wait. We can’t either.'],
    ['Yes, I am.', 'Yes, I am.'],
    ['Do not buy that.', 'Don’t buy that.'],
    ['Will you not tell me?', 'Will you not tell me?'],
  ];
  for (const [from, to] of says) assert.equal(voice(from, plain), to);
});

test('a formal one says it in full, and never in words nobody uses', () => {
  const says: [string, string][] = [
    ["I don't know. I'm late.", 'I do not know. I am late.'],
    ["We can't wait. You'll see.", 'We cannot wait. You will see.'],
    ["Won't work.", 'Will not work.'],
    ["I've got a bunk.", 'I have got a bunk.'],
    ["Don't you dare.", 'Don’t you dare.'],
    ["Didn't the vet say?", 'Didn’t the vet say?'],
    ["It's been a long day.", 'It’s been a long day.'],
  ];
  for (const [from, to] of says) assert.equal(voice(from, formal), to);
});

test('a talk keeps one manner whatever the mood turns to', () => {
  for (const mood of ['Shaken', 'Elated', 'Steady', 'Frustrated'])
    assert.equal(voice("I don't know.", { ...formal, mood }), 'I do not know.');
});

test('quotes are printed as the game prints them', () => {
  assert.equal(curly(`He said "no" and that's that.`), 'He said “no” and that’s that.');
  assert.equal(curly(`"Shorter". The crew's 'favorite'.`), '“Shorter”. The crew’s ‘favorite’.');
  assert.equal(curly("Tell 'em. Back in the '90s."), 'Tell ’em. Back in the ’90s.');
});
