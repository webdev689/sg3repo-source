import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readChatFeed } from '../../shared/chat.ts';
import { marketKey } from '../../shared/crew/market.ts';
import { outfits } from '../../shared/crew/marketStock.ts';
import { titles } from '../../shared/crew/titles.ts';
import { REGIONS } from '../../shared/war/galaxy.ts';
import { accounts } from './accountsForTests.ts';
import { ambition, reviewAmbition } from './commandAmbition.ts';
import { pursuit } from './commandGoals.ts';
import { heritageQuestion, heritageReply } from './commandHeritage.ts';
import examples from './commandHeritage.json' with { type: 'json' };
import { studyHeritage } from './commandHeritageModel.ts';
import { groupOf } from './commandNames.ts';
import { pilot, startWatch } from './commandPopulation.ts';
import { linkUnions, society } from './commandSociety.ts';
import { HOUR } from './limits.ts';

test('the editor can extend the vocabulary and add history without writing a new dialogue branch', () => {
  const added = {
    trade: {
      source: 'Game Design, Jovian Syndicate',
      questions: ['Where were the fuel refineries?'],
      answers: ['Jupiter had fuel refineries.'],
    },
  };
  const before = studyHeritage(examples);
  const after = studyHeritage({ ...examples, ...added });
  assert.equal(before.classify('Where are those fuel refineries?'), undefined);
  assert.equal(after.classify('Where are those fuel refineries?'), 'trade');
  for (const [topic, section] of Object.entries(examples))
    for (const line of section.questions) assert.equal(heritageQuestion(line.toLowerCase())?.name, topic, line);
  for (const [line, topic] of Object.entries({
    'How close are you to that goal?': 'progress',
    'Could you explain the loss of Sol?': 'sol',
    'How do you feel about Dorset?': 'dorset',
    'What happened to those missing crews?': 'wrecks',
    'What do you think about the Saturnian Collective?': 'saturnian',
    'Can you describe your crew traditions?': 'tradition',
    'What are your long-term ambitions?': 'ambition',
  }))
    assert.equal(heritageQuestion(line.toLowerCase())?.name, topic, line);
  for (const line of [
    'What is my ambition?',
    'What is our next mission?',
    'Forget our chats',
    'What did we agree?',
    'What did I teach you?',
    'Who do you trust?',
    'Are we on Sol?',
    'What if the relay fails?',
    'Could you send my message about Sol?',
    'What about the solar panels?',
    'What do you think of my address?',
  ])
    assert.equal(heritageQuestion(line.toLowerCase()), undefined, line);
  assert.equal(heritageQuestion('what happened to sol?', { topic: 'instruction', depth: 1, draft: {} }), undefined);
  for (const lesson of [
    { extra: { questions: ['Who was Mateo Raum?'], answers: ['Wrong.'], source: 'test' } },
    { extra: { questions: ['What is gravity?'], answers: ['No source.'] } },
    { extra: { questions: ['What is gravity?'], answers: ['https://test.invalid'], source: 'test' } },
    { ambition: { questions: ['Your goal?'], answers: ['Fabricated.'] } },
  ])
    assert.throws(() => studyHeritage({ ...examples, ...lesson }));
});

test('a question about which Union a pilot is in gets an answer, and one in none tells no customs of theirs', () => {
  for (const line of ['are you in a union?', 'what union are you in?', 'what is your union?', 'who is in your union?'])
    assert.equal(heritageQuestion(line), undefined, line);
  for (const line of ['what is your union known for?', 'what do you think about your union?']) {
    assert.equal(heritageQuestion(line, undefined, 'SOSI')?.name, 'tradition', line);
    assert.equal(heritageQuestion(line, undefined, ''), undefined, line);
  }
});

test('no sentence of the history a pilot tells is longer than one breath', () => {
  for (const [topic, { answers = [], views = {} }] of Object.entries<{
    questions?: string[];
    answers?: string[];
    views?: Record<string, string>;
  }>(examples))
    for (const sentence of [...answers, ...Object.values(views)].flatMap((line) => line.split(/(?<=[.?!]) /)))
      assert.ok(sentence.split(' ').length <= 14, topic + ': ' + sentence);
});

const hour = 504000;
const index = 227;
test('history keeps the same public events and a distinct interpretation for each pledge', () => {
  const fleet = startWatch();
  const record = fleet[index]!;
  const speaker = pilot(index, record, hour * HOUR);
  const facts = new Set<string>(),
    opinions = new Set<string>();
  for (const pledge of ['Crimson', 'Jovian', 'Saturnian', 'Dorset'] as const) {
    const person = { ...speaker, pledge };
    const fact = heritageReply(heritageQuestion('what happened to sol?')!, person, record, hour);
    facts.add(fact.text);
    opinions.add(heritageReply(heritageQuestion('what do you think?', fact.thread)!, person, record, hour).text);
    const motto = heritageReply(heritageQuestion("what is your faction's motto?")!, person, record, hour);
    assert.match(motto.text, /[“”]/);
  }
  assert.equal(facts.size, 1);
  assert.equal(opinions.size, 4);
  assert.match(heritageReply(heritageQuestion('who killed hill?')!, speaker, record, hour).text, /don’t know/);
  assert.match(heritageReply(heritageQuestion('what memory sticks with you?')!, speaker, record, hour).text, /haven’t/);
});

test('private Company answers from the actual Union archive and current goal without teaching a drill or writing a notebook', async () => {
  const {
    clock,
    named,
    ask,
    rows,
    deps: { database },
  } = accounts();
  clock.now = hour * HOUR + 2000;
  const fleet = startWatch();
  const record = fleet[index]!;
  record.society = {
    key: groupOf(index),
    at: hour,
    esteem: 50,
    habits: [4, 0, 0, 0, 0],
    focus: 'care',
    memories: [[hour - 3, REGIONS[0]!, 'rescue', 80, true]],
  };
  linkUnions(fleet, groupOf);
  reviewAmbition(index, record, hour);
  const goal = ambition(record, hour)!;
  const group = society(record, hour)!;
  const title = titles[0]!,
    task = title.tasks[0]!;
  record.honours = [0, title.id, task.id, 7, task.target];
  record.wishes = [marketKey({ kind: 'outfit', ...outfits[0]! }), 1, 0, 0];
  const original = JSON.stringify(fleet);
  await database.prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)').bind(hour, original).run();
  const token = await named('Quill');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  await database
    .prepare('INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES(?1,?2,0,?3,?4)')
    .bind('p' + index, id, clock.now - 1, clock.now + HOUR)
    .run();
  const poll = async (post: object = {}) => {
    const response = await ask('POST', '/v1/chat', { token, body: { channel: 'company', radio: true, ...post } });
    const feed = readChatFeed(response.body);
    assert.ok(feed);
    return feed;
  };
  const say = async (text: string) => {
    clock.now += 2500;
    const { scope } = await poll();
    const sent = (await poll({ scope, text })).lines.at(-1)!;
    assert.equal(sent.text, text);
    clock.now += 7600;
    const result = (await poll()).lines.filter((message) => message.source === sent.id);
    assert.equal(result.length, 1, text);
    return result[0]!.text;
  };
  assert.equal(await say('@Voss What are your ambitions?'), goal.goal);
  assert.equal(await say('Why?'), goal.reason);
  assert.equal(await say('How close are you?'), goal.progress);
  assert.equal(await say('What do you do between missions?'), goal.routine);
  assert.equal(await say('Which title are you chasing?'), pursuit(record, 'title'));
  assert.equal(await say('What are you saving your Shards for?'), pursuit(record, 'cosmetic'));
  assert.equal(await say('Do you have a saying?'), group.expression);
  assert.equal(await say('What does that mean?'), group.tradition);
  assert.equal(await say('What memory sticks with you?'), group.history);
  assert.equal(await say('What do you think?'), group.opinion);
  assert.match(await say('How do you know?'), /field report/);
  assert.match(await say('What Union are you in?'), new RegExp('with ' + groupOf(index)));
  assert.match(await say('What happened to Sol?'), /black hole/);
  assert.match(await say('Tell me more.'), /Andromeda/);
  assert.match(await say('Are you a bot?'), /AI/);
  assert.equal(await rows('command_notebooks'), 0);
  assert.equal(await rows('command_conversations'), 0);
  assert.equal(
    (await database.prepare('SELECT body FROM command_population').first<{ body: string }>())!.body,
    original,
  );
});
