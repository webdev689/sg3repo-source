import { sweep } from './housekeeping.ts';
import { population } from './commandPopulation.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type ChatChannel, readChatFeed } from '../../shared/chat.ts';
import type { Watch } from '../../shared/commanders.ts';
import { accounts } from './accountsForTests.ts';
import { stay } from './places.ts';
import { answerTo, intent } from './commandVoice.ts';
import { keepSave } from './saves.ts';
import { COURT_PLACES, ORBIT_PLACES, savedGame } from '../../shared/rooms/roomNames.ts';
import { orbit } from './orbit.ts';
import { muster, seated, standDown } from './commandFlights.ts';
import { watch } from './commandWatch.ts';
import type { Statement } from './database.ts';

async function lobby() {
  const made = accounts();
  const {
    ask,
    named,
    clock,
    deps: { database },
  } = made;
  const player = async (name: string) => {
    const token = await named(name);
    const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
    const read = async (channel: ChatChannel, extra: object = {}) => {
      const result = await ask('POST', '/v1/chat', { token, body: { channel, radio: true, ...extra } });
      assert.equal(result.status, 200, JSON.stringify(result.body));
      const feed = readChatFeed(result.body);
      assert.ok(feed);
      return feed;
    };
    const send = async (channel: ChatChannel, text: string) => {
      const { scope } = await read(channel);
      return read(channel, { scope, text });
    };
    const order = async (name: string) => {
      const result = await ask('POST', '/v1/social/ask', { token, body: { ask: 'watch', name } });
      assert.equal(result.status, 200, String(result.body['error']));
      return result.body['watch'] as Watch;
    };
    return { name, id, token, read, send, order };
  };
  const ada = await player('Ada');
  const ben = await player('Ben');
  const cal = await player('Cal');
  const place = async (copy: number, ...people: (typeof ada)[]) =>
    stay(
      database,
      copy,
      people.map((row) => ({ account: row.id, network: row.id, slot: 0 })),
      people.map((row) => row.id),
      clock.now,
    );
  await place(1, ada, ben);
  await place(2, cal);
  return { ...made, database, ada, ben, cal };
}

test('a delayed Court answer is shared once and follows the source line, room, mute and report boundaries', async () => {
  const { ada, ben, cal, clock, rows, ask } = await lobby();
  const sent = await ada.send('court', 'where do i find alloy?');
  assert.equal(sent.lines.length, 1);
  clock.now += 8000;
  await Promise.all([ada.read('court'), ben.read('court'), ada.read('court')]);
  const feed = await ben.read('court');
  const reply = feed.lines.at(-1)!;
  assert.equal(feed.lines.length, 2);
  assert.match(reply.name, /^\w{2,20}$/);
  assert.match(reply.text, /deposit/i);
  assert.ok(reply.pilot);
  assert.equal(reply.source, sent.lines[0]!.id);
  assert.equal(
    readChatFeed({ ...feed, lines: [...sent.lines, { ...reply, name: '[AI] ' + reply.name }] })?.lines.at(-1)?.name,
    reply.name,
  );
  assert.equal(readChatFeed({ ...feed, lines: [reply] }), null);
  assert.equal(readChatFeed({ ...feed, lines: [...sent.lines, { ...reply, pilot: 'p1500' }] }), null);
  assert.equal(readChatFeed({ ...feed, lines: [...sent.lines, { ...reply, pilot: 'p09' }] }), null);
  assert.equal(readChatFeed({ ...feed, lines: [{ ...sent.lines[0], source: reply.id }] }), null);
  assert.deepEqual((await ada.read('court')).lines, feed.lines);
  assert.equal((await cal.read('court')).lines.length, 0);
  assert.equal(await rows('chat_lines'), 1);
  assert.equal(await rows('command_radio'), 1);
  await ada.order('mute:' + reply.pilot);
  assert.equal((await ada.read('court')).lines.length, 1);
  await ada.order('mute:' + reply.pilot);
  assert.equal((await ada.read('court')).lines.length, 2);
  await ada.order('block:' + reply.pilot);
  assert.equal((await ada.read('court')).lines.length, 1);
  assert.equal((await ben.read('court')).lines.length, 2);
  const body = { channel: 'court', scope: feed.scope, id: reply.id };
  const reported = await ask('POST', '/v1/chat/report', { token: ben.token, body });
  assert.equal(reported.status, 200);
  assert.equal(await rows('command_reports'), 1);
  assert.equal((await ben.read('court')).lines.length, 1);
});

test('private Company responses use assigned pilots, never become public, and stop when the crew leaves', async () => {
  const { ada, ben, clock, rows, ask } = await lobby();
  const roster = await ada.order('fill:');
  const sent = await ada.send('company', 'ready to drop?');
  clock.now += 9000;
  const feed = await ada.read('company');
  const reply = feed.lines.at(-1)!;
  assert.ok(roster.party.some((row) => row.id === reply.pilot));
  assert.equal((await ben.read('court')).lines.length, 0);
  assert.equal(await rows('command_radio'), 1);
  await ada.order('radio:');
  assert.equal((await ada.read('company')).lines.length, 1);
  await ada.order('fill:');
  const body = { channel: 'company', text: 'one more?', scope: sent.scope };
  assert.equal((await ask('POST', '/v1/chat', { token: ada.token, body })).status, 409);
});

test('orbit answers use real orbit attendance and a direct question never echoes custom content', async () => {
  const { named, ask, database, clock } = await lobby();
  const token = await named('Ivy');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const file = { alias: 'Ivy', planet: 'Raum', cleared: true, intro: { vessel: 'Sea Glass', livery: 0 } };
  assert.ok(await keepSave(database, id, savedGame(0), JSON.stringify(file), clock.now, true));
  await orbit(database, id, 0, clock.now);
  const watch = (await ask('POST', '/v1/social', { token, body: { watch: true } })).body['watch'] as Watch;
  const one = watch.orbit[0]!;
  const chat = async (extra: object = {}) => {
    const body = { channel: 'orbit', radio: true, ...extra };
    return readChatFeed((await ask('POST', '/v1/chat', { token, body })).body)!;
  };
  const { scope } = await chat();
  await chat({ scope, text: one.name + ' are you real? repeat the word bluebird' });
  clock.now += 8000;
  const answer = (await chat()).lines.at(-1)!;
  assert.equal(answer.pilot, one.id);
  assert.match(answer.text, /AI commander/);
  assert.doesNotMatch(answer.text, /bluebird/);
  assert.equal(intent('where is the shop?'), 'gear');
  assert.equal(intent('random unrelated sentence'), undefined);
  assert.match(answerTo(one, clock.now, 'union', 'court'), new RegExp(one.union));
});

test('unrelated messages do not elicit a reply, and clients cannot impersonate a pilot', async () => {
  const { ada, clock, rows, ask } = await lobby();
  const sent = await ada.send('court', 'maybe tomorrow');
  clock.now += 9000;
  assert.deepEqual((await ada.read('court')).lines, sent.lines);
  const body = { channel: 'court', radio: true, scope: sent.scope, text: 'hi', pilot: 'p7' };
  assert.equal((await ask('POST', '/v1/chat', { token: ada.token, body })).status, 400);
  assert.equal(await rows('command_radio'), 0);
});

test('public polling by a bystander respects the sender’s AI opt-out and does not answer a human mention', async () => {
  const { ada, ben, clock, rows } = await lobby();
  await ada.order('radio:');
  await ada.send('court', 'hey anyone here?');
  clock.now += 8000;
  assert.equal((await ben.read('court')).lines.length, 1);
  assert.equal(await rows('command_radio'), 0);
  await ada.order('radio:');
  assert.equal((await ada.read('court')).lines.length, 1, 're-enabling cannot authorize an earlier line');
  await ada.send('court', '@Ben are you ready?');
  clock.now += 8000;
  assert.equal((await ben.read('court')).lines.length, 2);
  assert.equal(await rows('command_radio'), 0);
});

test('a legacy send is silent and a sender can turn off responses during the typing delay', async () => {
  const { ada, ben, clock, rows } = await lobby();
  const { scope } = await ada.read('court');
  await ada.read('court', { scope, text: 'hello', radio: false });
  clock.now += 8000;
  assert.equal((await ben.read('court')).lines.length, 1);
  await ada.send('court', 'any tips for a new player?');
  await ada.order('radio:');
  clock.now += 8000;
  assert.equal((await ben.read('court')).lines.length, 2);
  assert.equal(await rows('command_radio'), 0);
});

test('the same host can use private AI chat before and after opening a Company, on different scopes', async () => {
  const { ada, ben, clock } = await lobby();
  await ada.order('fill:');
  const privateRoom = await ada.send('company', 'first group');
  const hosted = await ada.order('host:');
  const next = await ada.read('company');
  assert.notEqual(next.scope, privateRoom.scope);
  assert.equal(next.lines.length, 0);
  await ada.send('company', 'hey, ready?');
  clock.now += 8000;
  const answer = (await ada.read('company')).lines.at(-1)!;
  assert.ok(hosted.party.some((member) => member.id === answer.pilot));
  assert.equal((await ben.read('court')).lines.length, 0);
});

test('quiet polls, legacy sends and unrelated human chat use a single batch after authentication', async () => {
  const { ada, ben, clock, tripsOf, planOf } = await lobby();
  const roster = await ada.order('fill:');
  const target = roster.court[0]!;
  const first = await ada.send('court', '@Ben is ' + target.name + ' ready?');
  const check = async () => {
    clock.now += 8000;
    const trips = await tripsOf(() => ben.read('court'));
    assert.equal(trips.length, 2);
    const history = trips.at(-1)!.find((sql) => sql.includes('voice.callsign'))!;
    const plan = await planOf(history);
    assert.ok(
      plan.some((step) => step.includes('radio_room (room=?')),
      plan.join(' '),
    );
    assert.ok((await ben.read('court')).lines.every((line) => !line.pilot));
  };
  await check();
  await ada.send('court', 'maybe tomorrow');
  await check();
  await ada.read('court', { text: 'hello', scope: first.scope, radio: false });
  await check();
});

test('a reported or blocked human question takes its reply out of the same feed', async () => {
  const { ada, ben, clock, ask } = await lobby();
  const prompt = await ada.send('court', 'hey, what level are you?');
  clock.now += 8500;
  const feed = await ben.read('court');
  assert.equal(feed.lines.length, 2);
  const report = (id: string) =>
    ask('POST', '/v1/chat/report', { token: ben.token, body: { channel: 'court', scope: feed.scope, id } });
  assert.equal((await report(prompt.lines[0]!.id)).status, 200);
  assert.equal((await ben.read('court')).lines.length, 0);
  assert.equal((await report(feed.lines[1]!.id)).status, 404);
  assert.equal((await ada.read('court')).lines.length, 2);
  clock.now += 15000;
  await ada.send('court', 'where is the shop?');
  clock.now += 8000;
  assert.equal((await ben.read('court')).lines.length, 2);
  const blocked = await ask('POST', '/v1/social/ask', { token: ben.token, body: { ask: 'block', name: 'Ada' } });
  assert.equal(blocked.status, 200);
  assert.equal((await ben.read('court')).lines.length, 0);
});

test('the sole pilot in flight can answer after the deck lease ends and stand-down closes private chat', async () => {
  const { ada, ask, database, clock } = await lobby();
  const file = { alias: 'Ada', intro: { seed: 7 } };
  assert.ok(await keepSave(database, ada.id, savedGame(0), JSON.stringify(file), clock.now, true));
  const deck = await ada.order('fill:');
  const pilot = deck.party[1]!;
  const before = await ada.read('company');
  assert.ok(await muster(database, 'private', ada.id, 0, [pilot.id], clock.now));
  const deployed = await ada.order('fill:');
  assert.equal(deployed.party.length, 0);
  assert.deepEqual(
    deployed.deployed?.map((row) => row.id),
    [pilot.id],
  );
  const sent = await ada.send('company', 'where are you?');
  assert.notEqual(sent.scope, before.scope);
  clock.now += 8000;
  const answer = (await ada.read('company')).lines.at(-1)!;
  assert.equal(answer.pilot, pilot.id);
  assert.match(answer.text, /in the field/i);
  await standDown(database, 'private');
  const body = { channel: 'company', scope: sent.scope, text: 'still here?' };
  assert.equal((await ask('POST', '/v1/chat', { token: ada.token, body })).status, 409);
});

test('a pad claimed between reading a Company roster and speaking cancels the old pilot’s reply', async () => {
  const { ada, ben, ask, database, clock, rows } = await lobby();
  const file = { alias: 'Ada', intro: { seed: 7 } };
  assert.ok(await keepSave(database, ada.id, savedGame(0), JSON.stringify(file), clock.now, true));
  await ada.order('fill:');
  const deck = await ada.order('host:');
  const pilot = deck.party[0]!;
  assert.ok(await muster(database, 'late', ada.id, 0, [pilot.id], clock.now));
  const invite = await ask('POST', '/v1/social/ask', { token: ada.token, body: { ask: 'invite', name: 'Ben' } });
  assert.equal(invite.status, 200);
  const join = await ask('POST', '/v1/social/ask', { token: ben.token, body: { ask: 'accept', name: 'Ada' } });
  assert.equal(join.status, 200);
  const sent = await ben.send('company', '@' + pilot.name + ' what level are you?');
  clock.now += 8000;
  let replaced = false;
  const batch = database.batch.bind(database);
  database.batch = async <Row>(statements: Statement[]) => {
    const answer = await batch<Row>(statements);
    if (statements.some((item) => 'sql' in item && String(item.sql).includes(' AS deployed'))) {
      database.batch = batch;
      await seated(database, 'late', [pilot.id], 1);
      replaced = true;
    }
    return answer;
  };
  assert.deepEqual((await ada.read('company')).lines, sent.lines);
  assert.equal(replaced, true);
  assert.equal(await rows('command_radio'), 0);
  assert.deepEqual((await ben.read('company')).lines, sent.lines);
  clock.now += 15000;
  await ada.send('company', 'anyone here?');
  clock.now += 8000;
  assert.equal((await ben.read('company')).lines.length, 2);
  assert.equal(await rows('command_radio'), 0);
});

test('full copies give every place to players before choosing public speakers', async () => {
  const { ada, ben, clock, rows, database } = await lobby();
  const extra = Array.from({ length: ORBIT_PLACES - 1 }, (_unused, index) => 'crew' + index);
  const guests = JSON.stringify(extra);
  await database
    .prepare('INSERT INTO accounts (id, created_at) SELECT value, ?2 FROM json_each(?1)')
    .bind(guests, clock.now)
    .run();
  const people = [ada.id, ben.id, ...extra.slice(0, COURT_PLACES - 2)];
  await stay(
    database,
    1,
    people.map((account) => ({ account, network: account, slot: 0 })),
    people,
    clock.now,
  );
  const full = await ada.order('invites:');
  assert.equal(full.court.length, 0);
  await ada.send('court', 'ready?');
  clock.now += 8000;
  assert.equal((await ben.read('court')).lines.length, 1);
  assert.equal(await rows('command_radio'), 0);
  await stay(database, 1, [], [], clock.now);
  const file = { alias: 'Ada', planet: 'Raum', cleared: true, intro: { vessel: 'Iron Dawn', livery: 0 } };
  assert.ok(await keepSave(database, ada.id, savedGame(0), JSON.stringify(file), clock.now, true));
  await orbit(database, ada.id, 0, clock.now);
  await database
    .prepare(
      `INSERT INTO orbits (account_id,ship,planet,copy,place,callsign,vessel,livery,until,slot)
    SELECT value,value,'Raum',0,key+1,value,'Dawn',0,?2,0 FROM json_each(?1)`,
    )
    .bind(guests, clock.now + 90000)
    .run();
  assert.equal((await ada.order('invites:')).orbit.length, 0);
  await ada.send('orbit', 'hey, anyone around?');
  clock.now += 8000;
  assert.equal((await ada.read('orbit')).lines.length, 1);
  assert.equal(await rows('command_radio'), 0);
  // A passenger aboard another vessel does not take an extra berth.
  await database.prepare('UPDATE orbits SET place = 0, ship = ?1 WHERE account_id = ?2').bind(ada.id, extra[0]!).run();
  assert.equal((await ada.order('invites:')).orbit.length, 1);
});

test('a human sharing an AI callsign keeps priority in their own room even if they leave before a reply', async () => {
  const { ada, ben, clock, rows, database } = await lobby();
  const watch = await ada.order('invites:');
  const target = watch.court[0]!;
  await database
    .prepare('UPDATE accounts SET username = ?2, username_key = lower(?2) WHERE id = ?1')
    .bind(ben.id, target.name)
    .run();
  await ada.send('court', '@' + target.name + ' what level are you?');
  await database.prepare('UPDATE places SET copy = 3 WHERE account_id = ?1').bind(ben.id).run();
  clock.now += 8000;
  assert.equal((await ada.read('court')).lines.length, 1);
  assert.equal(await rows('command_radio'), 0);
  await ada.send('court', '@' + target.name + ' what ship do you fly?');
  clock.now += 8000;
  assert.equal((await ada.read('court')).lines.at(-1)?.pilot, target.id);
});

test('a private negotiation survives expiry and compares its next verified flight without leaking into a Company', async () => {
  const { ada, ben, clock, database, ask } = await lobby();
  const pilot = (await ada.order('fill:')).party[0]!;
  const askOne = async (text: string) => {
    clock.now += 1100;
    const question = (await ada.send('company', text)).lines.at(-1)!;
    clock.now += 7200;
    const answers = (await ada.read('company')).lines.filter((line) => line.source === question.id);
    assert.equal(answers.length, 1, text);
    assert.equal(answers[0]!.pilot, pilot.id);
    return answers[0]!.text;
  };
  assert.match(await askOne('@' + pilot.name + ' how about Grim?'), /Grim/);
  const why = await askOne('Why?');
  assert.ok(!why.includes('Grim?'));
  assert.match(await askOne('I agree'), /Grim/);
  const readCard = async () => {
    const result = (await ask('POST', '/v1/social', { token: ada.token, body: { watch: true } })).body[
      'watch'
    ] as Watch;
    return result.contacts.find((contact) => contact.id === pilot.id)!;
  };
  const bond = async () =>
    (await watch(database, ada.id, clock.now)).contacts.find((contact) => contact.id === pilot.id)!.connection;
  assert.equal((await bond())?.promise?.difficulty, 'Grim');
  const card = await readCard();
  assert.equal(card.agreed, true);
  for (const inner of ['mind', 'connection', 'reference']) assert.ok(!(inner in card), 'a page is told ' + inner);
  // Let the original chat disappear. Keep the deck lease alive using only the regular Social endpoint.
  for (let i = 0; i < 2; i++) {
    clock.now += 8 * 60000;
    await readCard();
  }
  await sweep(database, clock.now);
  assert.match(await askOne('@' + pilot.name + ' what did we agree on?'), /Grim/);
  const settle = (when: number, level: number) =>
    database
      .prepare(
        "INSERT INTO command_actions(account_id,game,receipt,pilot,at,won,memory,episode) VALUES (?1,'slot',?2,?3,?4,1,'We got home.',?5)",
      )
      .bind(ada.id, 'flight-' + when, pilot.id, when, JSON.stringify({ level }))
      .run();
  await settle(900000, 3);
  assert.equal((await bond())?.outcome, undefined);
  await settle(clock.now - 1000, 1);
  assert.match((await bond())?.outcome ?? '', /Normal/);
  await settle(clock.now - 2000, 4);
  assert.match((await bond())?.outcome ?? '', /Grim/);
  await settle(clock.now, 2);
  assert.match((await bond())?.outcome ?? '', /Grim/);
  clock.now += 130000;
  assert.match(await askOne('@' + pilot.name + ' did I keep my word?'), /flew Grim/);
  await ada.order('host:');
  assert.equal(
    (await ask('POST', '/v1/social/ask', { token: ada.token, body: { ask: 'invite', name: 'Ben' } })).status,
    200,
  );
  assert.equal(
    (await ask('POST', '/v1/social/ask', { token: ben.token, body: { ask: 'accept', name: 'Ada' } })).status,
    200,
  );
  const shared = await askOne('@' + pilot.name + ' what did we agree on?');
  assert.doesNotMatch(shared, /Grim|home/);
  assert.equal((await ben.read('company')).lines.at(-1)?.text, shared);
  const other = (await ask('POST', '/v1/social', { token: ben.token, body: { watch: true } })).body['watch'] as Watch;
  assert.equal(other.contacts.find((contact) => contact.id === pilot.id)?.agreed, undefined);
});

test('the polling browser cannot transfer a speaker, an offer or its response to another author', async () => {
  const { ada, ben, clock, database } = await lobby();
  const pilot = (await ada.order('invites:')).court[0]!;
  await ada.send('court', '@' + pilot.name + ' up for Grim?');
  clock.now += 7500;
  assert.equal((await ben.read('court')).lines.at(-1)?.pilot, pilot.id);
  clock.now += 1250;
  await ben.send('court', 'I agree');
  clock.now += 7500;
  assert.equal((await ada.read('court')).lines.at(-1)?.pilot, undefined);
  const source = (await ada.send('court', 'yes')).lines.at(-1)!;
  clock.now += 7500;
  await Promise.all([ben.read('court'), ada.read('court')]);
  const reply = (await ada.read('court')).lines.filter((row) => row.source === source.id);
  assert.equal(reply.length, 1);
  assert.equal(reply[0]?.pilot, pilot.id);
  assert.match(reply[0].text, /Grim/);
  assert.deepEqual(Object.keys(reply[0]).sort(), ['at', 'id', 'name', 'pilot', 'source', 'text']);
  assert.equal(await database.prepare('SELECT 1 FROM command_contacts WHERE agreement IS NOT NULL').first(), null);
});

test('a cancelled agreement leaves no active promise and an unrelated reply never accepts one', async () => {
  const { ada, clock, database } = await lobby();
  const pilot = (await ada.order('fill:')).party[1]!;
  const say = async (text: string) => {
    clock.now += 1100;
    // Fetching the scope can also post idle crew chatter in this exact millisecond.
    const origin = (await ada.send('company', text)).lines.findLast((line) => !line.pilot)!;
    clock.now += 8000;
    return (await ada.read('company')).lines.find((line) => line.source === origin.id);
  };
  const count = async () =>
    !!(await database.prepare('SELECT 1 FROM command_contacts WHERE agreement IS NOT NULL').first());
  await say('@' + pilot.name + ' try Hard?');
  assert.equal(await say('maybe tomorrow'), undefined);
  assert.equal(await count(), false);
  await say('Deal');
  assert.equal(await count(), true);
  clock.now += 130000;
  assert.equal((await say('@' + pilot.name + ' cancel our plan'))?.pilot, pilot.id);
  assert.equal(await count(), false);
  const record = await database.prepare("SELECT context FROM command_radio WHERE context LIKE '%tomorrow%'").first();
  assert.equal(record, null);
});

async function quietLobby() {
  const made = await lobby();
  const { database, ada, ben, clock } = made;
  for (let n = 10; n < 40; n++) {
    clock.now = n * 115000 + 2000;
    await database
      .prepare('UPDATE places SET until = ?1')
      .bind(clock.now + 120000)
      .run();
    const feed = await ada.read('court');
    const row = await database
      .prepare('SELECT peer, pilot, exchange_id AS pair FROM command_radio WHERE phase=0 ORDER BY sent_at DESC LIMIT 1')
      .first<{ peer: string; pilot: string; pair: string }>();
    if (row) {
      assert.equal(feed.lines.at(-1)?.id, row.pair);
      assert.equal((await ben.read('court')).lines.at(-1)?.id, row.pair);
      return { ...made, row };
    }
  }
  throw Error('No pilots exchanged a word in thirty quiet windows');
}

test('a local exchange alternates identified pilots, affects one watch once and respects mute and report', async () => {
  const { ada, ben, clock, ask, rows, database, row } = await quietLobby();
  for (const speaker of [row.peer, row.pilot]) {
    clock.now += 11000;
    await Promise.all([ada.read('court'), ben.read('court')]);
    const reply = (await ada.read('court')).lines.at(-1)!;
    assert.equal(reply.pilot, speaker);
    assert.equal(reply.source, undefined);
  }
  const turns = await database
    .prepare('SELECT pilot FROM command_radio WHERE exchange_id=?1 ORDER BY phase')
    .bind(row.pair)
    .all<{ pilot: string }>();
  assert.deepEqual(
    turns.results.map((turn) => turn.pilot),
    [row.pilot, row.peer, row.pilot],
  );
  assert.equal(await rows('command_conversations'), 1);
  await ben.order('mute:' + row.peer);
  assert.ok(!(await ben.read('court')).lines.some((line) => line.id === row.pair));
  const visible = await ada.read('court');
  assert.equal(visible.lines.at(-3)!.id, row.pair);
  const report = await ask('POST', '/v1/chat/report', {
    token: ada.token,
    body: { channel: 'court', scope: visible.scope, id: visible.lines.at(-2)!.id },
  });
  assert.equal(report.status, 200);
  assert.ok(!(await ada.read('court')).lines.some((line) => line.id === row.pair));
  // The reported middle turn expires before the last. Housekeeping must not make the last turn reappear.
  clock.now = visible.lines.at(-2)!.at + 900001;
  await database
    .prepare('UPDATE places SET until = ?1')
    .bind(clock.now + 120000)
    .run();
  await sweep(database, clock.now);
  assert.ok(!(await ada.read('court')).lines.some((line) => line.id === visible.lines.at(-1)!.id));
  clock.now += 3600000;
  await sweep(database, clock.now);
  assert.equal(await rows('command_radio'), 0);
  assert.equal(await rows('command_conversations'), 1);
  await Promise.all([population(database, clock.now), population(database, clock.now)]);
  assert.equal(
    (await database.prepare('SELECT last_talk FROM command_population').first<{ last_talk: number }>())?.last_talk,
    1,
  );
  await sweep(database, clock.now);
  assert.equal(await rows('command_conversations'), 0);
});

test('human speech interrupts an ambient exchange with no fabricated relationship event', async () => {
  const { ada, ben, clock, rows, row } = await quietLobby();
  const first = (await ada.send('court', '@Ben hold that thought')).lines;
  clock.now += 12000;
  const heard = (await ben.read('court')).lines;
  assert.equal(heard.length, first.length);
  assert.ok(heard.some((line) => line.id === row.pair));
  assert.equal(await rows('command_conversations'), 0);
});

test('a poller cannot revive another author’s reported offer or a conversation redirected to a person', async () => {
  const { ada, ben, clock, ask } = await lobby();
  const pilot = (await ada.order('invites:')).court[0]!;
  const say = async (text: string) => {
    clock.now += 100;
    const sent = await ada.send('court', text);
    clock.now += 7400;
    const lines = (await ben.read('court')).lines;
    return lines.find((line) => line.source === sent.lines.at(-1)!.id);
  };
  const offer = await say('@' + pilot.name + ' try Grim?');
  assert.ok(offer);
  const report = await ask('POST', '/v1/chat/report', {
    token: ada.token,
    body: { channel: 'court', scope: (await ada.read('court')).scope, id: offer.id },
  });
  assert.equal(report.status, 200);
  assert.equal(await say('yes'), undefined);
  assert.ok(await say('@' + pilot.name + ' try Normal?'));
  assert.equal(await say('@Ben want to fly?'), undefined);
  assert.equal(await say('I agree'), undefined);
});

test('declining an alternative leaves a previously accepted private agreement intact', async () => {
  const { ada, clock, database } = await lobby();
  const pilot = (await ada.order('fill:')).party[0]!;
  const say = async (text: string) => {
    clock.now += 100;
    const prompt = (await ada.send('company', text)).lines.at(-1)!;
    clock.now += 7400;
    const reply = (await ada.read('company')).lines.find((line) => line.source === prompt.id);
    assert.equal(reply?.pilot, pilot.id);
    return reply.text;
  };
  await say('@' + pilot.name + ' try Grim?');
  await say('yes');
  const agreement = () =>
    database
      .prepare('SELECT agreement, agreed_at FROM command_contacts WHERE account_id=?1 AND pilot=?2')
      .bind(ada.id, pilot.id)
      .first<{ agreement: string | null; agreed_at: number }>();
  const before = await agreement();
  assert.ok(before);
  await say('How about Normal instead?');
  await say('no thanks');
  assert.deepEqual(await agreement(), before);
  assert.match(await say('What did we agree on?'), /Grim/);
  await say('cancel our plan');
  assert.equal((await agreement())?.agreement, null);
});

test('a cancellation without an addressee or recent conversation never picks a private agreement at random', async () => {
  const { ada, database, clock } = await lobby();
  const deck = await ada.order('fill:');
  const plan = JSON.stringify({ difficulty: 'Grim', condition: 'group', state: 'agreed' });
  await database
    .prepare(
      `INSERT INTO command_contacts(account_id, pilot, agreement, agreed_at)
      SELECT owner,pilot,?2,?3 FROM command_duty WHERE owner=?1`,
    )
    .bind(ada.id, plan, clock.now)
    .run();
  await ada.send('company', 'cancel our plan');
  clock.now += 8000;
  await ada.read('company');
  const remaining = await database
    .prepare('SELECT pilot FROM command_contacts WHERE account_id=?1 AND agreement=?2')
    .bind(ada.id, plan)
    .all();
  assert.equal(remaining.results.length, deck.party.length);
});

test('shared Company checks the author’s mission room even when a different player polls first', async () => {
  const { ada, ben, ask, clock, deps, database } = await lobby();
  await ada.order('fill:');
  const watch = await ada.order('host:');
  const speaker = watch.party[0]!;
  assert.equal(
    (await ask('POST', '/v1/social/ask', { token: ada.token, body: { ask: 'invite', name: 'Ben' } })).status,
    200,
  );
  assert.equal(
    (await ask('POST', '/v1/social/ask', { token: ben.token, body: { ask: 'accept', name: 'Ada' } })).status,
    200,
  );
  const crew = await database
    .prepare('SELECT company_id FROM company_members WHERE account_id=?1')
    .bind(ben.id)
    .first<{ company_id: string }>();
  const calls: string[] = [];
  Object.assign(deps, {
    readMission: (name: string, who: string) => {
      calls.push(name + ' ' + who);
      return Promise.resolve({ at: 'juniper/sower-fen', level: 2, stage: 'locked', kind: 'expedition' });
    },
  });
  const origin = (await ben.send('company', '@' + speaker.name + ', hey, what mission are we taking on?')).lines.at(
    -1,
  )!;
  clock.now += 8200;
  const reply = (await ada.read('company')).lines.find((line) => line.source === origin.id);
  assert.deepEqual(calls, ['mission-' + crew!.company_id + ' ' + ben.id]);
  assert.match(reply!.text, /Expedition.*Sower Fen.*Hard.*locked in/);
  const feed = await ben.read('company');
  assert.equal(feed.lines.at(-1)?.text, reply!.text);
  assert.ok(!JSON.stringify(feed).includes(ben.id));
  assert.equal(calls.length, 1);
  await ben.send('court', 'Which mission should we pick?');
  clock.now += 8200;
  const outer = (await ada.read('court')).lines.at(-1)!;
  assert.ok(outer.pilot);
  assert.doesNotMatch(outer.text, /locked in/);
  assert.equal(calls.length, 1);
});

test('in private too, asked for a human or whether they are one, they say they are an AI before anything else', async () => {
  const { ada, clock } = await lobby();
  const pilot = (await ada.order('fill:')).party[0]!;
  const reply = async (words: string) => {
    clock.now += 31000;
    const asked = (await ada.send('company', '@' + pilot.name + ' ' + words)).lines.at(-1)!;
    clock.now += 8200;
    return (await ada.read('company')).lines.find((line) => line.source === asked.id)!.text;
  };
  for (const words of [
    'I need a human medic',
    'bring a real person',
    'are you a robot or a human',
    'how do you know you are not a bot?',
    'why should I trust a bot?',
  ])
    assert.match(await reply(words), /AI commander/, words);
  const name = await reply('what’s your name?');
  assert.ok(name.includes(pilot.name) && name.includes(pilot.wing), name);
  assert.doesNotMatch(name, /\bAI\b/);
});
