// A player who is to be forgotten is in no mind any more, whoever's it is and wherever that one was when they left.

import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { savedGame } from '../../../shared/rooms/roomNames.ts';
import { ACTS, CUES } from '../../../shared/minds/cues.ts';
import { useMinds } from '../../../shared/minds/door.ts';
import { about, lying, missing, playerNumber } from '../../../shared/minds/people.ts';
import { accounts, PASSWORD } from '../accountsForTests.ts';
import { clears, forgetsMe } from '../commandForget.ts';
import { sweep } from '../housekeeping.ts';
import { HOUR } from '../limits.ts';
import { keepSave } from '../saves.ts';
import { SESSION_IDLE_MS } from '../sessions.ts';
import { DAWN, fleet, inside, after as lived } from './mindsForTests.ts';
import { mindsTurn } from './turn.ts';
import { wake } from './wake.ts';

after(() => useMinds(undefined));

/** A mind that knows somebody in every way there is: deeds, lying there, gone, ideas, a hunch and moments. */
const knowing = (person: number) =>
  lived('born', (mind) => {
    for (let hour = 0; hour < 60; hour++) {
      const both = [[about(person)], [CUES.HURT], [about(person), CUES.HURT], []][hour % 4]!;
      mind.learn(hour, ACTS.PRESS, [0, both.length === 2 ? 3 : 0, 0], both);
      mind.learn(hour, ACTS.COMES, [0, 1, 0], [about(person), CUES.MINE]);
      mind.learn(hour, ACTS.HELP, [1, 0, 0], [lying(person), CUES.DOWN]);
      mind.learn(hour, ACTS.COMES, [0, 1, 0], [about(9)]);
    }
  });
/** Whether anything of somebody is anywhere in a mind's text, where every number stands between two dots. */
const holds = (text: string, person: number) =>
  text.split('.').some((word) => [about, missing, lying].some((cue) => word === cue(person).toString(36)));

for (const [way, leave] of Object.entries({
  'who deletes their account': async ({ ask }: ReturnType<typeof accounts>, token: string) => {
    const answer = await ask('POST', '/v1/account/delete', { token, body: { password: PASSWORD } });
    assert.deepEqual(answer.body, { deleted: true });
  },
  'who is a guest nobody has seen for 30 days': async ({ deps, clock, rows }: ReturnType<typeof accounts>) => {
    await sweep(deps.database, clock.now);
    assert.equal(await rows('accounts'), 1, 'who led the mission');
  },
}))
  test(`of a player ${way} no mind holds anything, and none comes home with it`, async () => {
    const api = accounts();
    const { database } = api.deps;
    const { clock } = api;
    const { watch, keep, cameHome, rows, forgotten, met } = fleet(database as Parameters<typeof fleet>[0]);
    const guest = way.includes('guest');
    clock.now = DAWN * HOUR - (guest ? SESSION_IDLE_MS + HOUR : 0);
    const token = guest ? await api.guest() : await api.named('Ada');
    const ids = async () => (await database.prepare('SELECT id FROM accounts').all<{ id: string }>()).results;
    const [{ id }] = (await ids()) as [{ id: string }];
    await api.named('Ben');
    const ben = (await ids()).find((one) => one.id !== id)!.id;
    clock.now = DAWN * HOUR;
    await keepSave(database, id, savedGame(0), '{}', clock.now, true);
    const ada = playerNumber(id);

    const text = knowing(ada);
    assert.ok(holds(text, ada) && inside(text, (mind) => mind.ideas()).some(({ pair }) => pair.includes(about(ada))));
    // One at home, one in the field with them and with Ben who leads it, one whose report waits, and one who is there
    // with a mind that never knew them: the only one who has not been paid for a flight with them yet.
    for (const who of ['p1', 'p2', 'p3']) await keep(who, text, DAWN - 1);
    await keep('p4', 'born', DAWN - 1);
    await keep('war', 'born', DAWN - 1);
    const until = (DAWN + 2) * HOUR;
    await database
      .prepare('INSERT INTO command_flights(receipt,owner,pilots,until) VALUES (\'field\',?2,\'["p2","p4"]\',?1)')
      .bind(until, ben)
      .run();
    await met(id, ['p1', 'p2', 'p3']);
    // Somebody else who stays goes by the same number: whoever never met the one who leaves goes on knowing them.
    await keep('p5', text, DAWN - 1);
    const party = { seats: [ada, null, 9, null], gone: [null, null] };
    const back = (mind: string) => {
      const sent = inside(mind, (one) => one.sent(party));
      const mission = lived(sent, (one) => {
        for (let time = 0; time < 9; time++) one.learn(time, ACTS.COMES, [0, 1, 0], [CUES.WHO, CUES.MINE]);
        one.learn(9, ACTS.HELP, [1, 0, 0], [CUES.LIES, CUES.DOWN]);
      });
      return { mind: mission, party, hour: DAWN };
    };
    await cameHome('p3', 'waits', DAWN * HOUR, back(text));
    await watch(DAWN);
    const stored = async () =>
      JSON.stringify((await database.prepare('SELECT result FROM command_sorties').all()).results);
    assert.ok((await stored()).includes('seats'));

    await leave(api, token);
    const everybody = async () => (await rows()).filter(({ body }) => holds(body, ada)).map(({ who }) => who);
    assert.deepEqual(await everybody(), ['p1', 'p2', 'p3', 'p5'], 'only the turn writes a mind');
    for (const { text } of (await wake(database, ['p1', 'p2', 'p3', 'p4'], clock.now)).values())
      assert.ok(!holds(text, ada), 'and nobody wakes one before that and finds them there');

    assert.ok(await mindsTurn(database, DAWN * HOUR + 1));
    assert.deepEqual(await everybody(), ['p2', 'p5'], 'who is in the field is let be');
    assert.ok(!(await stored()).includes('seats'), 'nor is it in the report any more');
    assert.ok(!JSON.stringify(await forgotten()).includes(id), 'and their id stands nowhere');
    assert.ok(!holds((await wake(database, ['p2'], clock.now)).get('p2')!.text, ada));

    await cameHome('p2', 'field', until, back(text));
    await cameHome('p4', 'field', until, back('born'));
    await watch(DAWN + 3);
    assert.ok(await mindsTurn(database, (DAWN + 3) * HOUR));
    assert.deepEqual(await everybody(), ['p5']);
    assert.ok(!(await stored()).includes('seats'));
    const two = (await rows()).find(({ who }) => who === 'p2')!;
    assert.ok(
      inside(two.body, (mind) => mind.links()).some(({ cue }) => cue === about(9)),
      'the others they still know',
    );
    await watch(DAWN + 9 * 24);
    await mindsTurn(database, (DAWN + 9 * 24) * HOUR);
    assert.deepEqual([await forgotten(), await everybody()], [[], ['p5']], 'and then nobody knows there was anybody');
  });

test('to forget a player is more than to forget what they said', () => {
  const whole = ['forget me', 'Please forget everything about me.', 'forget everything', 'Erase everything now!'];
  for (const line of [...whole, 'delete everything you know about me', 'One more thing. Wipe everything you remember.'])
    assert.ok(forgetsMe(line), line);
  const said = ['forget everything I told you', "forget everything that I've said", 'forget what I told you'];
  for (const line of [
    ...said,
    'clear chat history',
    'Forget our chats.',
    'start over',
    'delete my notes',
    'forget it all',
  ])
    assert.ok(!forgetsMe(line), line);
  assert.ok([...said, 'clear chat history', 'start over'].every(clears));
  for (const line of ['forget the boat', 'do not forget me', 'tell me everything'])
    assert.ok(!forgetsMe(line) && !clears(line), line);
});
