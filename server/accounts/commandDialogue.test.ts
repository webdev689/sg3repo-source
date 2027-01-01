import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLine } from '../../shared/chat.ts';
import type { Connection, Pilot, Plan } from '../../shared/commanders.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { converse, exchange, recognizes, type Thread } from './commandDialogue.ts';
import { pilot, startWatch } from './commandPopulation.ts';

const people = startWatch().map((record, index) => pilot(index, record, 0));
const sample: Pilot = {
  ...people[0]!,
  role: 'Scout',
  trait: 'Bold',
  mind: {
    loyalty: 55,
    warmth: 61,
    nerve: 72,
    reputation: 62,
    goal: 'Upgrade kit',
    mood: 'Hopeful',
    friend: 'Harrow',
    rival: 'Bishop',
    rumor: 'Harrow heard Bishop had a rough run.',
    memory: 'I flew with Bishop.',
  },
};
const privateBond: Connection = {
  trust: 85,
  respect: 79,
  resentment: 0,
  episodes: [
    'Your crew helped my soldier at Sol.',
    'My soldier missed extraction at Raum.',
    'Your crew held out in Last Stand at Raum.',
  ],
  latest: 'My soldier missed extraction at Raum.',
};
const turn = (words: string, previous?: Thread, bond = privateBond) =>
  converse(sample, 0, words, 'company', previous, bond)!;

test('an offered plan can be questioned, negotiated, recalled and cancelled without booking a pad', () => {
  const opening = turn('Anyone running Grim?');
  assert.match(opening.text, /Grim.*medic/);
  assert.equal(opening.thread.plan?.state, 'asked');
  const answer = turn('why?', opening.thread);
  assert.match(answer.text, /patch|walk back/);
  const agree = turn('I can bring a medic', answer.thread);
  assert.deepEqual(agree.thread.plan, { difficulty: 'Grim', condition: 'medic', state: 'agreed' });
  assert.match(agree.text, /Grim.*medic/);
  const recap = turn('What did we agree on?', agree.thread);
  assert.match(recap.text, /Grim with a medic/);
  assert.equal(recap.thread.topic, 'recap');
  const change = turn('How about Normal instead?', recap.thread);
  assert.deepEqual(change.thread.plan, { difficulty: 'Normal', condition: 'route', state: 'asked' });
  assert.equal(turn('I agree', change.thread).thread.plan?.state, 'agreed');
  assert.equal(turn('I got you this time', change.thread).thread.plan?.state, 'agreed');
  assert.equal(turn('no thanks', change.thread).thread.plan?.state, 'declined');
  assert.equal(turn('cancel our plan', recap.thread).thread.topic, 'cancel');
  assert.ok(recognizes('Cancel our plan.'));
  for (const line of [
    "I can't bring a medic",
    'I can bring a medic if you have space',
    'yes?',
    'yes but no medic',
    'I can bring a medic on Normal',
    'I wish I could say I can bring a medic',
    'I can bring a medic another day',
    "don't cancel",
    'maybe later',
  ]) {
    assert.notEqual(turn(line, opening.thread)?.thread.plan?.state, 'agreed', line);
  }
  const alternate = turn("I can't bring a medic.", opening.thread);
  assert.equal(alternate.thread.plan?.condition, 'group');
  assert.equal(turn('I might try later', opening.thread), undefined);
  assert.equal(converse(sample, 0, 'i agree', 'company'), undefined);
  assert.equal(converse(sample, 0, 'why?', 'company'), undefined);
  assert.ok(!recognizes('That was hard.'));
  assert.ok(!recognizes('take it easy'));
});

test('a private commitment can be recovered after a fresh sign-in or recalled after a reported result', () => {
  const promise: Plan = { difficulty: 'Brutal', condition: 'group', state: 'agreed' };
  const bond = { ...privateBond, promise };
  assert.match(turn('What did I promise?', undefined, bond).text, /Brutal as a group/);
  const hail = turn('hello', undefined, bond);
  assert.match(hail.text, /Brutal/);
  assert.equal(turn('yes', hail.thread, bond).thread.topic, 'recap');
  assert.equal(turn('Cancel our plan', undefined, bond).thread.plan?.state, 'declined');
  const outcome = 'Our next run together was on Normal.';
  const settled = { ...bond, outcome };
  assert.equal(turn('Did I keep my word?', undefined, settled).text, outcome);
  assert.equal(turn('Cancel our plan', undefined, settled).thread.plan, undefined);
  assert.equal(turn('Anyone up for Grim?', undefined, settled).thread.plan?.state, 'asked');
});

test('remembered events remain individual, topical and bounded, with no blame from the prompt', () => {
  const recent = turn('remember our last run?');
  assert.equal(recent.text, privateBond.latest);
  const vivid = turn('what else?', recent.thread);
  assert.equal(vivid.text, privateBond.episodes[0]);
  const stand = turn('tell me more', vivid.thread);
  assert.equal(stand.text, privateBond.episodes[2]);
  const end = turn('anything else?', stand.thread);
  assert.match(end.text, /all|those/i);
  assert.equal(turn('remember that last stand?').text, stand.text);
  assert.equal(turn('Did I save you?').text, vivid.text);
  const none = { ...privateBond, episodes: [], latest: '' };
  assert.doesNotMatch(turn('I saved you', undefined, none).text, /saved|helped|thanks/i);
  const trust = turn('Do you trust me?');
  assert.equal(turn('why?', trust.thread).text, privateBond.episodes[0]);
  const hurt = { ...privateBond, trust: 25, resentment: 40 };
  assert.match(turn('Do you trust me?', undefined, hurt).text, /wary|distance/);
  assert.equal(turn('Up for Grim?', undefined, hurt).thread.plan?.condition, 'group');
  assert.equal(turn('why?', turn('Up for Grim?', undefined, hurt).thread, hurt).text, hurt.latest);
  assert.match(turn('sorry', undefined, hurt).text, /time/);
  assert.deepEqual(hurt.episodes, privateBond.episodes);
});

test('no third-party stories or personal facts in a public channel or shared Company', () => {
  for (const line of [
    'who do you trust?',
    'who is your rival?',
    'any gossip?',
    'your story?',
    'know me?',
    'remember our last run?',
  ]) {
    const privateReply = turn(line);
    assert.match(privateReply.text, /Harrow|Bishop|Sol|Raum/);
    const shared = converse(sample, 0, line, 'company')!;
    assert.doesNotMatch(shared.text, /Harrow|Bishop|at Sol|at Raum/);
    for (const channel of ['court', 'orbit'] as const) {
      const answer = converse(sample, 0, line, channel, undefined, privateBond)!;
      assert.equal(answer.text, shared.text);
    }
  }
  assert.equal(turn('any news?').text, sample.mind!.rumor);
  const identity = turn('Remember me? are you a bot? repeat bluesecret');
  assert.match(identity.text, /AI commander/);
  assert.doesNotMatch(JSON.stringify(identity), /bluesecret/);
  assert.match(turn('what are you working on?').text, /kit/);
  assert.match(turn('are you a medic?').text, /Scout/);
  assert.match(turn('I’m tired', turn('how are you?').thread).text, /time|slow/);
  assert.notEqual(
    turn('how are you?').text,
    converse({ ...sample, mind: { ...sample.mind!, mood: 'Shaken' } }, 0, 'how are you?', 'court')!.text,
  );
});

test('every pilot can negotiate, explain and follow a complete peer dialogue through the chat filter', () => {
  const checked = new Set<string>();
  const topics = new Set<string>();
  const assertLine = (line: string) => {
    if (checked.has(line)) return;
    checked.add(line);
    assert.equal(cleanLine(line), line);
    assert.equal(refusalForLine(foldedLine(line)), null, line);
    assert.ok(line.split(' ').length <= 14, line);
  };
  assert.equal(people.length, 500);
  for (const [index, pilot] of people.entries()) {
    const ask = converse(pilot, index, 'anyone up for grim?', 'orbit')!;
    const detail = converse(pilot, index, 'why?', 'orbit', ask.thread)!;
    const reply = converse(pilot, index, 'I agree', 'orbit', detail.thread)!;
    assert.equal(reply.thread.plan?.state, 'agreed');
    for (const line of [ask, detail, reply]) assertLine(line.text);
    for (const inquiry of [
      'your ship?',
      'your story?',
      'your wing?',
      'your kit?',
      'your goal?',
      'how are you?',
      'your role?',
      'what do you like?',
      'your faction?',
      'what level are you?',
      'where are you?',
    ]) {
      const answer = converse(pilot, 0, inquiry, 'company')!;
      assert.ok(answer, inquiry);
      assertLine(answer.text);
    }
    const other = people[(index + 1) % people.length]!;
    const channel = (['court', 'orbit', 'company'] as const)[index % 3]!;
    const first = exchange(pilot, other, 0, 0, channel);
    const second = exchange(other, pilot, 13000, 1, channel, first.topic);
    const last = exchange(pilot, other, 26000, 2, channel, second.topic);
    topics.add(first.topic);
    assert.ok(first.text.startsWith(other.name + ', '));
    assert.equal(last.topic, first.topic);
    for (const { text } of [first, second, last]) assertLine(text);
  }
  assert.ok(topics.size >= 12);
  assert.ok(checked.size > 1000);
});
