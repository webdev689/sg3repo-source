import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';

const feel = (line: string) => hear(line).feel;

test('good lines sound good and bad ones bad', () => {
  for (const line of [
    'we got the flat!!',
    'i love it',
    'its a boy!',
    'best day ever',
    'she said yes',
    'vet says all clear',
  ])
    assert.ok(feel(line) > 0.3, line);
  for (const line of [
    'my cat died',
    'i failed again',
    'she hasnt touched her food',
    'im so lonely',
    'he let me go today',
  ])
    assert.ok(feel(line) < -0.3, line);
});

test('"not" turns a word round', () => {
  assert.ok(feel('not bad at all') > 0);
  assert.ok(feel('im not happy') < 0);
  assert.ok(feel('we didnt make it') < -0.3);
  assert.ok(feel('that wasnt fun') < 0);
});

test('a joke, a mix and a plain line stay near the middle', () => {
  for (const line of [
    'lol im so dead',
    'sad but happy for her',
    'the door is on the left',
    'good night',
    'what is that',
  ])
    assert.ok(Math.abs(feel(line)) < 0.45, `${line} ${feel(line)}`);
});

test('a feeling is never past its ends', () => {
  for (const line of ['love '.repeat(50), 'awful '.repeat(50)]) assert.ok(Math.abs(feel(line)) <= 1);
});

test('a line that puts something right', () => {
  for (const line of [
    'wait no, its tuesday',
    '*15th',
    'scrap that',
    'i meant the other one',
    'sorry, i mean thursday',
    'actually make it 9.30',
    'no wait it was Joe',
    'its his wrist not his hip',
    'changed my mind, you drive',
    'i read it wrong',
    'my mistake',
  ])
    assert.ok(hear(line).corrects, line);
});

test('a line that only sounds like it', () => {
  for (const line of [
    'wait are you a bot',
    'i meant it',
    'actually i love it',
    'wait for me',
    'dont forget the milk',
    'im not sorry',
    'she is not here',
    'no',
    'what did i do wrong',
  ])
    assert.ok(!hear(line).corrects, line);
});
