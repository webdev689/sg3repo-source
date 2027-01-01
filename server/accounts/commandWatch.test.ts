import { companyOf } from './companies.ts';
import { muster, seated, standDown } from './commandFlights.ts';
import { keepSave } from './saves.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PASSWORD } from './accountsForTests.ts';
import { COMPANY_MOST } from './companies.ts';
import { introduce, startWatch } from './commandPopulation.ts';
import { answerTo } from './commandVoice.ts';
import { watch, watchAction } from './commandWatch.ts';
import { HOUR, MINUTE } from './limits.ts';
import { stay } from './places.ts';
import { accepted, contact, ids, snapshot, world } from './watchForTests.ts';

test('the AI roster is explicitly requested, public to guests and read-only until named', async () => {
  const { guest, ask, rows } = world();
  const token = await guest();
  assert.deepEqual(accepted(await ask('POST', '/v1/social', { token })), { username: null });
  const watch = snapshot(await ask('POST', '/v1/social', { token, body: { watch: true } }));
  assert.ok(watch.court.length > 0);
  const name = 'friend:' + watch.court[0]!.id;
  const body = { ask: 'watch', name };
  assert.equal((await ask('POST', '/v1/social/ask', { token, body })).status, 409);
  assert.equal((await ask('POST', '/v1/social/ask', { body })).status, 401);
  assert.equal(await rows('accounts'), 1);
  assert.equal(await rows('friends'), 0);
});

test('a human friendship and a commander bond can coexist and be blocked independently', async () => {
  const { player, rows } = world();
  const ada = await player('Ada');
  const ben = await player('Ben');
  accepted(await ada.social('request', ben.username));
  accepted(await ben.social('request', ada.username));
  const id = (await ada.read()).court[0]!.id;
  assert.equal(contact(await ada.order('friend', id), id).bond, 'friend');
  assert.equal(contact(await ada.read(), id).bond, 'friend');
  assert.equal(await rows('friends'), 1);
  assert.equal(await rows('accounts'), 2);
  assert.equal(contact(await ada.order('mute', id), id).muted, true);
  assert.equal(contact(await ada.order('mute', id), id).muted, false);
  const blocked = contact(await ada.order('block', id), id);
  assert.equal(blocked.bond, 'blocked');
  assert.equal(blocked.assigned, false);
  assert.equal(blocked.invited, false);
  assert.equal(await rows('blocks'), 0);
  assert.equal(await rows('friends'), 1);
  assert.equal((await ada.tryOrder('invite', id)).status, 409);
  await ada.order('unblock', id);
  await ada.order('friend', id);
  accepted(await ada.social('block', ben.username));
  assert.equal(await rows('friends'), 0);
  assert.equal(await rows('blocks'), 1);
  assert.equal(contact(await ada.read(), id).bond, 'friend');
  await ada.order('remove', id);
  assert.notEqual(contact(await ada.read(), id).bond, 'friend');
});

test('malformed orders cannot commandeer a human, alter preferences or release a hand-picked pilot', async () => {
  const { player } = world();
  const ada = await player('Ada');
  const id = (await ada.read()).court[0]!.id;
  await ada.order('invite', id);
  const before = await ada.read();
  const malformed = [
    'lead:' + id,
    'friend:Ada',
    'block:p500',
    'invite:p01',
    'radio:' + id,
    'fill:' + id,
    'mute:' + id + ':p1',
  ];
  for (const bad of malformed) {
    const reply = await ada.social('watch', bad);
    assert.equal(reply.status, 409, bad);
  }
  const after = await ada.read();
  assert.equal(after.radio, before.radio);
  assert.equal(after.fill, before.fill);
  assert.deepEqual(ids(await ada.seats()), [id]);
});

test('one pilot cannot be reserved by competing players, and dismissing them frees them immediately', async () => {
  const { player, rows, clock } = world();
  const ada = await player('Ada');
  const ben = await player('Ben');
  const id = (await ada.read()).court[0]!.id;
  assert.ok((await ben.read()).court.some((row) => row.id === id));
  const results = await Promise.all([ada.tryOrder('invite', id), ben.tryOrder('invite', id)]);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
  const winner = results[0].status === 200 ? ada : ben;
  const other = winner === ada ? ben : ada;
  assert.deepEqual(ids(await winner.seats()), [id]);
  assert.deepEqual(await other.seats(), []);
  assert.ok(!(await other.read()).contacts.some((row) => row.id === id && row.line));
  assert.equal(await rows('command_duty'), 1);
  assert.equal(await rows('company_members'), 0);
  assert.equal(await rows('company_invites'), 0);
  assert.deepEqual((await winner.order('dismiss', id)).party, []);
  assert.deepEqual(ids((await other.order('invite', id)).party), [id]);
  clock.now += 16 * MINUTE;
  assert.deepEqual(await other.seats(), []);
  assert.deepEqual(ids((await winner.order('invite', id)).party), [id]);
  assert.deepEqual((await other.read()).party, []);
});

test('concurrent invitations stop at three and auto-fill gives way to explicit choices', async () => {
  const { player } = world();
  const ada = await player('Ada');
  const chosen = (await ada.fill(false)).court.slice(0, COMPANY_MOST + 1);
  assert.equal(chosen.length, COMPANY_MOST + 1);
  const answers = await Promise.all(chosen.map((pilot) => ada.tryOrder('invite', pilot.id)));
  assert.equal(answers.filter((answer) => answer.status === 200).length, COMPANY_MOST - 1);
  assert.equal(answers.filter((answer) => answer.status === 409).length, 2);
  const assigned = ids(await ada.seats());
  assert.equal(new Set(assigned).size, COMPANY_MOST - 1);
  for (const id of assigned) await ada.order('dismiss', id);
  const staffed = await ada.fill(true);
  assert.equal(staffed.party.length, COMPANY_MOST - 1);
  assert.ok(!staffed.party.some((row) => assigned.includes(row.id)));
  const id = staffed.court[0]!.id;
  const manual = await ada.order('invite', id);
  assert.equal(manual.party.length, COMPANY_MOST - 1);
  assert.equal(contact(manual, id).assigned, true);
  assert.deepEqual(ids((await ada.fill(false)).party), [id]);
  assert.deepEqual(ids(await ada.seats()), [id]);
});

test('human Companies retain their seats while relief respects blocks and leadership changes', async () => {
  const { player, database, clock, rows } = world();
  const ada = await player('Ada');
  const ben = await player('Ben');
  const cal = await player('Cal');
  const dee = await player('Dee');
  const group = [ada, ben, cal, dee];
  const people = group.map(({ username, account }) => ({ account, network: username, slot: 0 }));
  const landed = group.map((member) => member.account);
  await stay(database, 1, people, landed, clock.now);
  const ready = await ada.fill(true);
  const excluded = ready.party[0]!.id;
  await ben.order('block', excluded);
  accepted(await ada.social('post', '0/1'));
  const board = accepted(await ben.roster(true))['board'] as { notices: { seats: number }[] };
  assert.equal(board.notices[0]!.seats, 3);
  assert.equal(await rows('company_members'), 0);
  for (const [index, member] of [ben, cal, dee].entries()) {
    accepted(await ada.social('invite', member.username));
    const joined = snapshot(await member.social('accept', ada.username));
    assert.equal(joined.leader, false);
    const watch = await ada.read();
    assert.equal(watch.party.length, 2 - index);
    assert.ok(!ids(watch.party).includes(excluded));
    assert.deepEqual(ids(await member.seats()), ids(await ada.seats()));
    assert.equal(await rows('company_members'), index + 2);
    assert.equal((await member.tryOrder('fill')).status, 409);
    assert.equal((await member.tryOrder('invite', watch.court[0]!.id)).status, 409);
  }
  assert.deepEqual(await ada.seats(), []);
  assert.equal(await rows('command_duty'), 0);
  accepted(await ada.social('remove', 'Dee'));
  assert.equal((await ada.read()).party.length, 1);
  accepted(await ada.social('lead', 'Ben'));
  assert.equal((await ada.read()).leader, false);
  assert.equal((await ben.read()).leader, true);
  assert.equal((await ada.tryOrder('fill')).status, 409);
  assert.deepEqual(await ada.seats(), []);
  assert.equal(await rows('command_duty'), 0);
});

test('before the register opens, the old auxiliary roster is private and has no Company authority', async () => {
  const { player, rows, database } = world();
  await database.prepare('UPDATE union_clock SET enabled=0').run();
  const ada = await player('Ada');
  const ben = await player('Ben');
  const host = (await ada.read()).court[0]!;
  const id = host.id;
  const friend = await ada.order('friend', id);
  assert.equal(friend.union, '');
  assert.equal((await ada.tryOrder('auxiliary', id)).status, 409);
  const member = await ada.order('enlist', id);
  assert.equal(member.union, host.union);
  assert.ok(member.contacts.some((row) => row.union === host.union && row.id !== id));
  assert.equal(contact(await ada.order('auxiliary', id), id).auxiliary, true);
  assert.equal(contact(await ada.read(), id).auxiliary, true);
  const visitor = await ben.read();
  assert.equal(visitor.union, '');
  assert.equal(contact(visitor, id).auxiliary, false);
  assert.equal(await rows('companies'), 0);
  assert.equal(await rows('company_members'), 0);
  const left = await ada.order('leave');
  assert.equal(left.union, '');
  assert.equal(contact(left, id).auxiliary, false);
  assert.equal(contact(left, id).bond, 'friend');
});

test('the host controls on Social keep named players in charge of opening the room', async () => {
  const { player, rows } = world();
  const ada = await player('Ada');
  assert.equal((await ada.tryOrder('host')).status, 409);
  await ada.fill(true);
  assert.equal((await ada.order('host')).hosted, true);
  assert.equal(await rows('command_hosts'), 1);
  assert.equal((await ada.order('standdown')).hosted, false);
  assert.equal(await rows('companies'), 0);
});

test('a shared sortie unlocks a personal request, dialogue and memory without sending human chat', async () => {
  const { player, rows } = world();
  const ada = await player('Ada');
  const ben = await player('Ben');
  const first = await ada.read();
  assert.ok(first.contacts.every((row) => row.bond === 'none' && !row.invited));
  const id = first.court[0]!.id;
  assert.equal((await ada.order('invites')).invites, false);
  assert.equal((await ada.order('radio')).radio, false);
  await ada.served(id);
  const quiet = await ada.read();
  assert.equal(contact(quiet, id).bond, 'none');
  assert.equal(quiet.radio, false);
  const ask = contact(await ada.order('invites'), id);
  assert.equal(ask.bond, 'request');
  assert.equal(ask.shared, 2);
  assert.match(ask.line, /Raum/);
  assert.equal(contact(await ben.read(), id).shared, 0);
  assert.equal(contact(await ada.order('friend', id), id).bond, 'friend');
  const hail = contact(await ada.order('hail', id), id);
  const plan = contact(await ada.order('plan', id), id);
  assert.ok(hail.line && plan.line && hail.line !== plan.line);
  assert.equal(contact(await ada.order('recall', id), id).line, 'We made it off Raum.');
  assert.equal(contact(await ada.order('mute', id), id).line, '');
  assert.equal((await ada.tryOrder('hail', id)).status, 409);
  assert.equal(await rows('chat_lines'), 0);
  assert.equal(await rows('friends'), 0);
});

test('declines persist across reads and opting out clears pending requests', async () => {
  const { player } = world();
  const ada = await player('Ada');
  const ben = await player('Ben');
  const cal = await player('Cal');
  const id = (await ada.read()).court[0]!.id;
  await ada.served(id);
  assert.equal(contact(await ada.read(), id).bond, 'request');
  await ada.order('decline', id);
  assert.equal(contact(await ada.read(), id).bond, 'none');
  await ben.order('friend', id);
  await ben.served(id);
  assert.equal(contact(await ben.read(), id).invited, true);
  await ben.order('pass', id);
  assert.equal(contact(await ben.read(), id).invited, false);
  assert.equal(contact(await ben.read(), id).line, '');
  assert.equal(contact(await ben.read(), id).bond, 'friend');
  await cal.served(id);
  assert.equal(contact(await cal.read(), id).bond, 'request');
  await cal.order('invites');
  assert.equal(contact(await cal.read(), id).bond, 'none');
  assert.equal(contact(await cal.read(), id).line, '');
});

test('Social follows the current private plan, including settlement, cancellation and invitation expiry', async () => {
  const { player, database, clock } = world();
  const ada = await player('Ada');
  const id = (await ada.read()).court[0]!.id;
  await ada.order('friend', id);
  await ada.served(id);
  assert.ok(contact(await ada.read(), id).invited);
  clock.now += 11 * MINUTE;
  assert.equal(contact(await ada.read(), id).line, '');
  const write = (change: string) =>
    database
      .prepare('UPDATE command_contacts SET ' + change + ' WHERE account_id=?1 AND pilot=?2')
      .bind(ada.account, id)
      .run();
  await database
    .prepare('UPDATE command_contacts SET agreement=?3, agreed_at=?4 WHERE account_id=?1 AND pilot=?2')
    .bind(ada.account, id, JSON.stringify({ difficulty: 'Grim', condition: 'cover', state: 'agreed' }), clock.now)
    .run();
  await ada.order('invite', id);
  assert.match(contact(await ada.order('plan', id), id).line, /Grim.*Still up/);
  await write('flown_at=agreed_at+1000, flown_level=4');
  assert.match(contact(await ada.read(), id).line, /flew Grim together/);
  await write('agreement=NULL, flown_at=NULL, flown_level=NULL');
  assert.equal(contact(await ada.read(), id).line, '');
});

test('account deletion releases the crew and private relationships while keeping the population', async () => {
  const { player, ask, rows } = world();
  const ada = await player('Ada');
  const id = (await ada.read()).court[0]!.id;
  await ada.order('friend', id);
  await ada.order('invite', id);
  assert.equal(await rows('command_duty'), 1);
  accepted(await ask('POST', '/v1/account/delete', { token: ada.token, body: { password: PASSWORD } }));
  for (const table of ['command_contacts', 'command_duty', 'command_preferences']) assert.equal(await rows(table), 0);
  assert.equal(await rows('command_population'), 1);
});

test('competing replacement requests preserve the losing leader’s existing auto-filled pilots', async () => {
  const { player } = world();
  const ada = await player('Ada');
  const ben = await player('Ben');
  await ada.fill(true);
  await ben.fill(true);
  const first = await ada.read();
  const second = await ben.read();
  const id = first.court[0]!.id;
  const claims = await Promise.all([ada.tryOrder('invite', id), ben.tryOrder('invite', id)]);
  assert.deepEqual(claims.map((answer) => answer.status).sort(), [200, 409]);
  const won = claims[0].status === 200;
  const winner = won ? ada : ben;
  const other = won ? ben : ada;
  const assigned = ids(await winner.seats());
  const retained = ids(await other.seats());
  assert.equal(assigned.length, 3);
  assert.ok(assigned.includes(id));
  assert.deepEqual(retained, ids(won ? second.party : first.party));
  assert.equal(new Set([...assigned, ...retained]).size, 6);
});

test('joining another Company releases the former solo assignment for other players', async () => {
  const { player, rows } = world();
  const ada = await player('Ada');
  const ben = await player('Ben');
  const cal = await player('Cal');
  const id = (await ben.read()).court[0]!.id;
  await ben.order('invite', id);
  accepted(await ada.social('invite', 'Ben'));
  accepted(await ben.social('accept', 'Ada'));
  assert.equal(await rows('command_duty'), 0);
  assert.deepEqual(ids((await cal.order('invite', id)).party), [id]);
  assert.deepEqual(await ben.seats(), []);
});

test('the current file guides auto-fill and flight membership overrides deck leases and stale seat updates', async () => {
  const { player, database, clock } = world();
  const ada = await player('Ada');
  const ben = await player('Ben');
  const file = { alias: 'Ada', pledge: 'Jovian', intro: { seed: 91 } };
  assert.ok(await keepSave(database, ada.account, savedGame(1), JSON.stringify(file), clock.now, true));
  await stay(database, 1, [{ account: ada.account, network: 'Ada', slot: 1 }], [ada.account], clock.now);
  const before = await ada.fill(true);
  assert.equal(before.party.length, 3);
  assert.ok(before.party.every((pilot) => pilot.pledge === file.pledge));
  await ada.order('host');
  const team = await companyOf(database, ada.account);
  assert.ok(team);
  const group = ids(before.party);
  const reserve = (receipt: string, pilots: string[], company: string | null) =>
    muster(database, receipt, ada.account, 1, pilots, clock.now, company);
  assert.equal(await reserve('wrong', group, null), false);
  assert.equal(await reserve('launch', group.slice(0, 2), team.id), true);
  assert.equal(await reserve('other', group.slice(2), team.id), false);
  accepted(await ada.social('invite', ben.username));
  const arrived = snapshot(await ben.social('accept', ada.username));
  assert.deepEqual(ids(arrived.deployed!), group.slice(0, 2));
  await seated(database, 'launch', [group[0]!], 2);
  await seated(database, 'launch', [], 1);
  await seated(database, 'launch', [group[2]!], 3);
  await ada.fill(false);
  const sent = await ada.read();
  assert.deepEqual(sent.party, []);
  assert.deepEqual(ids(sent.deployed!), [group[1]]);
  assert.equal((await ada.tryOrder('invite', sent.court[0]!.id)).status, 409);
  await ben.order('block', group[1]);
  assert.deepEqual((await ada.read()).deployed, []);
  await seated(database, 'launch', [], 4);
  assert.deepEqual(ids((await ben.read()).deployed!), [group[0]]);
  accepted(await ben.social('leave', ''));
  assert.equal((await ben.read()).deployed, undefined);
  await standDown(database, 'launch');
  assert.equal((await ada.read()).deployed, undefined);
});

test('before the register opens, concurrent automatic crews use distinct pilots and enforce one affiliation', async () => {
  const { player, database } = world();
  await database.prepare('UPDATE union_clock SET enabled=0').run();
  const leaders = await Promise.all(['Ada', 'Ben', 'Cal', 'Dee'].map(player));
  const filled = await Promise.all(leaders.map((leader) => leader.fill(true)));
  assert.equal(new Set(filled.flatMap((view) => ids(view.party))).size, 12);
  const [ada] = leaders;
  const first = filled[0]!.court[0]!;
  await ada!.order('enlist', first.id);
  assert.equal((await ada!.tryOrder('enlist', first.id)).status, 409);
  assert.equal((await ada!.read()).union, first.union);
});

test('a broken watch cannot hide human friends or report an accepted invitation as failed', async (context) => {
  const { player, database } = world();
  const ada = await player('Ada');
  const ben = await player('Ben');
  const log = context.mock.method(console, 'error', () => undefined);
  await database.prepare('DROP TABLE command_population').run();
  const sent = accepted(await ada.social('request', ben.username));
  assert.equal(sent['watch'], undefined);
  assert.deepEqual(sent['asked'], ['Ben']);
  assert.deepEqual(accepted(await ben.roster())['asking'], ['Ada']);
  assert.equal(log.mock.callCount(), 2);
});

test('on a migrated account Social cannot bypass the Unionmaster to create or leave a Union', async () => {
  const { player, rows } = world();
  const ada = await player('Ada');
  const first = await ada.read();
  assert.equal(first.registered, true);
  assert.equal((await ada.tryOrder('enlist', first.court[0]!.id)).status, 409);
  assert.equal((await ada.tryOrder('leave')).status, 409);
  assert.equal((await ada.read()).union, '');
  assert.equal(await rows('union_handles'), 0);
});

test('breaks, stale assignments and retirements cannot take calls or honour old invites', async () => {
  const { player, database, clock, rows } = world();
  const ada = await player('Ada');
  const h = Math.floor(clock.now / HOUR);
  const fleet = startWatch();
  for (const record of fleet) record.order = 'Off duty';
  fleet[0]!.order = 'Taking a break';
  fleet[1]!.order = 'Standing by';
  fleet[2]!.order = 'On attachment';
  fleet[3]!.retired = h;
  fleet[3]!.order = 'Retired';
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES (1,?1,?2)')
    .bind(h, JSON.stringify(fleet))
    .run();
  for (const id of ['p0', 'p1', 'p2', 'p3', 'p4', 'p500', 'p01']) await ada.served(id);
  await database
    .prepare("UPDATE command_contacts SET bond='friend', line='Room for one?', invited=?1")
    .bind(clock.now + MINUTE)
    .run();
  const duty = (id: string) =>
    database
      .prepare('INSERT INTO command_duty(pilot,owner,automatic,since,until) VALUES (?1,?2,0,?3,?4)')
      .bind(id, ada.account, clock.now, clock.now + HOUR)
      .run();
  await duty('p500');
  const view = await ada.fill(true);
  assert.deepEqual(view.party, []);
  assert.ok(ids(view.orbit).includes('p0'));
  assert.deepEqual(view.court, []);
  assert.equal(await rows('command_duty'), 0);
  for (const id of ['p500', 'p01']) {
    assert.ok(!ids(view.contacts).includes(id));
    assert.equal((await ada.tryOrder('invite', id)).status, 409);
  }
  for (const id of ['p0', 'p1', 'p2', 'p3', 'p4']) {
    const person = contact(view, id);
    assert.equal(person.online, id === 'p0' || id === 'p1');
    assert.equal(person.available, false);
    assert.equal(person.invited, false);
    assert.equal(person.line, '');
    assert.equal(answerTo(person, clock.now, 'union', 'court'), '');
    for (const verb of ['invite', 'answer', 'hail', 'recall', 'plan']) {
      assert.ok(await watchAction(database, ada.account, verb + ':' + id, clock.now));
    }
  }
  assert.equal(contact(view, 'p2').task, 'Off duty');
  assert.ok(answerTo(contact(view, 'p1'), clock.now, 'hail', 'company'));
  await duty('p2');
  const attached = await ada.read();
  assert.deepEqual(ids(attached.party), ['p2']);
  assert.equal(contact(attached, 'p2').online, true);
  await ada.order('hail', 'p2');
  const free = await ada.order('dismiss', 'p2');
  assert.equal(contact(free, 'p2').online, false);
  await database
    .prepare("INSERT INTO command_flights(receipt,owner,pilots,until) VALUES ('sortie',?1,?2,?3)")
    .bind(ada.account, JSON.stringify(['p2', 'p500', 'p01']), clock.now + HOUR)
    .run();
  const field = await ada.read();
  assert.deepEqual(ids(field.deployed!), ['p2']);
  assert.equal(contact(field, 'p2').task, 'In the field');
  assert.equal(contact(field, 'p2').online, true);
  await ada.order('hail', 'p2');
});

test('the last enlisted pilot can be hired and same-minute views keep separate minds', async () => {
  const { player, database, clock } = world();
  const ada = await player('Ada');
  const ben = await player('Ben');
  const h = Math.floor(clock.now / HOUR);
  const fleet = startWatch();
  introduce(fleet, h - 50 * 24, h);
  for (const record of fleet) record.order = 'Off duty';
  fleet[1499]!.order = 'Refitting';
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES (1,?1,?2)')
    .bind(h, JSON.stringify(fleet))
    .run();
  await ada.served('p1499');
  await ben.served('p1499');
  const first = contact(await watch(database, ada.account, clock.now, false), 'p1499');
  assert.ok(first.mind);
  const goal = first.mind.goal;
  first.mind.goal = 'Only Ada saw this.';
  const other = contact(await watch(database, ben.account, clock.now, false), 'p1499');
  assert.equal(other.mind?.goal, goal);
  const joined = await ada.order('invite', 'p1499');
  assert.deepEqual(ids(joined.party), ['p1499']);
  assert.equal(joined.party[0]!.mind, undefined);
  assert.equal(contact(await ben.read(), 'p1499').available, false);
  assert.equal((await ben.tryOrder('friend', 'p1500')).status, 409);
});
