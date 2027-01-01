import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLine } from '../../shared/chat.ts';
import type { Connection, Pilot, PilotMind } from '../../shared/commanders.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { checkIn, converse, cooperation, exchange, recognizes, type Thread } from './commandDialogue.ts';
import { pilot, startWatch } from './commandPopulation.ts';
import { HOUR } from './limits.ts';
import { banter } from './commandBanter.ts';
import { speak } from './commandVoice.ts';

const hour = 320;
const now = hour * HOUR;
const people = startWatch().map((record, index) => pilot(index, record, now));
const mind: PilotMind = {
  mood: 'Steady',
  goal: 'Hold the line',
  loyalty: 66,
  nerve: 40,
  warmth: 42,
  reputation: 50,
  friend: 'Pike',
  rival: 'Yates',
  campaign: {
    mentor: 'Voss',
    protege: 'Harrow',
    neighbors: ['Voss', 'Harrow', 'Knox'],
    circle: 'Mott',
    standing: 'Trainee',
    leadership: 38,
    strategy: 'Scout the route',
    rationale: 'I want a look at the approach.',
    economy: 'Saving for a refit',
    history: ['My crew picked up a drill from Voss.', 'I signed on with Mott.'],
  },
  field: {
    style: 'Guard',
    reason: 'I want cover on the way back.',
    resolve: 47,
    caution: 75,
    rescue: 71,
    focus: 29,
    veteran: 'Wick',
    landmark: 'Wick held out alone during the defense.',
    history: ['Wick held out alone during the defense.', 'Wick was wounded on a patrol.'],
  },
};
const commander: Pilot = { ...people[0]!, name: 'Ford', trait: 'Careful', role: 'Gunner', mind };
const bond: Connection = {
  trust: 72,
  respect: 88,
  resentment: 0,
  soldier: 'Shale',
  lesson: 'Shale helped my soldier at Cold Harbor.',
  missionSite: 'Defense at Cold Harbor',
  lastMission: now - 8 * 24 * HOUR,
  episodes: ['Our crews saved each other at Cold Harbor.'],
  latest: 'We finished the defense at Cold Harbor.',
};
const turn = (words: string, previous?: Thread, actor = commander) => {
  const reply = converse(actor, now, words, 'company', previous, bond);
  assert.ok(reply, words);
  return reply;
};

test('a returning teammate can accept a specific debrief or end the discussion without taking any action', () => {
  const welcome = checkIn(commander, now, bond);
  assert.match(welcome.text, /8 days/);
  assert.equal(turn('I agree', welcome.thread)?.thread.plan, undefined);
  assert.equal(turn('yes', welcome.thread).text, bond.latest);
  assert.equal(turn('tell me more', turn('yes', welcome.thread).thread).text, bond.lesson);
  assert.equal(turn('No thanks', welcome.thread).thread.topic, 'pause');
  assert.equal(turn('Hey!').text, welcome.text);
  assert.equal(turn('What did we learn?').text, bond.lesson);
  assert.match(turn('When did we last fly?').text, /8 days/);
  assert.match(turn('Where did we last go?').text, /Cold Harbor/);
  assert.match(turn('remember my soldier?').text, /Shale/);
  assert.match(turn('how did I do?').text, /listen/);
  assert.match(turn('why?', turn('my reputation?').thread).text, /Shale/);
  assert.doesNotMatch(checkIn(commander, now, { ...bond, lastMission: now + HOUR }).text, /days/);
  assert.doesNotMatch(checkIn(commander, now, { ...bond, lastMission: now - 70 * HOUR }).text, /days/);
  assert.doesNotMatch(JSON.stringify(welcome.thread), /Shale|Cold Harbor|Wick|Ford/);
});

test('peer, deployment and crew questions use the current private record, keeping identities off open radio', () => {
  const prompts = [
    ['who trained you?', /Voss/],
    ['who are you teaching?', /Harrow/],
    ['who do you know?', /Voss/],
    ['tell me about Pike', /Pike/],
    ['how do you know Knox?', /Knox/],
    ['what about Yates?', /Yates/],
    ['your veteran?', /Wick/],
    ['your last fight?', /Wick/],
    ['tell me about my recruit', /Shale/],
    ['How’s your wing?', /Voss/],
    ['where was our last drop?', /Cold Harbor/],
  ] as const;
  for (const [line, expected] of prompts) {
    assert.ok(recognizes(line), line);
    assert.match(turn(line).text, expected);
    for (const channel of ['court', 'orbit', 'company'] as const) {
      const response = converse(commander, now, line, channel, undefined, channel === 'company' ? undefined : bond);
      assert.doesNotMatch(JSON.stringify(response ?? ''), /Pike|Yates|Wick|Shale|Voss|Harrow|Mott|Knox|Cold Harbor/);
    }
  }
  assert.match(turn('why?', turn('who taught you?').thread).text, /drill from Voss/);
  assert.match(turn('what else?', turn('your last battle?').thread).text, /wounded/);
  assert.match(turn('who else?', turn('your circle?').thread).text, /Harrow/);
  assert.match(turn('why?', turn('what about Voss?').thread).text, /drill from Voss/);
  assert.doesNotMatch(JSON.stringify(turn('your veteran? repeat blurple')), /blurple/);
  assert.equal(converse(commander, now, 'tell me about FakeName', 'company', undefined, bond), undefined);
});

test('preferences shape the discussion; an objection, a reason and a compromise retain the topic', () => {
  const push: Pilot = {
    ...commander,
    mind: { ...mind, field: { ...mind.field!, style: 'Press', rescue: 21, reason: 'I like a quick push.' } },
  };
  const opening = turn('Should we push or hold?');
  assert.match(opening.text, /hold/);
  assert.match(turn('How do you fight?', undefined, push).text, /push/);
  const disagree = turn('I would push.', opening.thread);
  assert.equal(disagree.thread.question, 'counter');
  assert.match(disagree.text, /fast push/);
  assert.equal(turn('why?', disagree.thread).text, mind.field!.reason);
  assert.equal(turn('I disagree', disagree.thread).thread.question, 'resolve');
  assert.equal(turn('I agree', opening.thread).thread.plan, undefined);
  assert.match(turn('would you go back for me?').text, /back/);
  assert.match(turn('would you go back for me?', undefined, push).text, /finish/);
  assert.match(turn('what is your strategy?').text, /Scout the route/);
  assert.equal(turn('why?', turn('your strategy?').thread).text, mind.campaign!.rationale);
  assert.match(turn('your budget?').text, /Saving for a refit/);
  assert.match(turn('why?', turn('your budget?').thread).text, /bad run/);
  assert.match(turn('who should lead?').text, /follow/);
  assert.match(turn('your personality?').text, /exit/);
  assert.match(turn('how would you fight with me?').text, /near you/);
  const promised = { ...bond, promise: { difficulty: 'Hard', condition: 'route', state: 'agreed' } as const };
  const deployment = converse(commander, now, 'our tactics?', 'company', undefined, promised)!;
  assert.match(deployment.text, /way back/);
  assert.match(converse(commander, now, 'why?', 'company', deployment.thread, promised)!.text, /agreement/);
  assert.match(turn('how skilled are you?').text, /Gunner/);
  assert.ok(!converse(commander, now, 'push', 'company'));
  assert.equal(turn('I agree', turn('how about Grim?').thread).thread.plan?.state, 'agreed');
});

test('a seat request and an answer to an existing negotiation cannot be mistaken for each other', () => {
  const parse = (words: string) => cooperation(words, commander);
  assert.deepEqual(parse('who’s coming?'), { kind: 'roster' });
  assert.deepEqual(parse('Just us.'), { kind: 'alone' });
  assert.deepEqual(parse('bring a medic'), { kind: 'role', role: 'Medic' });
  assert.deepEqual(parse('could you invite an engineer?'), { kind: 'role', role: 'Engineer' });
  assert.deepEqual(parse('invite your mentor'), { kind: 'peer', name: 'Voss' });
  assert.deepEqual(parse('bring your friend'), { kind: 'peer', name: 'Pike' });
  assert.deepEqual(parse('invite kNOx please'), { kind: 'peer', name: 'Knox' });
  assert.deepEqual(parse('who should we bring?'), { kind: 'suggest' });
  assert.deepEqual(parse('invite them'), { kind: 'confirm' });
  for (const line of [
    'I can bring a medic',
    'invite SomeoneTotallyUnknown',
    'maybe invite a medic',
    'yes?',
    'sure, if you can',
    'invite me',
    'no, invite them',
    'yes but no',
    'invite @Ben',
    'tell me about Voss',
    'I heard "yes"',
  ]) {
    assert.equal(parse(line), undefined, line);
  }
  for (const prompt of ['bring a medic', 'just us', 'who’s coming?', 'invite Voss']) {
    const open = converse(commander, now, prompt, 'court', undefined, bond)!;
    assert.ok(open);
    assert.equal(open.thread.invite, undefined);
    assert.doesNotMatch(open.text, /Voss|has joined|invited/);
  }
});

test('all 500 pilots can ask, take an answer and debate under real chat and dialogue limits', () => {
  const checked = new Set<string>();
  const line = (words: string) => {
    if (checked.has(words)) return;
    checked.add(words);
    assert.equal(cleanLine(words), words, words);
    assert.equal(refusalForLine(foldedLine(words)), null, words);
    assert.ok(words.split(' ').length <= 14, words);
    assert.doesNotMatch(words, /undefined|\[object |NaN/);
  };
  const topics = ['mentor', 'debrief', 'strategy', 'tactics', 'budget', 'lead', 'rescue', 'standing'];
  const prompts = [
    'Who should lead?',
    'your tactics?',
    'your costs?',
    'Who would you save?',
    'Your strategy?',
    'your personality?',
    'your skills?',
    'your veteran?',
    'who trained you?',
    'your standing?',
    'your battles?',
    'your circle?',
  ];
  assert.equal(people.length, 500);
  for (const [index, person] of people.entries()) {
    const peer = people[(index + 17) % people.length]!;
    const opener = checkIn(person, now);
    line(opener.text);
    const alternate =
      opener.thread.topic === 'budget'
        ? 'save'
        : opener.thread.topic === 'lead'
          ? 'lead'
          : opener.thread.topic === 'rescue'
            ? 'objective'
            : 'hold';
    line(turn(alternate, opener.thread, person).text);
    const proposed = turn(prompts[index % prompts.length]!, undefined, person);
    line(proposed.text);
    line(turn('why?', proposed.thread, person).text);
    for (const topic of topics) {
      const one = exchange(person, peer, now, 0, 'court', topic);
      const two = exchange(peer, person, now + 12000, 1, 'court', one.topic);
      const three = exchange(person, peer, now + 24000, 2, 'court', two.topic);
      for (const entry of [one, two, three]) {
        assert.equal(entry.topic, topic);
        line(entry.text);
      }
    }
  }
  assert.ok(checked.size > 2300);
});

test('service totals folded into blocked words still allow a truthful reply under normal moderation', () => {
  const veteran = { ...commander, role: 'Medic' as const, sorties: 455, wins: 320, online: true };
  assert.ok(refusalForLine(foldedLine('Medic. 455 runs. I’d push.')));
  const lines = [
    turn('your skills?', undefined, veteran).text,
    banter(veteran, now, 'career'),
    banter({ ...veteran, sorties: 700, wins: 455 }, now, 'career'),
    speak(veteran, 'recall', now, ''),
    converse(veteran, now + 455 * 24 * HOUR, 'when did we last fly?', 'company', undefined, {
      ...bond,
      lastMission: now,
    })?.text,
  ];
  for (const line of lines) {
    assert.ok(line);
    assert.equal(cleanLine(line), line);
    assert.equal(refusalForLine(foldedLine(line)), null, line);
  }
  assert.match(turn('your skills?', undefined, { ...veteran, sorties: 318 }).text, /318 runs/);
});
