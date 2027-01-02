// A commander asked to choose takes a side in plain words, with a reason, and keeps to it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hear } from './hear.ts';
import { plan } from './plan.ts';
import { commander, momentAs, said } from './talkForTests.ts';

const heard = (speaker: 'you' | 'me', text: string, move?: string) => ({
  ...said(speaker, text, move ? { move } : undefined),
  heard: hear(text),
});
const offers = (line: string, past: ReturnType<typeof heard>[] = [], nerve = 50) =>
  plan(momentAs(hear(line), [{ move: 'plan.choose', sure: 0.9 }], past, { line, self: { ...commander, nerve } })).map(
    ({ say }) => say,
  );

test('the side taken is one of the two, in words that stand by themselves', () => {
  const rows: [line: string, one: RegExp][] = [
    ['quiet or loud, you tell me', /^(?:Quiet|Loud)(?:\.|, )/],
    ['Would you rather we took the high road or the low one?', /^The (?:high road|low one)(?:\.|, )/],
    ['should we wait for the ride or go back for the crate', /^(?:Wait for the ride|Go back for the crate)(?:\.|, )/],
    ['do we stay in this room or push to the next', /^(?:Stay in this room|Push to the next)(?:\.|, )/],
    ['is it better we go now or after the patrol', /^(?:Go now|After the patrol)(?:\.|, )/],
    ['hold here or move up, whats ur call', /^(?:Hold|Move up)(?:\.|, )/],
    ['split up or stay together in there', /^(?:Split up|Stay together)\b/],
    ['should i go up there or stay down', /^(?:Go up there|Stay down)(?:\.|, )/],
  ];
  for (const [line, one] of rows)
    for (const nerve of [10, 50, 90]) {
      const says = offers(line, [], nerve);
      assert.ok(says.length, line);
      for (const say of says) assert.match(say, one, `${line} at ${nerve}`);
    }
});

test('a job offered to either of them goes to one of the two', () => {
  for (const line of ['shall i press it or will you', 'Would you take the lantern, or shall I?', 'who pulls the lever'])
    for (const say of offers(line)) assert.match(say, /^(?:Me|You|I will)\b/, line);
});

test('asked again, they keep to what they said', () => {
  const past = [heard('you', 'bridge or tunnel'), heard('me', 'The tunnel. Less to go wrong that way.', 'plan.choose')];
  for (const say of offers('so which one', past)) assert.match(say, /\btunnel\b/);
  for (const say of offers('why', past)) assert.doesNotMatch(say, /\bbridge\b/);
});

test('a choice of days or hours is no matter of taste', () => {
  for (const line of ['was it 7 or 8 we said', 'is it today or did i mix it up', 'when was it, before or after dinner'])
    assert.deepEqual(offers(line), [], line);
});
