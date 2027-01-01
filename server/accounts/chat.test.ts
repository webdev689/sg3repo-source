import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import {
  CHAT_CHANNELS,
  CHAT_LENGTH,
  CHAT_LINES,
  type ChatChannel,
  cleanLine,
  readChatFeed,
} from '../../shared/chat.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { BLOCKED, BLOCKED_WHOLE } from './blockedWords.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';
import { AWAY_MS } from './companies.ts';
import type { Statement } from './database.ts';
import { sweep } from './housekeeping.ts';
import { HOUR, MINUTE } from './limits.ts';
import { ORBIT_MS, orbit } from './orbit.ts';
import { PLACE_MS, stay } from './places.ts';
import { deleteSave, keepSave } from './saves.ts';

async function world() {
  const made = accounts();
  const {
    ask,
    clock,
    named,
    deps: { database },
  } = made;
  const player = async (name: string) => {
    const token = await named(name);
    const { account } = (await ask('GET', '/v1/me', { token })).body as { account: { id: string } };
    const chat = (body: object, report = false) =>
      ask('POST', report ? '/v1/chat/report' : '/v1/chat', { token, body });
    const feed = async (channel: ChatChannel) => {
      const answer = await chat({ channel });
      assert.equal(answer.status, 200, JSON.stringify(answer.body));
      const read = readChatFeed(answer.body);
      assert.ok(read);
      assert.equal(read.self, name);
      return read;
    };
    const say = async (channel: ChatChannel, text: string) => {
      const { scope } = await feed(channel);
      const reply = await chat({ channel, scope, text });
      assert.equal(reply.status, 200, JSON.stringify(reply.body));
      const read = readChatFeed(reply.body);
      assert.ok(read);
      return read.lines.at(-1)!;
    };
    const social = async (action: string, whom: string) => {
      const answer = await ask('POST', '/v1/social/ask', { token, body: { ask: action, name: whom } });
      assert.equal(answer.status, 200, JSON.stringify(answer.body));
    };
    const board = async (planet: string) => {
      clock.now++;
      const body = JSON.stringify({ alias: name, planet, cleared: true, intro: { vessel: 'Night Heron', livery: 0 } });
      assert.ok(await keepSave(database, account.id, savedGame(0), body, clock.now, true));
      await orbit(database, account.id, 0, clock.now);
    };
    return { id: account.id, chat, feed, say, social, board };
  };
  const [ada, ben, cal] = await Promise.all([player('Ada'), player('Ben'), player('Cal')]);
  const land = (copy: number, ...people: (typeof ada)[]) =>
    stay(
      database,
      copy,
      people.map(({ id }) => ({ account: id, network: id, slot: 0 })),
      people.map(({ id }) => id),
      clock.now,
    );
  return { ...made, database, ada, ben, cal, land };
}

test('the city, account and exact copy come from the server, including when moving between reads and sends', async () => {
  const { ada, ben, cal, guest, ask, land, clock, rows } = await world();
  assert.equal((await ask('POST', '/v1/chat', { token: await guest(), body: { channel: 'court' } })).status, 403);
  assert.equal((await ada.chat({ channel: 'court' })).status, 409);
  assert.equal((await ada.chat({ channel: 'all' })).status, 400);
  await land(1, ada, ben);
  await land(2, cal);
  const { scope } = await ada.feed('court');
  assert.equal((await ada.chat({ channel: 'court', scope, text: 'Hello', name: 'Ben' })).status, 400);
  assert.equal((await ben.chat({ channel: 'court', scope, text: 'Hello' })).status, 409);
  const line = await ada.say('court', '  Hello\n\t Sol Court! 👋 ');
  assert.deepEqual(line, { id: line.id, name: 'Ada', at: clock.now, text: 'Hello Sol Court! 👋' });
  assert.deepEqual((await ben.feed('court')).lines, [line]);
  assert.deepEqual((await cal.feed('court')).lines, []);
  await land(2, ada, cal);
  assert.equal((await ada.chat({ channel: 'court', scope, text: 'Old draft' })).status, 409);
  assert.deepEqual((await ada.feed('court')).lines, []);
  assert.equal(await rows('chat_lines'), 1);
  clock.now += PLACE_MS;
  assert.equal((await ada.chat({ channel: 'court' })).status, 409);
});

test('changing copies between validating a draft and writing it sends nothing to either audience', async () => {
  const { ada, ben, cal, land, database, rows } = await world();
  await land(1, ada, ben);
  await land(2, cal);
  const { scope } = await ada.feed('court');
  const batch = database.batch.bind(database);
  database.batch = async <Row>(statements: Statement[]) => {
    database.batch = batch;
    await land(2, ada, cal);
    return batch<Row>(statements);
  };
  assert.equal((await ada.chat({ channel: 'court', scope, text: 'Private draft' })).status, 409);
  assert.equal(await rows('chat_lines'), 0);
  assert.notEqual((await ada.feed('court')).scope, scope);
});

test('orbit is per planet and copy, gives way to verified city attendance and expires with the heartbeat', async () => {
  const { ada, ben, cal, land, database, clock } = await world();
  await ada.board('Raum');
  await ben.board('Raum');
  await cal.board('Nacre');
  const line = await ada.say('orbit', 'Welcome to Raum');
  assert.deepEqual((await ben.feed('orbit')).lines, [line]);
  assert.deepEqual((await cal.feed('orbit')).lines, []);
  const { scope } = await ben.feed('orbit');
  await database.prepare('UPDATE orbits SET copy = 2 WHERE account_id = ?1').bind(ben.id).run();
  assert.deepEqual((await ben.feed('orbit')).lines, []);
  assert.equal((await ben.chat({ channel: 'orbit', scope, text: 'Old copy' })).status, 409);
  await land(1, ada);
  assert.equal((await ada.chat({ channel: 'orbit' })).status, 409);
  await land(1);
  assert.deepEqual((await ada.feed('orbit')).lines, [line]);
  clock.now += ORBIT_MS;
  assert.equal((await ada.chat({ channel: 'orbit' })).status, 409);
});

test('Company history is private to its members and excludes lines before joining or after leaving', async () => {
  const { ada, ben, cal, clock } = await world();
  await ada.social('invite', 'Ben');
  assert.equal((await ben.chat({ channel: 'company' })).status, 409);
  await ben.social('accept', 'Ada');
  clock.now++;
  const first = await ben.say('company', 'On my way');
  assert.deepEqual((await ada.feed('company')).lines, [first]);
  clock.now++;
  await ada.social('invite', 'Cal');
  await cal.social('accept', 'Ada');
  clock.now++;
  assert.deepEqual((await cal.feed('company')).lines, []);
  const later = await ada.say('company', 'All aboard');
  assert.deepEqual((await cal.feed('company')).lines, [later]);
  const { scope } = await ben.feed('company');
  await ben.social('leave', 'Ada');
  assert.equal((await ben.chat({ channel: 'company' })).status, 409);
  assert.equal((await ben.chat({ channel: 'company', scope, text: 'After leaving' })).status, 409);
  assert.deepEqual((await ada.feed('company')).lines, [first, later]);
});

test('a block hides messages both ways, including previously sent messages, without telling either speaker', async () => {
  const { ada, ben, cal, land } = await world();
  await land(1, ada, ben, cal);
  const first = await ada.say('court', 'Moving out');
  await ben.social('block', 'Ada');
  const later = await ben.say('court', 'At the gate');
  assert.deepEqual((await ben.feed('court')).lines, [later]);
  assert.deepEqual((await ada.feed('court')).lines, [first]);
  assert.deepEqual((await cal.feed('court')).lines, [first, later]);
  await ben.social('unblock', 'Ada');
  assert.deepEqual((await ben.feed('court')).lines, [first, later]);
});

test('reports preserve only the original line, accept it once from a witness, and expire separately from chat', async () => {
  const { ada, ben, cal, land, database, clock, rows } = await world();
  await land(1, ada, ben);
  await land(2, cal);
  const { id } = await ada.say('court', 'At the north gate');
  const report = async (player: typeof ada, extra = {}) =>
    player.chat({ channel: 'court', id, scope: (await player.feed('court')).scope, ...extra }, true);
  assert.equal((await report(cal)).status, 404);
  assert.equal((await report(ada)).status, 404);
  assert.equal((await report(ben, { text: 'Something else' })).status, 400);
  assert.deepEqual((await report(ben)).body, { reported: true });
  assert.equal((await report(ben)).status, 404);
  assert.deepEqual((await ben.feed('court')).lines, []);
  assert.equal((await ada.feed('court')).lines.length, 1);
  const stored = await database.prepare('SELECT author_id, reporter_id, words FROM chat_reports').first();
  assert.deepEqual(stored, { author_id: ada.id, reporter_id: ben.id, words: 'At the north gate' });
  const sent = clock.now;
  clock.now += 15 * MINUTE;
  await land(1, ada, ben);
  assert.deepEqual((await ada.feed('court')).lines, []);
  await sweep(database, clock.now);
  assert.equal(await rows('chat_lines'), 0);
  assert.equal(await rows('chat_reports'), 1);
  await sweep(database, sent + 30 * 24 * HOUR);
  assert.equal(await rows('chat_reports'), 0);
});

test('control marks, empty and broken text, links, likely contact numbers and obfuscated abuse are refused', async () => {
  const { ada, land, rows } = await world();
  await land(1, ada);
  const { scope } = await ada.feed('court');
  for (const text of [
    23,
    null,
    ' ',
    '\u200d\u2800',
    '\u200bname',
    '\u202ehello',
    '\ud800',
    'x'.repeat(CHAT_LENGTH + 1),
    'https://example.com',
    'discord.gg/test',
    '@everyone',
    '(555) 012-3456',
    'f u c k!',
    'fυсk',
    'f\u200duck',
  ])
    assert.equal((await ada.chat({ channel: 'court', scope, text })).status, 400, String(text));
  assert.equal(await rows('chat_lines'), 0);
  assert.equal(cleanLine('👨‍👩‍👧'), '👨‍👩‍👧');
  assert.equal(cleanLine('x\u030d\u030d\u030d'), 'x\u030d\u030d');
  assert.equal((await ada.say('court', 'Go ok')).text, 'Go ok');
  assert.equal((await ada.say('court', 'x'.repeat(CHAT_LENGTH))).text.length, CHAT_LENGTH);
});

test('parallel sends share rolling limits, duplicate detection and a timed moderator restriction', async () => {
  const { ada, land, database, clock, rows } = await world();
  await land(1, ada);
  const { scope } = await ada.feed('court');
  const say = async (text: string) => (await ada.chat({ channel: 'court', scope, text })).status;
  assert.deepEqual((await Promise.all(['A', 'B', 'C'].map(say))).sort(), [200, 200, 429]);
  assert.equal(await rows('chat_lines'), 2);
  clock.now += 1000;
  const { text } = (await ada.feed('court')).lines[0]!;
  assert.equal(await say(text.toLowerCase()), 429);
  await database
    .prepare('INSERT INTO chat_restrictions (account_id,until) VALUES (?1,?2)')
    .bind(ada.id, clock.now + 1000)
    .run();
  assert.equal(await say('Ready'), 403);
  clock.now += 1000;
  for (let index = 2; index < 24; index++) {
    assert.equal(await say(`Line ${index}`), 200);
    clock.now += 1000;
  }
  assert.equal(await say('Waiting'), 429);
  clock.now += MINUTE;
  assert.equal(await say('Ready'), 200);
  await sweep(database, clock.now);
  assert.equal(await rows('chat_restrictions'), 0);
});

test('only the newest window reaches the reader, in order, with no access to account identifiers', async () => {
  const { ada, ben, land, clock, database } = await world();
  await land(1, ada, ben);
  await ada.say('court', 'First');
  const add = database.prepare(
    `INSERT INTO chat_lines (id, author_id, room, audience, sent_at, words, folded)
     SELECT ?1, author_id, room, audience, ?2, ?3, folded FROM chat_lines WHERE words = ?4`,
  );
  for (let index = 0; index < CHAT_LINES; index++)
    await add.bind(crypto.randomUUID(), ++clock.now, `Line ${index}`, 'First').run();
  const feed = await ben.feed('court');
  assert.equal(feed.lines.length, CHAT_LINES);
  assert.equal(feed.lines[0]?.text, 'Line 0');
  assert.equal(feed.lines.at(-1)?.text, `Line ${CHAT_LINES - 1}`);
  assert.ok(!JSON.stringify(feed).includes(ada.id));
  assert.equal(readChatFeed({ ...feed, lines: [...feed.lines, feed.lines[0]] }), null);
  assert.equal(readChatFeed({ ...feed, lines: [{ ...feed.lines[0], text: '\u202e' }] }), null);
  const [first, second] = feed.lines;
  assert.equal(readChatFeed({ ...feed, lines: [first, first] }), null);
  assert.equal(readChatFeed({ ...feed, lines: [second, first] }), null);
  assert.equal(readChatFeed({ ...feed, lines: [{ ...first, id: '-'.repeat(36) }] }), null);
  assert.equal(readChatFeed({ ...feed, planet: 7 }), null);
});

test('the chat migration seats existing Company members and never reuses a departed seat', () => {
  const database = new DatabaseSync(':memory:');
  database.exec(`CREATE TABLE accounts (id TEXT PRIMARY KEY);
    CREATE TABLE company_members (account_id TEXT PRIMARY KEY, company_id TEXT, joined_at INTEGER);
    INSERT INTO company_members VALUES ('a','one',1),('b','one',1);`);
  database.exec(readFileSync(new URL('migrations/0019_chat.sql', import.meta.url), 'utf8'));
  const seats = () =>
    database
      .prepare('SELECT seat FROM chat_seats ORDER BY seat')
      .all()
      .map((row) => row['seat']);
  assert.deepEqual(seats(), [1, 2]);
  database.exec("DELETE FROM company_members; INSERT INTO company_members VALUES ('b','one',1);");
  assert.deepEqual(seats(), [3]);
  database.close();
});

test('joining and leaving in the same millisecond cannot hide or leak a Company line', async () => {
  const { ada, ben, cal } = await world();
  await ada.social('invite', 'Ben');
  await ben.social('accept', 'Ada');
  const host = await ada.say('company', 'Rally on me');
  assert.deepEqual((await ben.feed('company')).lines, [host]);
  const guest = await ben.say('company', 'East gate');
  const { scope } = await ada.feed('company');
  await ada.social('invite', 'Cal');
  await cal.social('accept', 'Ada');
  assert.deepEqual((await cal.feed('company')).lines, []);
  assert.equal(
    (await cal.chat({ channel: 'company', scope: (await cal.feed('company')).scope, id: host.id }, true)).status,
    404,
  );
  assert.deepEqual((await ada.feed('company')).lines, [host, guest]);
  assert.equal((await ada.chat({ channel: 'company', scope, text: 'Old draft' })).status, 409);
  const now = await ada.say('company', 'Welcome');
  assert.deepEqual((await cal.feed('company')).lines, [now]);
  const before = await ben.feed('company');
  await ben.social('leave', 'Ada');
  await ada.social('invite', 'Ben');
  await ben.social('accept', 'Ada');
  assert.notEqual((await ben.feed('company')).scope, before.scope);
  assert.deepEqual((await ben.feed('company')).lines, []);
});

test('a leader can remove a member and an invite can move one directly to another Company', async () => {
  const { ada, ben, cal, rows } = await world();
  await ada.social('invite', 'Ben');
  await ben.social('accept', 'Ada');
  await ada.social('invite', 'Cal');
  await cal.social('accept', 'Ada');
  await ben.say('company', 'At the dock');
  await ada.social('remove', 'Cal');
  assert.equal((await cal.chat({ channel: 'company' })).status, 409);
  const { scope } = await ben.feed('company');
  await cal.social('invite', 'Ben');
  await ben.social('accept', 'Cal');
  assert.equal((await ada.chat({ channel: 'company' })).status, 409);
  assert.equal(await rows('chat_seats'), 2);
  assert.equal((await ben.chat({ channel: 'company', scope, text: 'Old Company' })).status, 409);
  assert.deepEqual((await ben.feed('company')).lines, []);
  assert.deepEqual((await cal.feed('company')).lines, []);
  const next = await cal.say('company', 'Move up');
  assert.deepEqual((await ben.feed('company')).lines, [next]);
});

test('Company membership left behind by a stale social heartbeat does not grant access', async () => {
  const { ada, ben, clock } = await world();
  await ada.social('invite', 'Ben');
  await ben.social('accept', 'Ada');
  const { scope } = await ben.feed('company');
  clock.now += AWAY_MS + 1;
  assert.equal((await ben.chat({ channel: 'company' })).status, 409);
  assert.equal((await ben.chat({ channel: 'company', scope, text: 'After timeout' })).status, 409);
});

test('a slower request respects the current clock and session on delivery', async () => {
  const { ada, land, deps, clock, rows, database } = await world();
  await land(1, ada);
  const { scope } = await ada.feed('court');
  const started = clock.now;
  let reads = 0;
  Object.assign(deps, { now: () => (++reads === 1 ? started : started + PLACE_MS) });
  assert.equal((await ada.chat({ channel: 'court', scope, text: 'Old draft' })).status, 409);
  assert.equal(await rows('chat_lines'), 0);
  Object.assign(deps, { now: () => started });
  const batch = database.batch.bind(database);
  database.batch = async <Row>(statements: Statement[]) => {
    database.batch = batch;
    await database.prepare('DELETE FROM sessions WHERE account_id = ?1').bind(ada.id).run();
    return batch<Row>(statements);
  };
  assert.equal((await ada.chat({ channel: 'court', scope, text: 'Signed out' })).status, 409);
  assert.equal(await rows('chat_lines'), 0);
});

test('a new session of the same account cannot send a draft from its previous login', async () => {
  const { ada, land, ask, signIn, rows } = await world();
  await land(1, ada);
  const { scope } = await ada.feed('court');
  const token = (await signIn('Ada')).body['token'] as string;
  const answer = await ask('POST', '/v1/chat', { token, body: { channel: 'court', scope, text: 'Draft' } });
  assert.equal(answer.status, 409);
  assert.equal(await rows('chat_lines'), 0);
});

test('a former passenger loses the previous vessel’s orbit chat immediately on leaving a Company', async () => {
  const { ada, ben } = await world();
  await ada.board('Raum');
  await ben.board('Nacre');
  await ada.social('invite', 'Ben');
  await ben.social('accept', 'Ada');
  await ben.board('Nacre');
  const message = await ada.say('orbit', 'Join us');
  const before = await ben.feed('orbit');
  assert.deepEqual(before.lines, [message]);
  assert.equal(before.planet, 'Raum');
  await ben.social('leave', 'Ada');
  assert.equal((await ben.chat({ channel: 'orbit' })).status, 409);
  assert.equal((await ben.chat({ channel: 'orbit', scope: before.scope, text: 'After leaving' })).status, 409);
  await ben.board('Nacre');
  assert.deepEqual((await ben.feed('orbit')).lines, []);
  assert.equal((await ben.feed('orbit')).planet, 'Nacre');
});

test('only the current saved commander can hold an orbit open for chat', async () => {
  const { ada, database, clock, rows } = await world();
  await ada.board('Raum');
  const channel = 'orbit';
  const { scope } = await ada.feed(channel);
  // The second commander deliberately looks identical to the first.
  const body = JSON.stringify({
    alias: 'Ada',
    planet: 'Raum',
    cleared: true,
    intro: { vessel: 'Night Heron', livery: 0 },
  });
  await keepSave(database, ada.id, savedGame(2), body, ++clock.now, true);
  await orbit(database, ada.id, 2, ++clock.now);
  await deleteSave(database, ada.id, savedGame(0));
  assert.equal((await ada.feed(channel)).planet, 'Raum');
  await deleteSave(database, ada.id, savedGame(2));
  assert.equal(await rows('orbits'), 0);
  assert.equal((await ada.chat({ channel, scope, text: 'Old pilot' })).status, 409);
  await ada.board('Raum');
  await database.prepare('UPDATE orbits SET slot = -1 WHERE account_id = ?1').bind(ada.id).run();
  assert.equal((await ada.chat({ channel })).status, 409);
  await orbit(database, ada.id, 0, ++clock.now);
  await orbit(database, ada.id, 2, clock.now - 1);
  assert.equal((await ada.feed(channel)).planet, 'Raum');
  await orbit(database, ada.id, 2, ++clock.now);
  assert.equal((await ada.chat({ channel })).status, 409);
  assert.equal(await rows('orbits'), 0);
});

test('spacing and punctuation cannot make an invite, a disguised slur or a contact number pass', async () => {
  const { ada, land } = await world();
  await land(1, ada);
  const { scope } = await ada.feed('court');
  for (const text of [
    'discord . gg/test',
    'example . com',
    'bit dot ly/demo',
    'f u. c k',
    'fu ck',
    'go kill yourself',
    '٠١٢٣٤٥٦٧٨٩',
    '@ｅｖｅｒｙｏｎｅ',
  ]) {
    assert.equal((await ada.chat({ channel: 'court', scope, text })).status, 400, text);
  }
  for (const text of [
    'Go ok',
    'Go ok ty',
    'The raid is over. GG!',
    'Bit chasers',
    'Push it!',
    'The west gate. Go!',
    'Bring the assault rifle',
    'Ping 13.2. Raid at 08:00',
    'Checkpoint A . Go now',
  ]) {
    assert.equal(refusalForLine(foldedLine(text)), null, text);
  }
});

test('chat catches each blocked root both whole and spelled out', () => {
  for (const word of [...BLOCKED, ...BLOCKED_WHOLE]) {
    assert.ok(refusalForLine(word));
    assert.ok(refusalForLine([...word].join(' ')));
  }
});

test('a feed reads only its room and time window over one database trip after authentication', async () => {
  const { ada, tripsOf, planOf } = await world();
  for (const channel of CHAT_CHANNELS) {
    const trips = await tripsOf(() => ada.chat({ channel }));
    assert.equal(trips.length, 2);
    const plan = await planOf(trips.at(-1)!.at(-1)!);
    assert.ok(
      plan.some((step) => step.includes('chat_by_room (room=? AND sent_at>?)')),
      channel,
    );
  }
});
