import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLine } from '../../shared/chat.ts';
import { begin } from '../../shared/war/war.ts';
import { REGIONS, hasGround } from '../../shared/war/galaxy.ts';
import { siteAt } from '../../shared/rooms/rally.ts';
import { challenges } from '../../shared/commanders.ts';
import { missionRoom, soloRoom } from '../../shared/rooms/roomNames.ts';
import { identity, startWatch, pilot } from './commandPopulation.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { missionAsk } from './commandMissionAsk.ts';
import { briefing, validFocus } from './commandMission.ts';
import { missionView } from './commandMissionView.ts';
import { converse, recognizes } from './commandDialogue.ts';
import { privateChoice } from './commandOpenRadio.ts';
import { accounts } from './accountsForTests.ts';

const question = 'Hey, what mission are we taking on?';
const voss = identity(227);
const board = { fronts: begin(0).fronts };
const person = pilot(227, startWatch()[227]!, 0);
test('the whole squad question wins over the salutation, equipment and sendoff', () => {
  for (const words of [
    question,
    'What mission are we taking on?',
    'Hey Voss, what mission are we going to do?',
    'Good morning, Voss. What op are we taking on?',
    'Evening, what mission are we running?',
    'What’s our next mission?',
    'What are we running?',
    'What mission we takin on tonight?',
    'Which op are we doing next?',
    'What mission is next?',
    'What should we play?',
    'What mission do you wanna run?',
    'yo what mission r we running?',
    'What mission should we take on?',
    'Which mission do you want us to do?',
    'What should we do next?',
    'What are we doing next?',
    'Hey, what are we doing?',
    'What we gonna do?',
    'So what’s the move?',
    'Which mission did the leader pick?',
    'what’s the plan for this drop?',
    'What is up next for us?',
    'What are we thinking for our next mission?',
    'We got a mission lined up?',
  ]) {
    const turn = converse(person, 0, words, 'company', undefined, undefined, board)!;
    assert.equal(turn.thread.topic, 'mission', words);
    assert.match(turn.text, /Defense at Well Seven on Parch/);
    assert.ok(recognizes(words), words);
    assert.equal(privateChoice(words.toLowerCase(), { topic: 'open', depth: 1 }, turn.thread.topic), false);
  }
  for (const words of [
    'where are we droppin?',
    'What planet we on?',
    'Where should we land?',
    'What planet are we dropping on?',
  ])
    assert.equal(missionAsk(words)?.topic, 'site', words);
  assert.equal(missionAsk('What are we doing?', true)?.topic, 'objective');
  assert.equal(missionAsk('What’s the move?', true)?.topic, 'objective');
  assert.equal(missionAsk('what missions are available?')?.topic, 'board');
  assert.equal(missionAsk('Are we doing Conquest?')?.kind, 'conquest');
  for (const words of [
    'No hard',
    'no defense',
    'hey',
    'Good morning Voss.',
    'That was hard.',
    'What did we agree on?',
    'Ready to drop?',
    'What is a mission?',
    'What happened on our last mission?',
    'A mission is a promise.',
    'When I say "mission", I mean "laundry".',
    'Tell me a story about our next mission.',
    'A message for the next crew. The mission is secret.',
    'What do you carry?',
    'Who is running the game?',
    'If we run Defense, what would happen?',
    'What mission are we taking on? My address is Park Lane.',
  ])
    assert.equal(missionAsk(words, true), undefined, words);
  for (const words of ['Why?', 'What else?', 'Tell me more', 'What’s next?', 'Where to?', 'How about Brutal instead?'])
    assert.equal(missionAsk(words), undefined, words);
});
test('mission turns use the squad’s current order, never an earlier claim or a public channel', () => {
  const assignment = { kind: 'hold', stage: 'locked', level: 3, at: 'juniper/sower-fen' } as const;
  const locked = converse(person, 0, question, 'company', undefined, undefined, { assignment })!;
  assert.match(locked.text, /Defense.*Sower Fen.*Juniper.*Brutal.*locked in/);
  assert.doesNotMatch(JSON.stringify(locked.thread), /Sower|Juniper|Voss|mission are/);
  assert.equal(locked.thread.plan, undefined);
  const reply = converse(person, 1, 'How about an Expedition instead?', 'company', locked.thread, undefined, {
    assignment,
  })!;
  assert.match(reply.text, /Defense.*locked in/);
  const active = converse(person, 2, 'What’s the objective?', 'company', reply.thread, undefined, {
    assignment: { ...assignment, kind: 'expedition', stage: 'active' },
  })!;
  assert.match(active.text, /relay.*crew roll/);
  assert.doesNotMatch(active.text, /machine/);
  const lost = converse(person, 3, question, 'company', active.thread, undefined, { deployed: true })!;
  assert.match(lost.text, /can’t see the orders/);
  for (const channel of ['court', 'orbit'] as const) {
    const turn = converse(person, 0, question, channel, undefined, undefined, { assignment, crew: [person] })!;
    assert.doesNotMatch(turn.text, /Juniper|Sower|Brutal|locked in|Voss/);
  }
  assert.match(
    briefing(
      person,
      { topic: 'brief' },
      { ...board, promise: { difficulty: 'Hard', state: 'agreed', condition: 'route' } },
    ).text,
    /Hard/,
  );
  assert.match(briefing(person, { topic: 'brief' }, { fronts: [] }).text, /can’t find/);
});
test('lookup stays in the authenticated room, tolerates a lost binding and reads the war without settling it', async () => {
  const {
    deps: { database },
    clock,
    rows,
  } = accounts();
  const rooms: string[] = [];
  const read = (room: string, id: string) => {
    rooms.push(room + ' ' + id);
    return Promise.reject(new Error('offline'));
  };
  for (const [channel, room] of [
    ['court', '["court",5]'],
    ['orbit', '["orbit","raum",5]'],
    ['company', '["company","abc"]'],
    ['company', '["attachment","ben",[]]'],
    ['company', '["attachment","ada",[]]'],
  ] as const) {
    const result = await missionView(database, clock.now, channel, room, 'ada', false, undefined, read);
    assert.equal(result.assignment, null);
    assert.ok(result.fronts?.length);
  }
  assert.deepEqual(rooms, [missionRoom('abc') + ' ada', soloRoom('ada') + ' ada']);
  assert.equal(await rows('war'), 0);
});
test('the orders and follow-ups stay within radio limits on every landing site and difficulty', () => {
  const bad = new Set<string>();
  for (const region of REGIONS.filter(hasGround)) {
    for (const kind of ['open', 'hold', 'conquest', 'expedition'] as const)
      for (const level of challenges.keys()) {
        const assignment = { at: region, kind, level, stage: 'selected' } as const;
        for (const topic of [
          'brief',
          'site',
          'objective',
          'difficulty',
          'kit',
          'why',
          'alternative',
          'extract',
          'accept',
        ] as const) {
          const turn = briefing(voss, { topic }, { assignment });
          assert.equal(cleanLine(turn.text), turn.text);
          for (const line of turn.text.split(/(?<=[.!?])\s+/)) assert.ok(line.split(' ').length <= 14, line);
          assert.ok(validFocus(turn.focus));
          if (refusalForLine(foldedLine(turn.text))) bad.add(siteAt(region).site + ' / ' + turn.text);
        }
      }
  }
  assert.deepEqual([...bad].slice(0, 4), []);
});

test('missing, late and malformed orders stay distinct from an empty briefing', async () => {
  const {
    deps: { database },
    clock,
  } = accounts();
  const room = '["company","abc"]';
  const offered = { stage: 'locked', kind: 'hold', level: 2, at: 'juniper/sower-fen' } as const;
  const check = (read?: Parameters<typeof missionView>[7]) =>
    missionView(database, clock.now, 'company', room, 'ada', false, undefined, read);
  for (const response of [
    { ...offered, stage: 'unknown' },
    { ...offered, at: undefined },
    { ...offered, kind: 'bad' },
    { ...offered, level: 55 },
  ]) {
    const view = await check(() => Promise.resolve(response as unknown as typeof offered));
    assert.equal(view.unavailable, true);
    assert.equal(view.assignment, null);
    assert.match(briefing(voss, { topic: 'status' }, view).text, /can’t confirm/);
  }
  assert.equal((await check()).unavailable, true);
  const timeout = await check(() => new Promise(() => {}));
  assert.equal(timeout.unavailable, true);
  assert.equal((await check(() => Promise.resolve(null))).unavailable, undefined);
  assert.deepEqual((await check(() => Promise.resolve({ ...offered, receipt: 'extra' }))).assignment, offered);
});

test('resolve all 500 callsigns before casual spelling and repeated-letter corrections', () => {
  for (let id = 0; id < 500; id++) {
    const { name } = identity(id);
    for (const line of [
      'Hey ' + name + ', what mission are we taking on?',
      'Morning ' + name + ', what op are we running?',
      'Which mission are we taking on, ' + name + '?',
    ]) {
      assert.equal(missionAsk(line, false, name)?.topic, 'brief', line);
      assert.equal(missionAsk(line)?.topic, 'brief', line);
    }
  }
  assert.equal(missionAsk('Hey U_Flint, what mission are we taking on?', false, 'Voss'), undefined);
});
