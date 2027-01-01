import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanLine, readChatFeed } from '../../shared/chat.ts';
import type { Watch } from '../../shared/commanders.ts';
import { describeSteps, encodePlan } from '../../shared/commandPlan.ts';
import { accounts } from './accountsForTests.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { converse, type Thread } from './commandDialogue.ts';
import { discoveries, observe, share } from './commandDiscovery.ts';
import { discoveryCue, discoveryReply } from './commandDiscoveryTalk.ts';
import { imaginedScene } from './commandDiscoveryTalkScene.ts';
import { exchangeHabits, noteHabit } from './commandHabits.ts';
import { inquiry } from './commandInquiry.ts';
import { teach } from './commandLearning.ts';
import { nameOf, pilot, startWatch, type RecordOfService } from './commandPopulation.ts';
import { HOUR } from './limits.ts';

const hour = 504000;
const now = hour * HOUR;
const main = encodePlan(3, 1, 2, 3);
const reserve = encodePlan(3, 1, 5, 1);
const watch: Watch = {
  now,
  contacts: [],
  court: [],
  orbit: [],
  planet: 'Raum',
  party: [],
  fill: true,
  invites: false,
  radio: true,
  union: '',
  leader: true,
  note: '',
};
function exercise(text: string, index: number, record: RecordOfService, prior?: Thread, tick = hour) {
  const speaker = pilot(index, record, tick * HOUR);
  const line = text.toLowerCase().replaceAll('’', "'");
  assert.ok(inquiry(line, prior), text);
  const cue = discoveryCue(line, prior);
  assert.ok(cue, text);
  const turn = discoveryReply(cue, line, speaker, watch, index, record, tick, nameOf, prior);
  assert.equal(cleanLine(turn.text), turn.text, turn.text);
  assert.equal(refusalForLine(foldedLine(turn.text)), null, turn.text);
  assert.doesNotMatch(turn.text, /NaN|undefined|\[object |can’t read out|can’t make a firm/);
  const thread: Thread = turn.thread;
  for (const key of ['draft', 'learn', 'plan', 'invite']) assert.ok(!(key in thread));
  return { text: turn.text, thread };
}

function seed(id: number, record: RecordOfService) {
  observe(id, record, 17, main, 45, hour - 3, 'observed');
  observe(id, record, 17, main, 55, hour - 2, 'practice');
  observe(id, record, 17, main, 63, hour - 1, 'field');
}
function trust(a: number, b: number, records: RecordOfService[]) {
  for (const [id, peer] of [
    [a, b],
    [b, a],
  ] as const)
    records[id]!.temper!.peers = [{ id: peer, at: hour, trust: 70, affinity: 63, respect: 64, resentment: 0 }];
}

test('all 500 pilots discuss real field trials, observed moves and rehearsals under chat limits', () => {
  const fleet = startWatch();
  assert.equal(fleet.length, 500);
  const styles = new Set<string>();
  for (const [id, record] of fleet.entries()) {
    seed(id, record);
    const before = structuredClone(record.research);
    const opening = exercise('What have you discovered?', id, record);
    styles.add(opening.text);
    assert.match(opening.text, /give cover, then regroup/);
    const ask = (question: string) => exercise(question, id, record, opening.thread).text;
    assert.match(ask('Why?'), /3 of 3.*1 in the field.*1 in practice.*1 observed/);
    assert.match(ask('How sure are you?'), /out of 100/);
    assert.match(ask('What did you learn by watching me?'), /who was at the controls/);
    assert.match(ask('What could go wrong?'), /reload.*ground/);
    assert.match(ask('How did you know?'), /field an hour ago/);
    assert.match(ask('Would you use it?'), /first pick/);
    assert.deepEqual(record.research, before);
  }
  assert.ok(styles.size >= 3);
});

test('hypothetical objections, corrections, and partial conditions stay tied to one rule, even after reranking', () => {
  const record = startWatch()[0]!;
  seed(0, record);
  let thread: Thread | undefined;
  function ask(question: string) {
    const response = exercise(question, 0, record, thread);
    thread = response.thread;
    return response.text;
  }
  const initial = structuredClone(record.research);
  assert.match(ask('What are you testing?'), /together/);
  assert.match(ask('What if we’re pinned?'), /know if we’re together/);
  assert.match(ask('And if we are separated?'), /only fits.*together/);
  assert.match(ask('Why?'), /your example.*separated/);
  assert.match(ask('Actually, we’re together.'), /fits.*give cover/);
  assert.match(ask('What if we’re pinned but under no fire?'), /one scene/);
  assert.match(ask('I disagree.'), /what opening/i);
  assert.match(ask('I’d give cover first.'), /agree on the first move/);
  assert.match(ask('Why not push instead?'), /fair comparison/);
  assert.deepEqual(record.research, initial);
  observe(0, record, 17, reserve, 93, hour, 'practice');
  observe(0, record, 17, reserve, 91, hour, 'field');
  assert.equal(discoveries(0, record, hour)[0]?.plan, reserve);
  assert.match(ask('When would you use it?'), /give cover.*reserve/);
  assert.match(ask('Any alternatives?'), /push forward/);
  assert.match(ask('What have you discovered?'), /push forward/);
  assert.match(ask('Next'), /give cover/);
  assert.equal(thread?.finding?.plan, main);
  assert.ok(!inquiry('yes', thread));
  assert.ok(!inquiry('when pinned, regroup', thread));
  delete record.research;
  assert.match(ask('Why?'), /no longer/);
});

test('the private cursor distinguishes all six conditions, including explicitly absent ones', () => {
  const yes = [
    'we are taking fire',
    'we are split up',
    'someone went down',
    'we are extracting',
    'enemy in sight',
    'you are wounded',
  ];
  const noSignals = [
    'no incoming fire',
    'we are together',
    'everyone is up',
    'before extraction',
    'no visual contact',
    'you are uninjured',
  ];
  const fleet = startWatch();
  for (let scene = 0; scene < 64; scene++) {
    const words = yes.map((cue, index) => (scene & (1 << index) ? cue : noSignals[index]!)).join(' and ');
    assert.deepEqual(imaginedScene(words), { mask: 63, value: scene }, words);
    for (let first = 1; first <= 5; first++)
      for (let second = 1; second <= 5; second++) {
        const id = (scene * 25 + first * 5 + second) % fleet.length;
        const record = fleet[id]!;
        delete record.research;
        const code = encodePlan(63, scene, first, second);
        observe(id, record, scene, code, 67, hour - 1, 'practice');
        observe(id, record, scene, code, 68, hour, 'field');
        const view = exercise('Your doctrine?', id, record);
        assert.ok(view.text.includes(describeSteps(code)), view.text);
        assert.equal(view.thread.finding?.plan, code);
        assert.match(exercise('What if ' + words + '?', id, record, view.thread).text, /fits/);
      }
  }
});

test('bad outcomes can suspend the discussed tactic while questions and claims leave the record untouched', () => {
  const row = startWatch()[2]!;
  const plan = encodePlan(63, 19, 4, 5);
  const fresh = exercise('What have you discovered?', 2, row);
  assert.match(fresh.text, /no moves/i);
  observe(2, row, 19, plan, 45, hour - 3, 'practice');
  observe(2, row, 19, plan, 41, hour - 2, 'field');
  observe(2, row, 19, plan, -90, hour - 1, 'field');
  const turn = exercise('What have you discovered?', 2, row);
  const before = structuredClone(row.research);
  const ask = (line: string) => exercise(line, 2, row, turn.thread).text;
  assert.match(ask('Why?'), /last field attempt/);
  assert.match(ask('What went wrong?'), /under fire.*separated.*went badly/);
  assert.match(ask('You got lucky'), /2 of 3/);
  assert.match(ask('Would you use it?'), /keep.*practice/);
  assert.ok(!inquiry('yes', turn.thread));
  assert.deepEqual(row.research, before);
  teach(2, row, { when: 'pinned', act: 'hold', by: 'any', then: 'none' }, hour);
  observe(2, row, 19, plan, 96, hour, 'field');
  observe(2, row, 19, plan, 98, hour, 'practice');
  assert.match(ask('Would you try it?'), /standing drill/);
  assert.match(exercise('Why?', 2, row, turn.thread, hour + 24 * 22).text, /too old/);
  assert.equal(converse(pilot(2, row, now), now, 'What have you discovered?', 'court')?.thread.finding, undefined);
});

test('equipment, enemy priority, and their distinct trusted handoffs expire and never imply ownership', () => {
  const fleet = startWatch();
  const writer = fleet[3]!,
    reader = fleet[4]!;
  const query = 'What gear do you prefer?';
  noteHabit(writer, hour - 3, 2, 1, 7, 44, 'field');
  assert.match(exercise(query, 3, writer).text, /haven’t settled/);
  noteHabit(writer, hour - 2, 2, 1, 7, 46, 'field');
  noteHabit(writer, hour - 1, 2, 1, 7, 70, 'field');
  assert.match(exercise(query, 3, writer).text, /LMG.*Medpatch.*depends/);
  const target = exercise('Which enemy do you prioritize?', 3, writer);
  assert.match(target.text, /Shrike.*marked target/);
  assert.match(exercise('Why?', 3, writer, target.thread).text, /more than once/);
  trust(3, 4, fleet);
  exchangeHabits(3, writer, 4, reader, hour);
  const told = exercise(query, 4, reader);
  assert.match(told.text, /LMG/);
  assert.ok(exercise('Who taught you?', 4, reader, told.thread).text.includes(nameOf(3)));
  assert.ok(exercise('Who did you teach?', 3, writer, target.thread).text.includes(nameOf(4)));
  assert.match(exercise(query, 4, reader, undefined, hour + 49).text, /haven’t settled/);
  assert.match(exercise(query, 3, writer, undefined, hour + 169).text, /haven’t settled/);
  for (let frame = 1; frame <= 5; frame++)
    for (let utility = 0; utility <= 3; utility++)
      for (let target = 1; target <= 7; target++) {
        const row = fleet[5]!;
        delete row.patterns;
        noteHabit(row, hour - 2, frame, utility, target, 55, 'observed');
        noteHabit(row, hour - 1, frame, utility, target, 55, 'field');
        assert.doesNotMatch(exercise(query, 5, row).text, /haven’t settled/);
        assert.doesNotMatch(exercise('What is your first target?', 5, row).text, /haven’t settled/);
      }
});

test('real Company chat hides a cited teacher on mute and cannot turn a discussion into an order', async () => {
  const {
    ask,
    named,
    clock,
    rows,
    deps: { database },
  } = accounts();
  clock.now = now + 1000;
  const token = await named('Ada');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const fleet = startWatch();
  const voss = fleet.findIndex((_row, i) => nameOf(i) === 'Voss');
  const wren = fleet.findIndex((_row, i) => nameOf(i) === 'Wren');
  trust(voss, wren, fleet);
  seed(voss, fleet[voss]!);
  assert.ok(share(voss, fleet[voss]!, wren, fleet[wren]!, hour));
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES (1,?1,?2)')
    .bind(hour, JSON.stringify(fleet))
    .run();
  await database
    .prepare('INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES(?1,?2,0,?3,?4)')
    .bind('p' + wren, id, clock.now - 1, clock.now + 3600000)
    .run();
  const read = async (extra: object = {}) => {
    const answer = await ask('POST', '/v1/chat', { token, body: { channel: 'company', radio: true, ...extra } });
    assert.equal(answer.status, 200);
    const feed = readChatFeed(answer.body);
    assert.ok(feed);
    return feed;
  };
  const say = async (text: string) => {
    const { scope } = await read();
    const line = (await read({ scope, text })).lines.at(-1)!;
    assert.equal(line.text, text);
    clock.now += 8100;
    const answer = (await read()).lines.filter((row) => row.source === line.id);
    assert.equal(answer.length, 1, text);
    assert.equal(answer[0]!.pilot, 'p' + wren);
    clock.now += 100;
    return answer[0]!;
  };
  assert.match((await say('@Wren What have you learned?')).text, /give cover.*regroup.*tip/);
  assert.match((await say('Why?')).text, /tip.*haven’t tried/);
  assert.match((await say('How far has it spread?')).text, /Voss.*directly/);
  const teacher = await say('Who taught you?');
  assert.match(teacher.text, /Voss/);
  const blocked = await ask('POST', '/v1/social/ask', { token, body: { ask: 'watch', name: 'mute:p' + voss } });
  assert.equal(blocked.status, 200);
  assert.ok(!(await read()).lines.some((row) => row.id === teacher.id || row.text.includes('Voss')));
  assert.match((await say('@Wren Who taught you this maneuver?')).text, /Another pilot/);
  assert.match((await say('Did it work?')).text, /haven’t tried/);
  assert.match((await say('What if we’re under fire and together?')).text, /fits/);
  assert.match((await say('Why didn’t you go back for him?')).text, /don’t have a shared report/);
  assert.match((await say('You could’ve tried.')).text, /time to turn back/);
  assert.equal(await rows('command_conversations'), 0);
  const cursors = await database.prepare('SELECT context FROM command_radio').all<{ context: string }>();
  assert.ok(cursors.results.every((entry) => !/Voss|Wren|Ada|fire|together|me\?|rescue you/.test(entry.context)));
});

test('different conditions can select a second or third move while a direct drill takes priority', () => {
  const row = startWatch()[8]!;
  let tick = hour - 6;
  for (const [code, context, value] of [
    [encodePlan(1, 1, 2, 3), 17, 86],
    [encodePlan(2, 2, 1, 3), 18, 64],
    [encodePlan(4, 4, 3, 2), 20, 52],
  ] as const) {
    observe(8, row, context, code, value, ++tick, 'field');
    observe(8, row, context, code, value, ++tick, 'practice');
  }
  const start = exercise('What experiments have you tried?', 8, row);
  const second = exercise('Next', 8, row, start.thread);
  const third = exercise('Next', 8, row, second.thread);
  assert.match(start.text, /first pick/);
  assert.match(second.text, /fallback/);
  assert.match(third.text, /fallback/);
  assert.match(exercise('What if we are separated?', 8, row, second.thread).text, /under fire.*first/);
  assert.match(exercise('What if we are separated and under fire?', 8, row, second.thread).text, /earlier.*give cover/);
  assert.match(exercise('What if we are separated and not under fire?', 8, row, second.thread).text, /hold position/);
  assert.match(exercise('What if nobody is down?', 8, row, third.thread).text, /only fits/);
  teach(8, row, { when: 'pinned', act: 'hold', by: 'any', then: 'none' }, hour);
  assert.match(exercise('What if we are separated?', 8, row, second.thread).text, /standing drill/);
});

test('a wing tradition follows known handoffs and stops at the bounds of the speaker’s knowledge', () => {
  const fleet = startWatch();
  const [teacher, middle, pupil] = fleet;
  seed(0, teacher!);
  trust(0, 1, fleet);
  assert.ok(share(0, teacher!, 1, middle!, hour));
  const first = exercise('What are your wing traditions?', 0, teacher!);
  assert.ok(first.text.includes(nameOf(1)));
  observe(1, middle!, 17, main, 55, hour + 1, 'field');
  observe(1, middle!, 17, main, 61, hour + 2, 'practice');
  trust(1, 2, fleet);
  assert.ok(share(1, middle!, 2, pupil!, hour + 2));
  const tip = exercise('What have you discovered?', 2, pupil!, undefined, hour + 2);
  const result = exercise('How far has it spread?', 2, pupil!, tip.thread, hour + 2);
  assert.match(result.text, /2 handoffs/);
  assert.ok(result.text.includes(nameOf(1)));
  assert.ok(!result.text.includes(nameOf(0)));
  assert.match(exercise('Who did you teach?', 2, pupil!, result.thread, hour + 2).text, /haven’t/);
});
