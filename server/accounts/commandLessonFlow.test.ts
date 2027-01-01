import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readChatFeed } from '../../shared/chat.ts';
import { type Drill } from '../../shared/commanders.ts';
import { accounts } from './accountsForTests.ts';
import { nameOf, population, startWatch } from './commandPopulation.ts';
import { debrief } from './commandPeers.ts';
import { decide, students } from './commandLearning.ts';
import { relief } from './commandWatch.ts';
import { HOUR } from './limits.ts';

const rescue: Drill = { when: 'down', act: 'rescue', by: 'nearest', then: 'cover' };
const lesson = "When someone goes down, don't both rush over. One of you needs to provide cover.";

async function crew() {
  const {
    ask,
    named,
    clock,
    rows,
    deps: { database },
  } = accounts();
  const hour = 504000;
  clock.now = hour * HOUR + 2000;
  const token = await named('Ada');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const fleet = startWatch();
  const voss = fleet.findIndex((_unused, i) => nameOf(i) === 'Voss');
  const wren = fleet.findIndex((_unused, i) => nameOf(i) === 'Wren');
  assert.ok(voss >= 0 && wren >= 0);
  debrief(fleet, voss, wren, hour);
  debrief(fleet, wren, voss, hour);
  const pilot = 'p' + voss;
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES (1,?1,?2)')
    .bind(hour, JSON.stringify(fleet))
    .run();
  await database
    .prepare('INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES(?1,?2,0,?3,?4)')
    .bind(pilot, id, clock.now - 1, clock.now + 10 * HOUR)
    .run();
  const read = async (extra: object = {}) => {
    const result = await ask('POST', '/v1/chat', { token, body: { channel: 'company', radio: true, ...extra } });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    const feed = readChatFeed(result.body);
    assert.ok(feed);
    return feed;
  };
  const send = async (text: string) => {
    const { scope } = await read();
    const line = (await read({ scope, text })).lines.at(-1)!;
    assert.equal(line.text, text);
    return line;
  };
  const speak = async (text: string, race = false) => {
    const input = await send(text);
    clock.now += 8200;
    if (race) await Promise.all([read(), read()]);
    const replies = (await read()).lines.filter((line) => line.source === input.id);
    assert.equal(replies.length, 1, text);
    assert.equal(replies[0]!.pilot, pilot, text);
    clock.now += 100;
    return replies[0]!.text;
  };
  const pending = async () => (await relief(database, id, clock.now))[0]?.tactics?.drill;
  return { speak, send, clock, hour, rows, database, id, voss, wren, pilot, pending };
}

test('private chat → readback → contested consent → immediate launch → checkpoint → another pilot learns', async () => {
  const { speak, clock, hour, rows, database, id, voss, wren, pilot, pending } = await crew();
  assert.match(await speak('@Voss What have you learned from me?'), /shared drop/i);
  assert.match(await speak('@Voss ' + lesson), /who|medic|closest|nearest/i);
  assert.match(await speak("Whoever's closest."), /pinned/i);
  assert.match(await speak('Suppress first. Then move.'), /nearest/i);
  assert.equal(await pending(), undefined);
  assert.equal(await rows('command_conversations'), 0);
  assert.match(await speak('Yes', true), /remember|try/i);
  assert.equal(await rows('command_conversations'), 1);
  assert.deepEqual(await pending(), rescue);
  assert.equal((await population(database, clock.now))[voss]!.school, undefined);
  const entry = await database
    .prepare('SELECT pilot,peer,topic FROM command_conversations')
    .first<{ pilot: string; peer: string; topic: string }>();
  assert.deepEqual({ ...entry }, { pilot, peer: pilot, topic: JSON.stringify(rescue) });
  assert.match(await speak('What have you learned?'), /nearest/i);
  assert.match(await speak('Why?'), /try|holds up|private/i);
  assert.match(await speak('What could go wrong?'), /cover|time/i);
  assert.match(await speak('What if the medic goes instead?'), /medic/i);
  assert.match(await speak('What if we are pinned?'), /under fire/i);
  assert.deepEqual(await pending(), rescue);
  assert.equal(await rows('command_conversations'), 1);
  assert.match(await speak('Who taught you?'), /private/i);
  assert.match(await speak('Who did you teach?'), /nobody|haven’t|no one/i);
  const fresh = () => ({ prepare: database.prepare.bind(database), batch: database.batch.bind(database) });
  await database.prepare('DELETE FROM command_radio').run();
  assert.deepEqual((await relief(fresh(), id, clock.now))[0]?.tactics?.drill, rescue);
  await database
    .prepare('INSERT INTO command_conversations(pilot,peer,topic,at) VALUES(?1,?2,?3,?4)')
    .bind(pilot, 'p' + wren, 'drill/' + JSON.stringify(rescue), clock.now)
    .run();
  clock.now += HOUR;
  const next = await population(fresh(), clock.now);
  for (const index of [voss, wren]) {
    const plan = decide(index, next[index]!, hour + 1);
    assert.deepEqual(plan?.drill, rescue);
    assert.equal(plan?.origin, voss);
    assert.equal(plan?.depth, Number(index === wren));
    assert.equal(plan?.wins, 0);
    const raw = JSON.stringify(next[index]!.school);
    assert.ok(!raw.includes(id) && !raw.includes(lesson));
  }
  assert.equal(students(voss, next[voss]!, hour + 1)[0]!.student, wren);
  assert.match(await speak('@Voss Who did you teach?'), /Wren/);
  assert.deepEqual((await population(fresh(), clock.now))[wren]!.school, next[wren]!.school);
});

test('a cancelled, interrupted or expired proposal cannot spend a later yes', async () => {
  const { speak, send, clock, rows, pending } = await crew();
  await speak('@Voss When pinned, flank.');
  await speak('Never mind.');
  await send('Yes');
  clock.now += 32000;
  assert.equal(await pending(), undefined);
  await speak('@Voss When pinned, flank.');
  await send('Hold that thought.');
  clock.now += 1000;
  await send('Yes');
  clock.now += 8200;
  await send('Hello');
  clock.now += 32000;
  await speak('@Voss When pinned, flank.');
  clock.now += HOUR;
  await send('Yes');
  clock.now += 8200;
  await send('Hello');
  assert.equal(await rows('command_conversations'), 0);
  assert.equal(await pending(), undefined);
});

test('a confused report about a place never masquerades as a personal victory', async () => {
  const { speak, database, voss, wren, hour, clock } = await crew();
  const fleet = startWatch();
  const person = fleet[voss]!.temper!;
  person.stories = [{ kind: 'lost', at: hour - 1, id: wren, site: 'tern/cold-harbor' }];
  person.heard = { source: wren, story: { kind: 'won', at: hour - 2, id: wren, site: 'tern/cold-harbor' } };
  await database.prepare('UPDATE command_population SET body=?1 WHERE id=1').bind(JSON.stringify(fleet)).run();
  assert.match(await speak('@Voss What do you know about Tern?'), /conflicting/i);
  assert.match(await speak('How do you know?'), /won 0 of.*Wren got through/i);
  assert.match(await speak('Is Atlantis dangerous?'), /which planet/i);
  assert.match(await speak('Tern'), /conflicting/i);
  clock.now += HOUR;
  assert.match(await speak('@Voss Where did you learn that drill?'), /no drills/i);
});

test('a pilot distinguishes a rescue by the player’s crew from an instruction and explains the change', async () => {
  const { speak, database, id, pilot, clock, pending } = await crew();
  await database
    .prepare(
      "INSERT INTO command_actions(account_id,game,receipt,pilot,at,won,memory,episode) VALUES (?1,'slot','rescue',?2,?3,1,'Your crew helped my soldier at Cold Harbor.',?4)",
    )
    .bind(
      id,
      pilot,
      clock.now - 1,
      JSON.stringify({
        level: 2,
        trust: 16,
        respect: 9,
        resentment: -18,
        text: 'Your crew helped my soldier at Cold Harbor.',
        at: clock.now - 1,
        weight: 95,
      }),
    )
    .run();
  const opinion = await speak('@Voss What have you learned from me?');
  assert.match(opinion, /Your crew helped my soldier/);
  assert.match(opinion, /quicker to go back|willing to risk|push with your crew/i);
  assert.match(await speak('Why?'), /count on your crew/);
  assert.match(await speak('What if we split up instead?'), /use /);
  assert.equal(await pending(), undefined);
});
