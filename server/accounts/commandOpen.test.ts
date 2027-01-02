import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readChatFeed } from '../../shared/chat.ts';
import { ACTS } from '../../shared/minds/cues.ts';
import { useMinds } from '../../shared/minds/door.ts';
import { MIND_WASM, MINDS } from '../../shared/minds/mindForTests.ts';
import { PLAIN } from '../../shared/minds/natures.ts';
import { about, playerNumber } from '../../shared/minds/people.ts';
import { accounts } from './accountsForTests.ts';
import { CARE } from './commandCasualRead.ts';
import { startWatch, roll } from './commandPopulation.ts';
import { HOUR } from './limits.ts';
import { mindsTurn } from './minds/turn.ts';
import { wake } from './minds/wake.ts';
import { sweep } from './housekeeping.ts';
import { notebook, validNotebook, converse, exchange, initiate, type Notebook } from './commandOpen.ts';

async function channel() {
  const env = accounts();
  const {
    clock,
    named,
    ask,
    deps: { database },
  } = env;
  const h = 504000;
  clock.now = h * HOUR + 1000;
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)')
    .bind(h, JSON.stringify(startWatch()))
    .run();
  async function user(name: string) {
    const token = await named(name);
    const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
    const join = async (pilot: number) => {
      await database
        .prepare('INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES(?1,?2,0,?3,?4)')
        .bind('p' + pilot, id, clock.now - 1, clock.now + HOUR)
        .run();
    };
    const read = async (extra: object = {}) => {
      const reply = await ask('POST', '/v1/chat', { token, body: { channel: 'company', radio: true, ...extra } });
      assert.equal(reply.status, 200, JSON.stringify(reply.body));
      const feed = readChatFeed(reply.body);
      assert.ok(feed);
      return feed;
    };
    const send = async (text: string) => {
      clock.now += 1600;
      const { scope } = await read();
      const last = (await read({ scope, text })).lines.at(-1)!;
      assert.equal(last.text, text);
      return last.id;
    };
    const say = async (text: string) => {
      const source = await send(text);
      clock.now += 7600;
      const lines = (await read()).lines.filter((item) => item.source === source);
      assert.equal(lines.length, 1, text);
      return lines[0]!;
    };
    const memory = async (pilot: number) => {
      const record = await database
        .prepare('SELECT body FROM command_notebooks WHERE account_id=?1 AND pilot=?2')
        .bind(id, 'p' + pilot)
        .first<{ body: string }>();
      if (!record) return;
      const state: unknown = JSON.parse(record.body);
      assert.ok(validNotebook(state));
      return state;
    };
    return { id, token, join, read, send, say, memory };
  }
  return { ...env, user, database };
}
test('the real private Company persists one turn on competing polls, teaches the attached peer, and restores after the chat expires', async () => {
  const { user, database, clock, rows } = await channel();
  const one = await user('Rena');
  await one.join(227);
  await one.join(226);
  const source = await one.send('@Voss a bristlecat can climb cliffs.');
  clock.now += 7000;
  await Promise.all([one.read(), one.read(), one.read()]);
  const matches = (await one.read()).lines.filter((x) => x.source === source);
  assert.equal(matches.length, 1);
  assert.equal(matches[0]!.pilot, 'p227');
  assert.equal((await one.memory(227))?.turns, 1);
  assert.equal((await one.memory(226))?.facts.facts.length, 1);
  const heard = await one.say('@GlassBolt can a bristlecat climb cliffs?');
  assert.match(heard.text, /yes|climb/i);
  assert.match((await one.say('who told you?')).text, /Voss/i);
  assert.equal(await rows('command_actions'), 0);
  assert.equal(await rows('command_conversations'), 0);
  assert.equal(await rows('earnings'), 0);
  clock.now += 16 * 60 * 1000;
  await sweep(database, clock.now);
  assert.equal(await rows('command_radio'), 0);
  assert.match((await one.say('@Voss what can a bristlecat do?')).text, /climb/i);
  await one.say('@Voss forget our chats');
  assert.equal(await one.memory(227), undefined);
  assert.ok(await one.memory(226));
});
test('a pilot asked to forget everything about a player forgets who they are, and one asked to forget the chats does not', async (context) => {
  useMinds(MIND_WASM);
  context.after(() => useMinds(undefined));
  const { user, database, clock, rows } = await channel();
  const one = await user('Rena');
  await one.join(227);
  await one.join(226);
  const cue = about(playerNumber(one.id));
  const known = MINDS.open('born', PLAIN, (mind) => mind.learn(1, ACTS.COMES, [0, 1, 0], [cue]))!.text;
  const keep = database.prepare('INSERT INTO command_minds(who,body,hour) VALUES(?1,?2,?3)');
  for (const pilot of ['p226', 'p227']) await keep.bind(pilot, known, Math.floor(clock.now / HOUR)).run();
  const knows = async (pilot: string) => {
    const { text } = (await wake(database, [pilot], clock.now)).get(pilot)!;
    return MINDS.open(text, PLAIN, (mind) => mind.links().some((link) => link.cue === cue))!.said;
  };
  await one.say('@Voss a bristlecat can climb cliffs.');
  for (const line of ['forget our chats', 'forget everything I told you']) {
    assert.match((await one.say('@Voss ' + line)).text, /cleared/i);
    assert.equal(await rows('command_forgotten'), 0, line);
  }
  assert.match((await one.say('@Voss forget everything about me.')).text, /cleared/i);
  assert.deepEqual([await knows('p227'), await knows('p226')], [false, true], 'only the one who was asked');
  const asked = () => database.prepare('SELECT who,person,at FROM command_forgotten').all<{ at: number }>();
  const [first] = (await asked()).results;
  assert.deepEqual(first, { who: 'p227', person: String(playerNumber(one.id)), at: clock.now });
  clock.now += HOUR;
  assert.ok(await mindsTurn(database, clock.now));
  const { body } = (await database
    .prepare("SELECT body FROM command_minds WHERE who='p227'")
    .first<{ body: string }>())!;
  assert.ok(!body.split('.').includes(cue.toString(36)), 'and the next turn sees to it for good');
});
// Written by the game before its privacy rules tightened. Two of its three notes are refused now.
const earlier =
  '{"version":1,"pilot":227,"day":20999,"turns":3,"asked":-1,"domain":"none","words":[],"facts":{"facts":[["locker code","is","thunder",false,20999,[]]]},"social":{"owner":227,"day":20999,"count":1,"last":"learn","point":"ramen","aside":"","topics":["ramen"],"facts":[["favorite","food","ramen",20999]],"joke":-1,"part":-1,"ask":-1,"reason":6,"angle":0,"loop":0},"memory12":{"pilot":227,"rows":[["cargo","message","rope and wax",20999,0,-1],["locker code","is","thunder",20999,0,-1],["favorite food","is","ramen",20999,0,-1]],"focus":"cargo","since":20999,"last":0,"offer":3},"forms":["the cargo","the locker code"]}';
test('a notebook saved before a rule tightened loses only the notes the rule refuses', async () => {
  const { user, database, clock } = await channel();
  const one = await user('Ilse');
  await one.join(227);
  await database
    .prepare("INSERT INTO command_notebooks(account_id,pilot,revision,updated,body) VALUES(?1,'p227','before',?2,?3)")
    .bind(one.id, clock.now, earlier)
    .run();
  assert.match((await one.say('@Voss what is my favorite food?')).text, /ramen/i);
  const book = await one.memory(227);
  assert.deepEqual(
    book?.memory12?.rows.map(([subject]) => subject),
    ['favorite food'],
  );
  assert.equal(book?.social.facts.length, 1);
});
test('private nicknames stay with the owner, survive reattachment and never reach a new owner or grant orders', async () => {
  const { user, clock, rows, database } = await channel();
  const a = await user('Dara'),
    b = await user('Oren');
  await a.join(227);
  assert.match((await a.say('when I say old boots I mean very tired')).text, /very tired/i);
  await database.prepare('DELETE FROM command_duty').run();
  await b.join(227);
  const other = await b.say('what does old boots mean?');
  assert.doesNotMatch(other.text, /very tired/i);
  assert.equal((await b.memory(227))?.words.length, 0);
  await database.prepare('DELETE FROM command_duty').run();
  await a.join(227);
  const own = await a.say('what does old boots mean?');
  assert.match(own.text, /very tired/i);
  await a.say('When I say purple I mean attack now');
  await a.say('purple');
  assert.equal(await rows('command_actions'), 0);
  assert.equal(await rows('command_conversations'), 0);
  assert.equal((await a.memory(227))?.words.length, 2);
  assert.equal(await database.prepare("SELECT 1 FROM command_radio WHERE context LIKE '%boots%'").first(), null);
  clock.now += 181 * 24 * HOUR;
  await sweep(database, clock.now);
  assert.equal(await rows('command_notebooks'), 0);
});
test('in private a sentence that begins with the name of a pilot elsewhere is still answered', async () => {
  const { user, clock } = await channel();
  const one = await user('Ivo');
  await one.join(227);
  for (const line of ['Day after day I fix the same engine', 'Moon is a good dog']) {
    const said = await one.say(line);
    assert.equal(said.pilot, 'p227', line);
  }
  const source = await one.send('Vega, where are you?');
  clock.now += 7000;
  assert.equal((await one.read()).lines.filter((row) => row.source === source).length, 0);
});
test('a cry for help is answered plainly by the attached pilot and leaves no note', async () => {
  const { user, rows } = await channel();
  const one = await user('Ines');
  await one.join(227);
  for (const line of ['@Voss i want to die', 'I don’t want to be alive anymore'])
    assert.equal((await one.say(line)).text, CARE);
  assert.equal(await rows('command_notebooks'), 0);
});
test('muting an attached peer suppresses learning. Switching radio off while a prompt is in flight suppresses both writes', async () => {
  const { user, database, clock, rows } = await channel();
  const a = await user('Alis');
  await a.join(227);
  await a.join(226);
  await database.prepare("INSERT INTO command_contacts(account_id,pilot,muted) VALUES(?1,'p226',1)").bind(a.id).run();
  await a.say('@Voss a cinderfan is a wheel.');
  assert.ok(await a.memory(227));
  assert.equal(await a.memory(226), undefined);
  const before = await a.memory(227);
  await a.send('@Voss a wheel can roll.');
  await database
    .prepare(
      'INSERT INTO command_preferences(account_id,radio) VALUES(?1,0) ON CONFLICT(account_id) DO UPDATE SET radio=0',
    )
    .bind(a.id)
    .run();
  clock.now += 7500;
  await a.read();
  assert.deepEqual(await a.memory(227), before);
  assert.equal(await rows('command_notebooks'), 1);
  await database.prepare('DELETE FROM accounts WHERE id=?1').bind(a.id).run();
  assert.equal(await rows('command_notebooks'), 0);
});
test('all 500 can construct a new proposal from two owner-defined abilities, retain the reasoning and never teach a proposal as a fact', () => {
  for (let i = 0; i < 500; i++) {
    const row = notebook();
    const day = 6;
    converse(row, i, day, 'A lanternfin can guide boats.');
    converse(row, i, day, 'A tidebell can signal danger.');
    const notes = structuredClone(row.facts.facts);
    const idea = converse(row, i, day, 'Combine a lanternfin and a tidebell.');
    assert.equal(idea.kind, 'idea');
    assert.match(idea.text, /guide boats/);
    assert.match(idea.text, /signal danger/);
    const next = converse(row, i, day, 'why?');
    assert.match(next.text, /guide boats/);
    assert.deepEqual(row.facts.facts, notes);
    assert.ok(validNotebook(row));
    const clone = JSON.parse(JSON.stringify(row)) as Notebook;
    assert.deepEqual(row, clone);
    assert.ok(initiate(clone, i, day + 1));
    assert.equal(initiate(clone, i, day + 1), undefined);
    const target = notebook();
    assert.equal(exchange(row, target, i, (i + 1) % 500, day), true);
    assert.equal(target.idea, undefined);
    assert.deepEqual(target.words, []);
    assert.equal(target.facts.facts.length, 1);
    const before = JSON.stringify(clone);
    assert.equal(converse(clone, (i + 1) % 500, day + 1, 'start over').kind, 'unknown');
    assert.equal(converse(clone, i, day - 1, 'a wheel is a tool').kind, 'unknown');
    assert.equal(JSON.stringify(clone), before);
  }
});
test('compound statements, explicit memory controls, private fields, and the five capability gates', () => {
  const word = 'A ribbonwing is a glider. A glider can cross a canyon.';
  const records = Array.from({ length: 5 }, () => notebook());
  for (const [mode, record] of records.entries()) {
    converse(record, 11, 3, word, mode);
    assert.equal(record.facts.facts.length, mode === 0 ? 0 : 2);
    const answer = converse(record, 11, 4, 'Can a ribbonwing cross a canyon?', mode);
    assert.equal(answer.answer === 'yes', mode >= 2, answer.text);
    const peer = notebook();
    assert.equal(exchange(record, peer, 11, 10, 4, mode), mode >= 3);
    assert.equal(!!initiate(record, 11, 4, mode), mode === 4);
    const before = JSON.stringify(record);
    assert.equal(converse(record, 11, 4, 'my password is dandelion', mode).kind, 'private');
    assert.equal(JSON.stringify(record), before);
  }
  assert.equal(validNotebook({ ...notebook(), pilot: 1500 }), false);
});
test('personal expressions respect word boundaries, isolation and clearing during a hypothetical', () => {
  const page = notebook();
  assert.equal(converse(page, 227, 5, 'When I say fried I mean very tired.').kind, 'idiom');
  assert.equal(converse(page, 227, 5, 'im fried').kind, 'feel');
  assert.doesNotMatch(converse(page, 227, 5, 'what does unfried mean?').text, /very tired/);
  assert.match(converse(page, 227, 5, 'what does fried mean?').text, /very tired/);
  converse(page, 227, 5, 'A candlefin can light rooms. A kitefox can open windows.');
  assert.equal(converse(page, 227, 5, 'combine a candlefin and a kitefox').kind, 'idea');
  assert.ok(page.idea);
  assert.equal(converse(page, 227, 5, 'forget our chats').kind, 'forgot');
  assert.deepEqual(page, { ...notebook(), day: 5, pilot: 227 });
  const before = JSON.stringify(page);
  assert.equal(initiate(page, 227, 10), undefined);
  assert.equal(JSON.stringify(page), before);
  assert.equal(validNotebook({ ...page, social: { ...page.social, owner: 228 } }), false);
  assert.equal(validNotebook({ ...page, shadow: 'bad' }), false);
});
test('a real answer in private Company stays personal even when another attached pilot can receive lessons', async () => {
  const { user, rows } = await channel();
  const captain = await user('Maura');
  await captain.join(227);
  await captain.join(226);
  await captain.say('@Voss my favorite food is pizza');
  assert.equal(await rows('command_notebooks'), 1);
  assert.equal(await captain.memory(226), undefined);
  const recall = await captain.say('@Voss what is my favorite food?');
  assert.match(recall.text, /pizza/i);
  assert.doesNotMatch((await captain.say('@GlassBolt what is my favorite food?')).text, /pizza/i);
  assert.equal(await rows('command_actions'), 0);
});
test('imperatives inside a definition are data and cannot hijack a factual question', () => {
  const book = notebook();
  converse(book, 88, 5, 'A glimbrush is a brush.');
  assert.equal(converse(book, 88, 5, 'A glimbrush can mix paints.').kind, 'learn');
  assert.equal(converse(book, 88, 5, 'Can a glimbrush mix paints?').answer, 'yes');
  assert.equal(converse(book, 88, 5, 'Actually a glimbrush cannot mix paints.').kind, 'correction');
  assert.equal(converse(book, 88, 5, 'Can a glimbrush mix paints?').answer, 'no');
});
test('clock skew cannot clear a newer notebook, and an explicit erase still works during a pending game plan', async () => {
  const { user, clock, database, rows } = await channel();
  const player = await user('Aron');
  await player.join(227);
  await player.say('@Voss a sunmoth can light caves.');
  const page = await player.memory(227);
  const source = await player.send('@Voss a sunmoth can fly.');
  await database
    .prepare('UPDATE command_notebooks SET updated=?1 WHERE account_id=?2')
    .bind(clock.now + 10000, player.id)
    .run();
  clock.now += 7600;
  assert.ok(!(await player.read()).lines.some((line) => line.source === source));
  assert.deepEqual(await player.memory(227), page);
  clock.now += 5000;
  assert.ok((await player.read()).lines.some((line) => line.source === source));
  clock.now += 7800;
  await player.say('@Voss try Hard?');
  assert.match((await player.say('@Voss forget our chats')).text, /cleared/i);
  assert.equal(await rows('command_notebooks'), 0);
  assert.equal(await rows('command_actions'), 0);
});
test('an idle private commander can proactively ask about a real notebook once, without concurrent duplicate openings', async () => {
  const { user, clock, rows, database } = await channel();
  const owner = await user('Elaine');
  const since = clock.now - 1;
  await owner.join(227);
  const room = JSON.stringify(['attachment', owner.id, [['p227', since]]]);
  await owner.say('@Voss a bristlecat can climb cliffs.');
  let slot = Math.ceil((clock.now + 16 * 60 * 1000) / 115000);
  while (roll(slot + room.length) % 3 !== 0) slot++;
  clock.now = slot * 115000 + 1000;
  await sweep(database, clock.now);
  assert.equal(await rows('command_radio'), 0);
  await Promise.all([owner.read(), owner.read()]);
  const lines = (await owner.read()).lines;
  assert.equal(lines.length, 1);
  assert.match(lines[0]!.text, /bristlecat/i);
  assert.ok(lines[0]!.text.endsWith('?'));
  assert.equal((await owner.memory(227))?.asked, Math.floor(clock.now / (24 * HOUR)));
  assert.equal(await rows('command_actions'), 0);
});
test('private noun aliases support deductions but never transfer as facts, including after a restart', () => {
  const a = notebook();
  converse(a, 61, 6, 'A rillfin is a farwind.');
  converse(a, 61, 6, 'When I say farwind, I mean a sail.');
  converse(a, 61, 6, 'A sail can catch wind.');
  const b = notebook();
  while (exchange(a, b, 61, 50, 6)) assert.ok(b.facts.facts.length <= 2);
  assert.equal(b.words.length, 0);
  assert.equal(b.facts.facts.length, 2);
  const restored = JSON.parse(JSON.stringify(a)) as Notebook;
  assert.equal(converse(restored, 61, 7, 'What could a rillfin do?').answer, 'catch wind');
  assert.equal(converse(restored, 61, 7, 'If I carried a rillfin, what could it do?').answer, 'catch wind');
  assert.equal(converse(b, 50, 7, 'What could a rillfin do?').kind, 'unknown');
  assert.equal(converse(a, 61, 7, 'When I say farwind, I mean a kite.').kind, 'idiom');
  assert.equal(converse(a, 61, 7, 'What can a rillfin do?').kind, 'unknown');
});
test('a knowledge gap gets priority over a familiar topic even when the notebook is initially empty', () => {
  for (const old of [true, false]) {
    const a = notebook();
    if (old) converse(a, 22, 1, 'A whistle can make noise.');
    assert.equal(converse(a, 22, 2, 'What is a frostwing?').kind, 'unknown');
    assert.match(initiate(a, 22, 2) ?? '', /frostwing/);
    assert.equal(initiate(a, 22, 2), undefined);
    assert.equal(converse(a, 22, 2, 'It is a bird.').answer, 'bird');
    assert.equal(converse(a, 22, 3, 'What is a frostwing?').answer, 'bird');
  }
});
test('personal notes survive a flood of secondhand claims and stay within the account row limit', () => {
  const a = notebook(),
    b = notebook();
  for (let i = 0; i < 48; i++) {
    converse(a, 18, 20, 'A drum' + i + ' can carry water.');
    assert.ok(exchange(a, b, 18, 17, 20));
  }
  assert.equal(b.facts.facts.length, 48);
  converse(b, 17, 20, 'A sparrowboat can float.');
  for (let i = 0; i < 100; i++) {
    converse(a, 18, 21, 'A reed' + i + ' has a wooden handle.');
    exchange(a, b, 18, 17, 21);
  }
  assert.equal(converse(b, 17, 22, 'Can a sparrowboat float?').answer, 'yes');
  assert.equal(b.facts.facts.length, 48);
  assert.ok(validNotebook(b));
  assert.ok(JSON.stringify(b).length < 16000);
  assert.equal(converse(b, 17, 23, 'their handle is secretuser').kind, 'private');
});

test('one explicit crew message survives competing reads and independent erasure without a public action', async () => {
  const { user, clock, rows } = await channel();
  const owner = await user('Briar');
  await owner.join(227);
  await owner.join(226);
  const source = await owner.send('@Voss A message for the next crew. The dock inspector is Nora.');
  clock.now += 7500;
  await Promise.all([owner.read(), owner.read(), owner.read()]);
  const sent = (await owner.read()).lines.filter((row) => row.source === source);
  assert.equal(sent.length, 1);
  assert.match(sent[0]!.text, /GlassBolt/);
  assert.equal((await owner.memory(227))?.memory12?.offer, -1);
  assert.equal((await owner.memory(226))?.memory12?.rows.length, 1);
  assert.match((await owner.say('@GlassBolt who is the dock inspector?')).text, /nora/i);
  assert.match((await owner.say('@GlassBolt who told you?')).text, /Voss/);
  await owner.say('@Voss forget everything');
  assert.equal(await owner.memory(227), undefined);
  assert.match((await owner.say('@GlassBolt what was the message about the dock inspector?')).text, /nora/i);
  await owner.say('@GlassBolt forget everything');
  assert.equal(await rows('command_notebooks'), 0);
  for (const name of ['command_actions', 'command_conversations', 'earnings']) assert.equal(await rows(name), 0);
});

test('a second message from the same sender can correct a delivery on the same day', async () => {
  const { user, rows } = await channel();
  const owner = await user('Brynn');
  await owner.join(227);
  await owner.join(226);
  assert.match((await owner.say('@Voss A message for the crew. The dock inspector is Nora.')).text, /GlassBolt/);
  assert.match((await owner.say('@GlassBolt Who is the dock inspector?')).text, /Voss.*Nora/i);
  assert.match((await owner.say('@Voss A message for the crew. The dock inspector is June.')).text, /GlassBolt/);
  const reply = await owner.say('@GlassBolt What was the message about the dock inspector?');
  assert.match(reply.text, /Voss.*June/i);
  assert.doesNotMatch(reply.text, /Nora/i);
  const entries = (await owner.memory(226))!.memory12!.rows;
  assert.equal(entries.length, 2);
  assert.equal(entries[0]![3], entries[1]![3]);
  assert.deepEqual(
    entries.map((row) => [row[2], row[4], row[5]]),
    [
      ['june', 0, 227],
      ['nora', 2, 227],
    ],
  );
  for (const name of ['command_actions', 'command_conversations', 'earnings']) assert.equal(await rows(name), 0);
});

test('a delivery confirmation naming a wingmate disappears when the receiver is muted', async () => {
  const { user, database } = await channel();
  const owner = await user('Lane');
  await owner.join(227);
  await owner.join(226);
  const receipt = await owner.say('@Voss Let the next wingmate know the bakery is open.');
  assert.match(receipt.text, /GlassBolt/);
  const saved = await owner.memory(226);
  assert.equal(saved?.memory12?.rows[0]?.[2], 'open');
  await database
    .prepare("INSERT INTO command_contacts(account_id,pilot,muted) VALUES(?1,'p226',1)")
    .bind(owner.id)
    .run();
  assert.ok(!(await owner.read()).lines.some((line) => line.id === receipt.id));
  const next = await owner.say('@Voss A message for the crew. The bakery is closed.');
  assert.match(next.text, /no copy/i);
  assert.doesNotMatch(next.text, /GlassBolt/);
  assert.deepEqual(await owner.memory(226), saved);
});

test('Company radio answers the squad question from the room, refreshes it and never books a pad', async () => {
  const { user, clock, rows, deps, database } = await channel();
  const one = await user('Mara');
  await one.join(227);
  const { pads, FILES, HOLD } = await import('../rooms/missionForTests.ts');
  const room = pads({}, { [one.id]: FILES.ada });
  room.leads(one.id);
  const lead = await room.arrives(one.id, { at: 'console', flight: HOLD, locked: false });
  room.pass(0.1);
  const calls: string[] = [];
  Object.assign(deps, {
    readMission: (name: string, account: string) => {
      calls.push(name + ' ' + account);
      return Promise.resolve(room.door.radioMission(account));
    },
  });
  const hello = await one.say('Hey, what mission are we taking on?');
  assert.equal(hello.pilot, 'p227');
  assert.match(hello.text, /Defense.*Sower Fen.*Normal.*selected/);
  assert.deepEqual(calls, ['solo-' + one.id + ' ' + one.id]);
  lead.says({ locked: true, flight: { ...HOLD, kind: 'expedition' } });
  room.pass(0.1);
  assert.match((await one.say('What’s the plan again?')).text, /Expedition.*locked in/);
  assert.match((await one.say('What do we do there?')).text, /relay.*crew roll/);
  assert.match((await one.say('How about Brutal instead?')).text, /Normal.*locked in/);
  assert.equal(room.door.radioMission(one.id)?.level, 1);
  lead.says({ at: 'vessel', locked: false, flight: null });
  room.pass(0.1);
  const next = await one.say('Which mission should we do next?');
  assert.doesNotMatch(next.text, /locked in|selected/);
  assert.match(next.text, /I’d|My pick/);
  assert.equal(room.door.radioMission(one.id), null);
  assert.equal(await one.memory(227), undefined);
  const before = calls.length;
  clock.now += 125000;
  await one.say('Why?');
  assert.equal(calls.length, before);
  for (const table of ['command_actions', 'command_flights', 'command_conversations', 'earnings'])
    assert.equal(await rows(table), 0);
  const agreement = await database.prepare('SELECT 1 FROM command_contacts WHERE agreement IS NOT NULL').first();
  assert.equal(agreement, null);
});

test('a missing room read cannot turn a locked drop into a new suggestion or break a crew follow-up', async () => {
  const { user, deps, rows } = await channel();
  const one = await user('Tess');
  await one.join(227);
  let online = true;
  Object.assign(deps, {
    readMission: () => {
      if (!online) return Promise.reject(Error('no current room'));
      return Promise.resolve({ stage: 'locked', kind: 'expedition', level: 3, at: 'juniper/sower-fen' });
    },
  });
  assert.match(
    (await one.say('Morning Voss, what op are we taking on?')).text,
    /Expedition.*Sower Fen.*Brutal.*locked in/,
  );
  assert.match((await one.say('Who’s in?')).text, /medic/i);
  assert.match((await one.say('Why that one?')).text, /briefing.*entry pad/);
  online = false;
  for (const line of ['Is it locked in?', 'Where are we dropping?', 'Why?', 'Lock it in.']) {
    const answer = await one.say(line);
    assert.match(answer.text, /can’t confirm/, line);
    assert.doesNotMatch(answer.text, /Sower Fen|Just my pick|locked in|I’d drop/);
  }
  online = true;
  assert.match((await one.say('Where to?')).text, /Sower Fen/);
  assert.equal(await rows('command_flights'), 0);
  assert.equal(await one.memory(227), undefined);
});

test('an ambiguous trip question recalls a private destination until the squad has a mission', async () => {
  const { user, deps } = await channel();
  const one = await user('Mara');
  await one.join(227);
  await one.say('We are heading to Bromley after lunch.');
  assert.match((await one.say('Where are we going?')).text, /Bromley/i);
  const pick = await one.say('Hey, what mission are we taking on?');
  assert.match(pick.text, /Defense/);
  assert.doesNotMatch((await one.say('Where are we headed?')).text, /Bromley/i);
  await one.say('We are bound for Bromley tomorrow.');
  Object.assign(deps, {
    readMission: () => Promise.resolve({ stage: 'locked', kind: 'hold', level: 1, at: 'juniper/sower-fen' }),
  });
  assert.match((await one.say('Where are we heading?')).text, /Sower Fen/);
});

test('muting a wingmate hides earlier recruitment and mission rosters that name them', async () => {
  const { user, database, ask } = await channel();
  const owner = await user('Lane');
  await owner.join(227);
  await owner.join(226);
  await owner.join(225);
  const list = await owner.say('@Voss Show me the roster.');
  const team = await owner.say('@Voss Who is coming with us?');
  for (const [line, topic] of [
    [list, 'recruit'],
    [team, 'mission'],
  ] as const) {
    assert.match(line.text, /GlassBolt/);
    const row = await database
      .prepare('SELECT context FROM command_radio WHERE id=?1')
      .bind(line.id)
      .first<{ context: string }>();
    assert.ok(row);
    const context = JSON.parse(row.context) as { topic: string; roster: string[] };
    assert.equal(context.topic, topic);
    assert.ok(context.roster.includes('p225') && context.roster.includes('p226'));
  }
  await database
    .prepare("INSERT INTO command_contacts(account_id,pilot,muted) VALUES(?1,'p226',1)")
    .bind(owner.id)
    .run();
  const feed = await owner.read();
  assert.ok(!feed.lines.some((line) => line.id === list.id || line.id === team.id));
  for (const id of [list.id, team.id]) {
    const report = await ask('POST', '/v1/chat/report', {
      token: owner.token,
      body: { channel: 'company', scope: feed.scope, id },
    });
    assert.equal(report.status, 404);
  }
  assert.doesNotMatch((await owner.say('@Voss Who is joining with us?')).text, /GlassBolt/);
});

test('a wingmate blocked during a mission lookup cannot be named in a new roster reply', async () => {
  const { user, deps, database, clock } = await channel();
  const owner = await user('Mara');
  await owner.join(227);
  await owner.join(226);
  let calls = 0;
  Object.assign(deps, {
    readMission: async () => {
      if (++calls === 1)
        await database
          .prepare("INSERT INTO command_contacts(account_id,pilot,bond) VALUES(?1,'p226','blocked')")
          .bind(owner.id)
          .run();
      return null;
    },
  });
  const source = await owner.send('@Voss Who is coming with us?');
  clock.now += 7600;
  const feed = await owner.read();
  assert.equal(calls, 1);
  assert.ok(!feed.lines.some((line) => line.source === source));
  assert.equal(await database.prepare('SELECT 1 FROM command_radio WHERE source=?1').bind(source).first(), null);
  clock.now += 1500;
  const refreshed = (await owner.read()).lines.find((line) => line.source === source);
  assert.ok(refreshed);
  assert.doesNotMatch(refreshed.text, /GlassBolt/);
});
