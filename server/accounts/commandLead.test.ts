import assert from 'node:assert/strict';
import { test } from 'node:test';
import { challenges, type Lead, type Watch } from '../../shared/commanders.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import type { RadioMission } from '../../shared/rooms/radioMission.ts';
import { siteAt } from '../../shared/rooms/rally.ts';
import { causeOf, frontAt, kindsOf } from '../../shared/war/cause.ts';
import type { War } from '../../shared/war/war.ts';
import { MINUTE } from './limits.ts';
import { stay } from './places.ts';
import { keepSave } from './saves.ts';
import { theWar } from './war.ts';
import { contact, world } from './watchForTests.ts';

/** A Jovian commander aboard, who has been paid `credits` in all. */
async function commander(credits = 0) {
  const { player, ask, database, clock, deps } = world();
  const ada = await player('Ada');
  const file = { alias: 'Ada', pledge: 'Jovian', intro: { seed: 91 }, haul: { bank: { credits } } };
  assert.ok(await keepSave(database, ada.account, savedGame(1), JSON.stringify(file), clock.now, true));
  await stay(database, 1, [{ account: ada.account, network: 'Ada', slot: 1 }], [ada.account], clock.now);
  const change = async (edit: (war: War) => War) => {
    const war = edit(await theWar(database, clock.now));
    await database.prepare('UPDATE war SET version = version + 1, body = ?1').bind(JSON.stringify(war)).run();
  };
  return { ada, ask, player, database, clock, deps, change, war: () => theWar(database, clock.now) };
}

const posts = (watch: Watch) => watch.contacts.filter((row) => row.listing && !row.assigned);

/** The mission is one the two of them may fly now, and no harder than the player's own level opens. */
function flies(lead: Lead | undefined, war: War, hardest: number): asserts lead is Lead {
  assert.ok(lead, 'nobody plans a mission');
  const front = frontAt(war, lead.at);
  assert.ok(front, lead.at + ' has no front');
  assert.ok(kindsOf(front).includes(lead.kind));
  assert.notEqual(typeof causeOf(war, lead.at, lead.kind, ['Jovian']), 'string');
  assert.ok(lead.level >= 0 && lead.level <= hardest, String(lead.level));
}

test('a commander whose listing is answered plans the mission, and holds to it from one hour to the next', async () => {
  const { ada, clock, war } = await commander();
  const before = await ada.read();
  assert.equal(before.lead, undefined);
  const post = posts(before)[0]!;
  const joined = await ada.order('answer', post.id);
  flies(joined.lead, await war(), 1);
  assert.equal(joined.lead.by, post.id);
  assert.equal(joined.lead.ready, false, 'they look at the chart first');
  assert.equal(contact(joined, post.id).task, 'At the chart');
  const { line } = contact(joined, post.id),
    { site, world: planet } = siteAt(joined.lead.at);
  assert.match(line, new RegExp(`${site}, ${planet}.*${challenges[joined.lead.level]}`));
  clock.now += MINUTE / 2;
  const next = await ada.read();
  assert.deepEqual(next.lead, { ...joined.lead, ready: true });
  assert.equal(contact(next, post.id).task, 'At the pads');
  assert.equal(contact(await ada.order('plan', post.id), post.id).line, line, 'asked, they say the same');
  for (let minutes = 0; minutes < 70; minutes += 10) {
    clock.now += 10 * MINUTE;
    const later = (await ada.read()).lead;
    if (frontAt(await war(), joined.lead.at)) assert.deepEqual(later, next.lead);
  }
});

test('one only invited follows, the last whose listing was answered leads, and one dismissed plans no more', async () => {
  const { ada } = await commander();
  const first = await ada.read(),
    guest = first.contacts.find((row) => row.available && !row.listing && !row.invited)!,
    [one, two] = posts(first);
  assert.equal((await ada.order('invite', guest.id)).lead, undefined);
  assert.equal((await ada.order('answer', one!.id)).lead?.by, one!.id);
  const both = await ada.order('answer', two!.id);
  assert.equal(both.lead?.by, two!.id);
  assert.notEqual(contact(both, one!.id).line, contact(both, two!.id).line);
  assert.equal((await ada.order('dismiss', two!.id)).lead?.by, one!.id);
  assert.equal((await ada.order('dismiss', one!.id)).lead, undefined);
});

test('a commander who asks to fly again leads once the player accepts', async () => {
  const { ada, database, clock } = await commander();
  const { id } = (await ada.read()).contacts.find((row) => row.available && !row.listing)!;
  await ada.served(id);
  await database
    .prepare("UPDATE command_contacts SET bond = 'friend', invited = ?2 WHERE pilot = ?1")
    .bind(id, clock.now + 5 * MINUTE)
    .run();
  assert.equal(contact(await ada.read(), id).invited, true);
  assert.equal((await ada.order('invite', id)).lead?.by, id);
});

test('once the mission is flown, or its front is over, they plan another somewhere else', async () => {
  const { ada, database, change, clock, war } = await commander(60_000);
  const post = posts(await ada.read())[0]!;
  const first = (await ada.order('answer', post.id)).lead;
  flies(first, await war(), 4);
  await database.prepare('UPDATE command_contacts SET history = history + 1 WHERE pilot = ?1').bind(post.id).run();
  clock.now += MINUTE;
  const second = (await ada.read()).lead;
  flies(second, await war(), 4);
  assert.ok(second.at !== first.at && second.made === clock.now && !second.ready);
  await change((now) => ({ ...now, fronts: now.fronts.filter(({ region }) => region !== second.at) }));
  const third = (await ada.read()).lead;
  flies(third, await war(), 4);
  assert.notEqual(third.at, second.at);
  const { fronts } = await war();
  await change((now) => ({ ...now, fronts: [] }));
  assert.equal((await ada.read()).lead, undefined, 'with nowhere to fly there is no plan');
  await change((now) => ({ ...now, fronts }));
  flies((await ada.read()).lead, await war(), 4);
});

test('asked in the squad’s own chat where they are going, whoever plans it says so', async () => {
  const { ada, clock, ask } = await commander();
  const before = await ada.read();
  const [post] = posts(before);
  await ada.order('invite', before.contacts.find((row) => row.available && !row.listing && !row.invited)!.id);
  const { lead } = await ada.order('answer', post!.id);
  const chat = async (extra: object = {}) =>
    (await ask('POST', '/v1/chat', { token: ada.token, body: { channel: 'company', radio: true, ...extra } })).body;
  const { scope } = await chat();
  await chat({ scope, text: 'where are we headed?' });
  clock.now += 9000;
  await chat();
  const lines = (await chat())['lines'] as { pilot?: string; text: string }[];
  assert.equal(lines.at(-1)!.pilot, post!.id);
  assert.match(lines.at(-1)!.text, new RegExp(siteAt(lead!.at).site));
});

/** The squad of a player whose mission a commander plans, with another who only follows, and what their room says. */
async function squad() {
  const made = await commander();
  const { ada, clock, ask, deps } = made;
  const before = await ada.read();
  const guest = before.contacts.find((row) => row.available && !row.listing && !row.invited)!,
    post = posts(before)[0]!;
  await ada.order('invite', guest.id);
  const lead = (await ada.order('answer', post.id)).lead!;
  const room: { says: () => Promise<RadioMission | null> } = { says: () => Promise.resolve(null) };
  Object.assign(deps, { readMission: () => room.says() });
  const chat = async (token: string, extra: object = {}) =>
    (await ask('POST', '/v1/chat', { token, body: { channel: 'company', radio: true, ...extra } })).body;
  /** What is answered to `text`, read first by `reader`. */
  const say = async (text: string, asker = ada, reader = asker) => {
    clock.now += 5000;
    const { scope } = await chat(asker.token);
    assert.ok((await chat(asker.token, { scope, text }))['lines'], text);
    clock.now += 9000;
    await chat(reader.token);
    const lines = (await chat(asker.token))['lines'] as { pilot?: string; text: string; source?: string; id: string }[];
    const reply = lines.at(-1)!;
    assert.ok(reply.pilot, text + ' has no answer');
    return reply as { pilot: string; text: string };
  };
  return { ...made, guest, post, lead, room, say, site: siteAt(lead.at).site };
}
/** A mission that is not the one `lead` planned. */
const other = (lead: Lead): RadioMission => ({
  stage: 'locked',
  at: lead.at === 'juniper/sower-fen' ? 'parch/well-seven' : 'juniper/sower-fen',
  kind: lead.kind === 'hold' ? 'open' : 'hold',
  level: lead.level,
});

test('until the room has orders, everyone in the squad goes by the plan of whoever leads', async () => {
  const { say, guest, post, lead, site } = await squad();
  for (const text of ['what mission are we running?', 'where to next?', 'what’s the plan?', 'where are we meeting?']) {
    const reply = await say(text);
    assert.equal(reply.pilot, post.id, text);
    assert.match(reply.text, new RegExp(site), text);
  }
  const told = await say('@' + guest.name + ' what mission are we running?');
  assert.equal(told.pilot, guest.id);
  assert.match(told.text, new RegExp(site));
  assert.match(told.text, new RegExp(challenges[lead.level]!));
  assert.match((await say('which site?')).text, new RegExp(site));
});

test('the orders in the room come before the plan, whoever is asked and however', async () => {
  const { say, guest, lead, room, site } = await squad();
  const order = other(lead);
  room.says = () => Promise.resolve(order);
  for (const text of ['where are we headed?', 'where to next?', '@' + guest.name + ' what’s our next mission?']) {
    const reply = await say(text);
    assert.match(reply.text, new RegExp(siteAt(order.at).site), text);
    assert.doesNotMatch(reply.text, new RegExp(site), text);
  }
  room.says = () => Promise.reject(new Error('no such method'));
  const reply = await say('so where now?');
  assert.match(reply.text, /can’t confirm/, 'the player may have locked in another');
  assert.doesNotMatch(reply.text, new RegExp(site));
});

test('a question of their own past never gets the squad’s orders for an answer', async () => {
  const { say, site } = await squad();
  for (const text of ['where did you learn that?', 'what planet do you like?'])
    assert.doesNotMatch((await say(text)).text, new RegExp(site), text);
});

test('a member of the Company who reads first hears the same plan as its leader', async () => {
  const { say, ada, player, database, clock, ask, lead, site } = await squad();
  const ben = await player('Ben');
  await ask('POST', '/v1/social/ask', { token: ada.token, body: { ask: 'invite', name: 'Ben' } });
  await ask('POST', '/v1/social/ask', { token: ben.token, body: { ask: 'accept', name: 'Ada' } });
  await stay(database, 1, [{ account: ben.account, network: 'Ben', slot: 1 }], [ben.account], clock.now);
  for (const [text, asker, reader] of [
    ['what mission are we running?', ada, ben],
    ['what’s our next mission?', ben, ben],
    ['where are we headed?', ben, ada],
  ] as const) {
    const reply = await say(text, asker, reader);
    assert.match(reply.text, new RegExp(site));
    assert.equal(reply.pilot, lead.by);
  }
});
