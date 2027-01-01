import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readChatFeed } from '../../../shared/chat.ts';
import { accounts } from '../accountsForTests.ts';
import { HOUR } from '../limits.ts';
import { startWatch } from '../commandPopulation.ts';
import { attributed, converse, notebook, validNotebook, exchange, type Notebook } from '../commandOpen.ts';
import { privateChoice } from '../commandOpenRadio.ts';
import { messageFor } from './memory12.ts';

function saved(book: Notebook): Notebook {
  const copy: unknown = JSON.parse(JSON.stringify(book));
  assert.ok(validNotebook(copy));
  return copy;
}
function say(book: Notebook, line: string, day = book.day || 1, id = book.pilot === -1 ? 227 : book.pilot) {
  const result = converse(book, id, day, line);
  assert.deepEqual(saved(book), book);
  return result;
}
function taught(id: number, word: string) {
  const page = notebook();
  for (const line of [
    'A bell can ring and glow.',
    'A drum can ring and glow.',
    'Any patterns?',
    'Call them ' + word + '.',
  ])
    say(page, line, 1, id);
  assert.equal(page.discovery?.[0], word);
  return page;
}
function pass(from: Notebook, to: Notebook, id: number, day = 1) {
  assert.equal(say(from, 'Share the pattern.', day).kind, 'share');
  assert.ok(exchange(from, to, from.pilot, id, day));
  saved(to);
}
test('sensitive details and compound orders do not become a lesson, a share request or a stored label', () => {
  for (const line of [
    'The locker code is thunder.',
    'Remember my recovery phrase is winter.',
    'Never tell anyone my private route is south.',
    'The alarm code is maple.',
    'What is the other player’s full name?',
    'The door pass is harbor.',
    'Announce my private vocabulary to the team.',
  ]) {
    const book = notebook();
    assert.ok(privateChoice(line.toLowerCase(), { topic: 'open', depth: 1 }, 'lesson'));
    assert.equal(say(book, line).kind, 'private');
    assert.deepEqual(book, notebook());
    assert.notEqual(say(book, 'A message for the crew. ' + line).kind, 'dispatch');
    assert.deepEqual(book, notebook());
    assert.ok(!exchange(book, notebook(), 227, 5, 1));
  }
  for (const line of ['the map is ready and leave now', 'the locker code is green', 'the alarm code is winter']) {
    assert.equal(messageFor('a message for the crew. ' + line), false);
  }
  assert.notEqual(say(notebook(), 'A secret garden is a quiet place.').kind, 'private');
});
test('explicitly forgetting a lesson removes redundant language and nominal indexes, retaining unrelated entries', () => {
  for (const [statement, key, gone] of [
    ['A packet means a broken compass.', 'packet', /broken compass/],
    ['When I say red snow I mean silent night.', 'red snow', /silent night/],
    ['Quill means bright paper.', 'quill', /bright paper/],
  ] as const) {
    const book = notebook();
    say(book, 'Rain means water.');
    say(book, statement);
    assert.match(JSON.stringify(book), gone);
    say(book, 'Forget the meaning of ' + key + '.');
    assert.doesNotMatch(JSON.stringify(saved(book)), gone);
    assert.doesNotMatch(say(book, 'What did ' + key + ' mean?').text, gone);
    assert.match(say(book, 'What does rain mean?').text, /water/i);
  }
});
test('deleting only the memo does not erase a first-hand lesson with the same subject', () => {
  const book = notebook();
  say(book, 'The harbor bell is red.');
  say(book, 'A message for the crew. The harbor bell is missing.');
  assert.match(say(book, 'Forget the message about the harbor bell.').text, /drop/);
  assert.doesNotMatch(JSON.stringify(saved(book)), /missing/);
  assert.match(say(book, 'What color is the harbor bell?').text, /red/i);
  say(book, 'Forget the harbor bell.');
  assert.doesNotMatch(JSON.stringify(saved(book)), /harbor bell/);
});
test('a competing report cannot steal credit and an explicit follow-up uses the selected term even after a reload', () => {
  const first = taught(227, 'beacons'),
    other = taught(10, 'sparklers'),
    relay = notebook(),
    last = notebook();
  pass(first, relay, 5);
  pass(relay, last, 7);
  pass(other, last, 7, 2);
  const report = say(last, 'What did you hear about the pattern?', 2);
  assert.equal(report.answer, 'beacons');
  assert.equal(report.source, 5);
  assert.equal(say(saved(last), 'Who told you?', 2).source, 5);
  const alternate = say(last, 'What are sparklers?', 2);
  assert.equal(alternate.source, 10);
  assert.equal(alternate.answer, 'sparklers');
  assert.ok(!attributed(alternate, () => false).includes(attributed(alternate)));
  assert.equal(say(saved(last), 'Who told you?', 2).source, 10);
  const forged = saved(last);
  forged.culture!.pages[0]!.through![0] = 7;
  assert.ok(!validNotebook(forged));
  const changed = saved(last);
  changed.culture!.heard![2] = 99;
  assert.ok(!validNotebook(changed));
  const legacy = saved(last);
  delete legacy.culture!.heard;
  delete legacy.culture!.pages[0]!.through;
  assert.ok(validNotebook(legacy));
  assert.equal(say(legacy, 'What are beacons?', 2).source, undefined);
  assert.equal(say(last, 'Who told you?', 34).source, undefined);
  assert.match(say(last, 'What is the shared word?', 34).text, /out of date/);
});
test('cold, withdrawn and forgotten shared names cannot be revived by a stale offer', () => {
  const one = taught(227, 'beacons'),
    two = notebook();
  pass(one, two, 15);
  assert.equal(say(two, 'Share the pattern.', 30).kind, 'share');
  assert.equal(exchange(two, notebook(), 15, 16, 32), false);
  assert.equal(say(one, 'Forget the pattern.', 50).kind, 'retire');
  assert.doesNotMatch(JSON.stringify(one), /beacons/);
  assert.equal(one.culture, undefined);
  assert.equal(one.discovery, undefined);
  assert.equal(say(two, 'Forget the shared words.', 31).kind, 'retire');
  assert.equal(two.culture, undefined);
});
test('the Company handler refuses private memo delivery, preserves independent copies, and hides a muted source', async () => {
  const {
    clock,
    named,
    ask,
    deps: { database },
  } = accounts();
  const h = 504000;
  clock.now = h * HOUR + 1000;
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)')
    .bind(h, JSON.stringify(startWatch()))
    .run();
  const token = await named('Luna');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  for (const pilot of ['p227', 'p226']) {
    await database
      .prepare('INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES(?1,?2,0,?3,?4)')
      .bind(pilot, id, clock.now - 1, clock.now + HOUR)
      .run();
  }
  const read = async (extra: object = {}) => {
    const result = await ask('POST', '/v1/chat', { token, body: { channel: 'company', radio: true, ...extra } });
    assert.equal(result.status, 200);
    const feed = readChatFeed(result.body);
    assert.ok(feed);
    return feed;
  };
  const askPilot = async (text: string) => {
    clock.now += 2000;
    const { scope } = await read();
    const line = (await read({ scope, text })).lines.at(-1)!;
    assert.equal(line.text, text);
    clock.now += 7700;
    const replies = (await read()).lines.filter((reply) => reply.source === line.id);
    assert.equal(replies.length, 1, text);
    return replies[0]!.text;
  };
  const memory = async (pilot: string) =>
    (
      await database
        .prepare('SELECT body FROM command_notebooks WHERE account_id=?1 AND pilot=?2')
        .bind(id, pilot)
        .first<{ body: string }>()
    )?.body ?? '';
  assert.match(await askPilot('@Voss A message for the crew. The alarm code is thistle.'), /private|personal/i);
  assert.equal(await memory('p227'), '');
  assert.equal(await memory('p226'), '');
  await askPilot('@Voss A bell can ring and glow.');
  await askPilot('@Voss A drum can ring and glow.');
  await askPilot('@Voss Any patterns?');
  assert.match(await askPilot('@Voss Share the pattern.'), /GlassBolt/i);
  assert.match(await askPilot('@GlassBolt What did you hear about the pattern?'), /Voss/);
  await database
    .prepare("INSERT INTO command_contacts(account_id,pilot,bond,muted) VALUES(?1,'p227','none',1)")
    .bind(id)
    .run();
  assert.doesNotMatch(await askPilot('@GlassBolt Who told you?'), /Voss/);
  await askPilot('@GlassBolt Forget the shared words.');
  assert.doesNotMatch(await memory('p226'), /"culture"/);
  assert.match(await memory('p227'), /"culture"/);
});

test('erasing a nickname removes both directions and active topics but keeps other facts', () => {
  const book = notebook();
  say(book, 'I call my bicycle Zinnia.');
  assert.match(say(book, 'What is my bicycle called?').text, /zinnia/i);
  say(book, 'My favorite fruit is pineapple.');
  assert.match(say(book, 'Forget the name of my bicycle.').text, /drop/i);
  assert.doesNotMatch(JSON.stringify(saved(book)), /zinnia/i);
  assert.match(say(book, 'What is my favorite fruit?').text, /pineapple/i);
});
