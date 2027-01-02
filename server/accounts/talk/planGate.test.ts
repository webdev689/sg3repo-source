// What people say of their lives has jobs, orders and choices in it as well, and none of it is a plan for the two.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import { plan } from './plan.ts';
import { momentAs, said } from './talkForTests.ts';

const sureOf = (line: string, sure = 0) => {
  const reads = sure ? [{ move: 'family.sibling', sure }] : [];
  return Math.max(0, ...plan(momentAs(hear(line), reads, [], { line })).map((one) => one.sure));
};

test('what is no plan is left to others', () => {
  const others = [
    'my sister and i used to swap rooms every summer',
    'i made soup and then fell asleep on the couch',
    'do you like tea or coffee',
    'he says he will be home first',
    'two of us had the flu last week',
    'my boss wants the report before friday',
    'i left my keys at work again',
    'would you rather live by the sea or in the mountains',
    'everyone at school goes on the trip except me',
    'i will never forget that day',
    'first time i cooked for twelve people',
    'she left me and took the dog',
    'are you a real person or a bot',
    'that was way too close lol',
    'my dad says i park like i am landing a Panther',
    'i left a soldier behind once to keep my rifle',
    'my worry is they all leave and then the shop closes',
    'i am telling everyone about it tomorrow',
    'if i pass the exam my aunt buys me a bike',
    'did you choose that name or was it just given to you',
  ];
  for (const line of others) assert.ok(sureOf(line) <= 0.65, `${line}: ${sureOf(line)}`);
});

test('a plan out of nowhere is one, where it speaks of the game or of the two', () => {
  const plans = [
    'you take the left gate and i take the right one',
    'do we go brutal tonight or stay on hard',
    'camp first, then the relay, then home',
    'you drive, i shoot',
    'we got 6 kits. 2 for each gate',
    'if the breaker trips you reset it',
  ];
  for (const line of plans) assert.ok(sureOf(line) >= 0.8, `${line}: ${sureOf(line)}`);
});

test('a line that was surely taken for something else is not fought over', () =>
  assert.ok(sureOf('you take the left side of the bed and i take the right', 0.9) <= 0.5));

test('planets make a plan where they speak of going there, by their own names', () => {
  assert.ok(sureOf('ember first, thorn can wait') >= 0.8);
  const [offer] = plan(momentAs(hear('ember first, thorn can wait'), []));
  assert.match(offer!.say, /Ember first, then Thorn\./);
  assert.ok(sureOf('i heard mars was lost, and he died there') <= 0.3);
});

test('to have picked one of two things makes no plan of the next line', () => {
  const past = [said('you', 'do i call him or just wait'), said('me', 'Call him.', { move: 'plan.choose' })];
  const line = 'waiting it is. not leaving the couch tonight';
  const sure = plan(momentAs(hear(line), [], past, { line })).map((one) => one.sure);
  assert.ok(Math.max(0, ...sure) <= 0.3);
});
