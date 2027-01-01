// Use normal account sessions, attendance, chat polling, service cards and the launch barrier.
// Only the clock advances here. No proposal, reply, candidate or seat is planted in the database.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type ChatChannel, readChatFeed } from '../../shared/chat.ts';
import type { Watch } from '../../shared/commanders.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import type { Statement } from './database.ts';
import { stay } from './places.ts';
import { muster } from './commandFlights.ts';
import { keepSave } from './saves.ts';

async function attachment() {
  const world = accounts();
  const {
    clock,
    ask,
    named,
    deps: { database },
  } = world;
  const token = await named('Ada');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  await stay(database, 1, [{ account: id, network: id, slot: 0 }], [id], clock.now);
  const order = async (name?: string, user = token) => {
    const reply = name
      ? await ask('POST', '/v1/social/ask', { token: user, body: { ask: 'watch', name } })
      : await ask('POST', '/v1/social', { token: user, body: { watch: true } });
    assert.equal(reply.status, 200, JSON.stringify(reply.body));
    return reply.body['watch'] as Watch;
  };
  const before = await order();
  assert.equal(before.fill, false);
  const pilot = before.court.find((person) => person.role === 'Medic') ?? before.court[0]!;
  const roster = await order('invite:' + pilot.id);
  assert.equal(roster.party.length, 1);
  assert.equal(roster.party[0]!.id, pilot.id);
  const read = async (channel: ChatChannel = 'company', extras: object = {}) => {
    const result = await ask('POST', '/v1/chat', { token, body: { channel, radio: true, ...extras } });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const feed = readChatFeed(result.body);
    assert.ok(feed);
    return feed;
  };
  const send = async (text: string, channel: ChatChannel = 'company') => {
    const { scope } = await read(channel);
    const sent = await read(channel, { scope, text });
    const question = sent.lines.findLast((row) => !row.pilot)!;
    assert.equal(question.text, text);
    return { scope, source: question.id };
  };
  const say = async (words: string, channel: ChatChannel = 'company') => {
    const { source } = await send(words, channel);
    clock.now += 8100;
    return (await read(channel)).lines.find((reply) => reply.source === source);
  };
  const propose = async () => {
    const response = await say('@' + pilot.name + ' bring a medic');
    assert.ok(response);
    assert.equal(response.pilot, pilot.id);
    assert.match(response.text, /\(Medic\).*invite/i);
    assert.equal((await order()).party.length, 1);
    const name = response.text.split(' ')[0]!;
    assert.notEqual(name, pilot.name);
    return { response, name };
  };
  // Inspect the server cursor only to locate the same candidate for concurrent withdrawal checks.
  const proposedPilot = async (line: string) => {
    const offer = await database
      .prepare("SELECT json_extract(context,'$.invite') AS pilot FROM command_radio WHERE id=?1")
      .bind(line)
      .first<{ pilot: string }>();
    assert.ok(offer?.pilot);
    return offer.pilot;
  };
  return { ...world, database, token, id, pilot, order, read, send, say, propose, proposedPilot };
}

test('a private recommendation adds exactly the named medic once across concurrent polls and rotates the scope', async () => {
  const { pilot, say, propose, order, send, clock, read, rows, ask, token } = await attachment();
  const crew = await say('who’s coming?');
  assert.ok(crew?.text.includes(pilot.name));
  const { name } = await propose();
  const before = await send('yes');
  clock.now += 8000;
  await Promise.all([read(), read(), read(), read()]);
  const roster = await order();
  assert.equal(roster.party.length, 2);
  assert.ok(roster.party.some((person) => person.name === name && person.role === 'Medic'));
  assert.equal(await rows('command_duty'), 2);
  assert.notEqual((await read()).scope, before.scope);
  const stale = await ask('POST', '/v1/chat', {
    token,
    body: { channel: 'company', scope: before.scope, radio: true, text: 'invite them' },
  });
  assert.equal(stale.status, 409);
  await say('invite them');
  assert.equal((await order()).party.length, 2);
  assert.equal(await rows('command_duty'), 2);
});

test('choosing just us, declining, or changing the subject closes the offer without reserving a seat', async () => {
  const { propose, pilot, say, order } = await attachment();
  await propose();
  assert.match((await say('just us'))?.text ?? '', /alone/);
  await say('yes');
  assert.equal((await order()).party.length, 1);
  assert.match((await say('bring a scout'))?.text ?? '', /Scout/);
  assert.match((await say('no thanks'))?.text ?? '', /alone/);
  await say('invite them');
  assert.equal((await order()).party.length, 1);
  await say('bring a gunner');
  assert.equal((await say('what level are you?'))?.pilot, pilot.id);
  await say('sure');
  assert.equal((await order()).party.length, 1);
});

test('a public request, a long pause and crossing into a hosted Company cannot accept a private offer', async () => {
  const { order, propose, say, clock, read } = await attachment();
  const publicReply = await say('bring a medic', 'court');
  assert.ok(publicReply?.pilot);
  assert.doesNotMatch(publicReply.text, /Send the invite/);
  await say('yes', 'court');
  assert.equal((await order()).party.length, 1);
  await propose();
  clock.now += 125000;
  await say('yes');
  assert.equal((await order()).party.length, 1);
  assert.match((await say('bring an engineer'))?.text ?? '', /Engineer/);
  const previous = await read();
  await order('host:');
  assert.notEqual((await read()).scope, previous.scope);
  await say('invite them');
  assert.equal((await order()).party.length, 1);
});

test('reporting the suggestion or muting its speaker removes consent context', async () => {
  const { propose, say, pilot, order, ask, token, read } = await attachment();
  const { response } = await propose();
  const { scope } = await read();
  const result = await ask('POST', '/v1/chat/report', { token, body: { channel: 'company', scope, id: response.id } });
  assert.equal(result.status, 200);
  assert.ok(!(await read()).lines.some((row) => row.id === response.id));
  await say('yes');
  assert.equal((await order()).party.length, 1);
  assert.match((await say('bring an engineer'))?.text ?? '', /Engineer/);
  await order('mute:' + pilot.id);
  await say('invite them');
  assert.equal((await order()).party.length, 1);
});

test('a muted or newly busy candidate cannot be replaced silently after approval', async () => {
  const { propose, say, order, named, proposedPilot } = await attachment();
  const { response } = await propose();
  const muted = await proposedPilot(response.id);
  await order('mute:' + muted);
  await say('invite them');
  assert.equal((await order()).party.length, 1);
  const other = await say('bring a scout');
  assert.ok(other);
  const scout = await proposedPilot(other.id);
  const ben = await named('Ben');
  await order('invite:' + scout, ben);
  assert.match((await say('yes'))?.text ?? '', /can’t reach/);
  assert.equal((await order()).party.length, 1);
  assert.equal((await order(undefined, ben)).party[0]!.id, scout);
});

test('an active deployment or four occupied pads takes precedence over the invitation', async () => {
  const { propose, say, order, clock, database, id, pilot } = await attachment();
  const others = (await order()).court.slice(0, 2);
  assert.equal(others.length, 2);
  for (const other of others) await order('invite:' + other.id);
  assert.match((await say('bring a scout'))?.text ?? '', /four pads/);
  assert.equal((await order()).party.length, 3);
  for (const other of others) await order('dismiss:' + other.id);
  await propose();
  assert.ok(
    await keepSave(database, id, savedGame(0), JSON.stringify({ alias: 'Ada', intro: { seed: 7 } }), clock.now, true),
  );
  assert.ok(await muster(database, 'live', id, 0, [pilot.id], clock.now));
  await say('yes');
  assert.match((await say('bring a gunner'))?.text ?? '', /back at the pads/);
  assert.deepEqual(
    (await order()).deployed?.map((person) => person.id),
    [pilot.id],
  );
});

test('a competing crew taking the pilot at commit time changes both the immediate and saved reply', async () => {
  const { database, propose, say, order, named, proposedPilot, read } = await attachment();
  const ben = await named('Ben');
  const { response } = await propose();
  const medic = await proposedPilot(response.id);
  const batch = database.batch.bind(database);
  let raced = false;
  database.batch = async <Row>(statements: Statement[]) => {
    if (statements.some((entry) => 'sql' in entry && String(entry.sql).includes('INSERT INTO command_duty'))) {
      database.batch = batch;
      await order('invite:' + medic, ben);
      raced = true;
    }
    return batch<Row>(statements);
  };
  const reply = await say('yes');
  assert.ok(raced);
  assert.ok(reply);
  assert.match(reply.text, /already committed/);
  const saved = (await read()).lines.find((line) => line.id === reply.id);
  assert.equal(saved?.text, reply.text);
  assert.equal((await order()).party.length, 1);
  assert.equal((await order(undefined, ben)).party[0]!.id, medic);
});
