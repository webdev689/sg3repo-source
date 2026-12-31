import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type ChatChannel, readChatFeed } from '../../shared/chat.ts';
import type { Watch } from '../../shared/commanders.ts';
import { accounts } from './accountsForTests.ts';
import { stay } from './places.ts';
import { answerTo, intent } from './commandVoice.ts';
import { keepSave } from './saves.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { orbit } from './orbit.ts';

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
  assert.match(reply.name, /^\[AI\] /);
  assert.match(reply.text, /deposit/i);
  assert.ok(reply.pilot);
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
