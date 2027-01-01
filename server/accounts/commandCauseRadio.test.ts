import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readChatFeed } from '../../shared/chat.ts';
import { encodePlan } from '../../shared/commandPlan.ts';
import { accounts } from './accountsForTests.ts';
import { population, startWatch } from './commandPopulation.ts';
import { HOUR } from './limits.ts';
import { causeBook, compareTrial } from './commandCause.ts';
import { converse, notebook, validNotebook, initiate, exchange } from './commandOpen.ts';
import { assess } from './commandMechanism.ts';
import { observe } from './commandDiscovery.ts';

const pilot = 227,
  h = 504000,
  a = encodePlan(63, 19, 2, 1),
  b = encodePlan(63, 19, 2, 3);
const teach = [
  'The shuttle needs the relay.',
  'The relay needs the generator or the battery.',
  'The generator is online.',
  'The battery is offline.',
];
test('the attached Company reads real paired evidence, keeps private reports separate and never issues a drill from a hypothetical', async () => {
  const {
    clock,
    named,
    ask,
    rows,
    deps: { database },
  } = accounts();
  clock.now = h * HOUR + 2000;
  const fleet = startWatch(),
    record = fleet[pilot]!;
  record.causes = causeBook(pilot);
  for (let t = h - 5; t < h; t++) {
    observe(pilot, record, 19, a, 49, t, 'practice');
    compareTrial(record.causes, t, 19, a, b, (plan) => ({
      score: plan === a ? -32 : 56,
      goal: plan === b,
      alive: true,
    }));
  }
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)')
    .bind(h, JSON.stringify(fleet))
    .run();
  const kept = async () =>
    (await database.prepare('SELECT body FROM command_population').first<{ body: string }>())!.body;
  // The first read opens the Unions' register with a round of its own. What is said after it changes nothing.
  await population(database, clock.now);
  const original = await kept();
  const token = await named('Quill');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  for (const person of ['p227', 'p226'])
    await database
      .prepare('INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES(?1,?2,0,?3,?4)')
      .bind(person, id, clock.now - 1, clock.now + HOUR)
      .run();
  const poll = async (post: object = {}) => {
    const response = await ask('POST', '/v1/chat', { token, body: { channel: 'company', radio: true, ...post } });
    assert.equal(response.status, 200);
    const feed = readChatFeed(response.body);
    assert.ok(feed);
    return feed;
  };
  const say = async (line: string, race = false) => {
    clock.now += 2500;
    const { scope } = await poll();
    const sent = (await poll({ scope, text: line })).lines.at(-1)!;
    assert.equal(sent.text, line);
    clock.now += 7600;
    if (race) await Promise.all([poll(), poll(), poll()]);
    const result = (await poll()).lines.filter((message) => message.source === sent.id);
    assert.equal(result.length, 1, line);
    assert.equal(result[0]!.pilot, 'p227');
    return result[0]!.text;
  };
  assert.match(await say('@Voss What did you test?'), /same 5 draws/);
  assert.match(await say('Why?'), /88\.0/);
  assert.match(await say('What about casualties?'), /gained 5/);
  assert.match(await say('What if we were together?'), /Without separation/);
  assert.match(await say('Why?'), /same 16 draws/);
  assert.equal(await rows('command_notebooks'), 0);
  for (const line of teach) await say('@Voss ' + line, true);
  const recall = async () => {
    const found = await database
      .prepare('SELECT body FROM command_notebooks WHERE account_id=?1 AND pilot=?2')
      .bind(id, 'p227')
      .first<{ body: string }>();
    assert.ok(found);
    const state: unknown = JSON.parse(found.body);
    assert.ok(validNotebook(state));
    assert.ok(state.mechanisms);
    return state.mechanisms;
  };
  const saved = await recall();
  assert.equal(saved.rows.length, 4);
  assert.equal(assess(saved).get('shuttle'), 'yes');
  assert.equal(await rows('command_notebooks'), 1);
  assert.match(await say('@Voss What if the generator fails?'), /shuttle would be offline/i);
  assert.deepEqual((await recall()).rows, saved.rows);
  assert.match(await say('Why?'), /relay|generator/i);
  assert.equal(assess(await recall()).get('shuttle'), 'yes');
  await say('@Voss Actually, the generator is offline.');
  assert.equal(assess(await recall()).get('shuttle'), 'no');
  await say('@Voss forget our chats');
  assert.equal(await rows('command_notebooks'), 0);
  for (const table of ['command_actions', 'command_conversations', 'earnings']) assert.equal(await rows(table), 0);
  assert.equal(await kept(), original);
});
test('a missing premise can open a private question once and no graph is shared as a lesson', () => {
  const book = notebook(),
    other = notebook();
  converse(book, 4, 2, 'The radio needs the mast.');
  assert.match(initiate(book, 4, 3) ?? '', /mast/i);
  assert.equal(initiate(book, 4, 3), undefined);
  assert.ok(validNotebook(book));
  assert.equal(exchange(book, other, 4, 5, 3), false);
  assert.equal(other.mechanisms, undefined);
  const forged = structuredClone(book);
  forged.mechanisms!.pilot = 5;
  assert.ok(!validNotebook(forged));
  const old = structuredClone(book);
  converse(book, 4, 2, 'The mast is offline.');
  converse(book, 5, 3, 'The mast is online.');
  assert.deepEqual(book, old);
  converse(book, 4, 4, 'clear our notebook');
  assert.equal(book.mechanisms, undefined);
  assert.ok(validNotebook(book));
});

test('a player can vary one premise, compare two hypothetical plans and ask why without training either', async () => {
  const { trialReply, trialsCue } = await import('./commandCauseTalk.ts');
  const { projection } = await import('./commandCauseScenario.ts');
  for (const [id, row] of startWatch().entries()) {
    row.causes = causeBook(id);
    compareTrial(row.causes, h, 19, a, b, (plan) => ({ score: plan === a ? 10 : 20, goal: true, alive: true }));
    const before = JSON.stringify(row);
    const start = trialReply(id, row, h, 'what did you test?');
    const question = 'what if we were together?';
    assert.ok(trialsCue(question, start.thread));
    const response = trialReply(id, row, h, question, start.thread);
    assert.match(response.text, /Without separation/);
    assert.match(trialReply(id, row, h, 'why?', response.thread).text, /same 16 draws/);
    assert.match(trialReply(id, row, h, 'what if we were split up?', start.thread).text, /already/);
    assert.match(
      trialReply(id, row, h, 'what if we were together and hurt badly at evac?', start.thread).text,
      /one condition/,
    );
    assert.equal(projection(id, 19, a, b, 16), undefined);
    assert.equal(projection(id, 19, a, b, 3), undefined);
    const check = projection(id, 19, a, b, 2)!;
    const inverse = projection(id, 19, b, a, 2)!;
    assert.equal(check.changed, 17);
    assert.ok(check.interaction === -inverse.interaction);
    assert.deepEqual(check.first, inverse.second);
    assert.deepEqual(check.altSecond, inverse.altFirst);
    assert.equal(JSON.stringify(row), before);
  }
});
