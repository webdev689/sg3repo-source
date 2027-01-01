import { references } from './commandReferences.ts';
import { converse } from './commandDialogue.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Connection } from '../../shared/commanders.ts';
import { readChatFeed } from '../../shared/chat.ts';
import { accounts } from './accountsForTests.ts';
import { startWatch, pilot, roll } from './commandPopulation.ts';
import { affinity, orders } from './commandOrders.ts';
import { respectSilence } from './commandTrust.ts';
import { HOUR } from './limits.ts';

test('every pilot weighs the same two histories differently and only prepares for outstanding promises', () => {
  const reactions = new Set<string>();
  const records = startWatch();
  const saved: Connection = { trust: 82, respect: 62, resentment: 0, episodes: [] };
  const left: Connection = { trust: 32, respect: 49, resentment: 32, episodes: [] };
  for (const [index, row] of records.entries()) {
    const person = pilot(index, row, 0);
    const cover = orders(person, saved)!;
    const guard = orders(person, left)!;
    assert.ok(cover.rescue > guard.rescue && cover.caution < guard.caution && cover.resolve > guard.resolve);
    reactions.add(guard.style);
    const promise = { ...left, promise: { condition: 'cover', difficulty: 'Grim', state: 'agreed' } as const };
    assert.equal(orders(person, promise)?.style, 'Support');
    assert.deepEqual(orders(person, { ...promise, outcome: 'We flew together.' }), guard);
    assert.deepEqual(orders(person, saved), cover);
  }
  assert.ok(reactions.size >= 3);
});

test('a falling out changes invitations and a silenced pilot vanishes from every visible wing history', () => {
  const records = startWatch();
  const people = records.map((row, index) => pilot(index, row, 0));
  const [speaker, other] = [people[0]!, people[1]!];
  const name = other.name;
  speaker.mind!.friend = name;
  const trusted = affinity(speaker, [other]);
  delete speaker.mind!.friend;
  speaker.mind!.rival = name;
  assert.ok(trusted > affinity(speaker, [other]));
  const group = {
    mentor: name,
    circle: name,
    protege: name,
    history: ['I trained ' + name + '.', 'Back at base.'],
    neighbors: [name],
  };
  speaker.mind!.campaign = group;
  respectSilence(people, [{ pilot: other.id, bond: 'none', muted: 1 }]);
  assert.equal(speaker.mind!.rival, undefined);
  assert.deepEqual(speaker.mind!.campaign, { history: ['Back at base.'], neighbors: [] });
  assert.equal(group.mentor, name);
});

test('a private reunion survives concurrent reads, allows a follow-up and does not repeat after a roster change', async () => {
  const {
    clock,
    ask,
    named,
    deps: { database },
  } = accounts();
  clock.now = 100 * HOUR;
  const token = await named('Ada');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const seen = clock.now - 73 * HOUR;
  await database
    .prepare(
      "INSERT INTO command_contacts(account_id,pilot,history,memory,seen) VALUES(?1,'p5',1,'We flew at Raum.',?2)",
    )
    .bind(id, seen)
    .run();
  const read = async (extra: object = {}) => {
    const result = await ask('POST', '/v1/chat', { token, body: { channel: 'company', radio: true, ...extra } });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const feed = readChatFeed(result.body);
    assert.ok(feed);
    return feed;
  };
  const board = async () => {
    const since = clock.now;
    const room = JSON.stringify(['attachment', id, [['p5', since]]]);
    let window = Math.ceil(clock.now / 115000);
    while (roll(window + room.length) % 3 !== 0) window++;
    clock.now = window * 115000 + 1000;
    await database
      .prepare("INSERT OR REPLACE INTO command_duty(pilot,owner,automatic,since,until) VALUES('p5',?1,0,?2,?3)")
      .bind(id, since, clock.now + HOUR)
      .run();
  };
  await board();
  await Promise.all([read(), read()]);
  const feed = await read();
  assert.equal(feed.lines.length, 1);
  assert.match(feed.lines[0]!.text, /days since we flew/i);
  clock.now += 7000;
  await read({ scope: feed.scope, text: 'yes' });
  clock.now += 8000;
  assert.match((await read()).lines.at(-1)!.text, /Raum/);
  clock.now += 25 * HOUR;
  await board();
  assert.doesNotMatch((await read()).lines.map((line) => line.text).join(' '), /days since we flew/i);
  const count = await database
    .prepare("SELECT count(*) AS total FROM command_radio WHERE json_extract(context,'$.reunion')=1")
    .first<{ total: number }>();
  assert.equal(count!.total, 1);
});

test('only the account that earned a recommendation hears it, once removed and until a first shared flight', () => {
  const people = startWatch().map((row, index) => pilot(index, row, 0));
  const [first, second, third] = [people[0]!, people[1]!, people[2]!];
  second.mind!.friend = first.name;
  third.mind!.friend = second.name;
  const feeling = { trust: 82, respect: 74, resentment: 0, episodes: ['Private mission'] };
  const witness = { muted: 0, bond: 'friend', seen: 100, history: 2, feeling };
  const contacts = new Map([[first.id, witness]]);
  assert.ok(references(people, contacts, 100).get(second.id)! > 0);
  assert.equal(references(people, contacts, 100).get(third.id), undefined);
  assert.equal(references(people, new Map(), 100).size, 0);
  assert.equal(references(people, contacts, 100 + 30 * 24 * HOUR).size, 0);
  witness.muted = 1;
  assert.equal(references(people, contacts, 100).size, 0);
  witness.muted = 0;
  witness.feeling = { ...feeling, trust: 32, resentment: 40 };
  assert.ok(references(people, contacts, 100).get(second.id)! < 0);
  contacts.set(second.id, witness);
  assert.equal(references(people, contacts, 100).get(second.id), undefined);
  const words = 'what have you heard about me?';
  const answer = converse(second, 100, words, 'company', undefined, {
    ...feeling,
    episodes: [],
    reference: 'endorsed',
  });
  assert.match(answer!.text, /vouched/);
  assert.doesNotMatch(converse(second, 100, words, 'court')!.text, /vouched|doubts|Private mission/);
});
