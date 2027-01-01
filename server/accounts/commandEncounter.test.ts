import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Watch } from '../../shared/commanders.ts';
import { now, sent, sortie } from '../../shared/crew/crewForTests.ts';
import type { Sent } from '../../shared/crew/sortie.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from './accountsForTests.ts';
import { battlefield, encounter, recognition } from './commandEncounter.ts';
import { connection, impression, pilotResult } from './commandMemory.ts';
import { pilot, population, startWatch } from './commandPopulation.ts';
import { converse } from './commandDialogue.ts';
import { watch } from './commandWatch.ts';
import { pay } from './earnings.ts';
import { HOUR } from './limits.ts';
import { keepSave } from './saves.ts';
import { sweep } from './housekeeping.ts';

const place = 'Cold Harbor, Tern';
const objective = 'Defense';
const game = savedGame(0);
const soldier = (id = 's1a2-3', call = 'Wick', details: Partial<Sent> = { rescued: ['other-1'] }) =>
  sent({ id, name: 'Private Name', call }, details);
const mate = soldier('other-1', 'Not for publication', {});
function battle(team: Sent[], when = now) {
  return sortie('private-receipt', team, { at: when, place, objective, level: 3 });
}
const line = (actor: Sent, when = now, file = game) => encounter(file, battle([actor, mate], when), mate)!;

test('the same soldier earns recognition by service number, never by sharing a name or another slot', () => {
  const rescue = line(soldier());
  const known = (other: typeof rescue) => recognition(JSON.stringify([rescue, other]), now + HOUR, now + HOUR)!;
  assert.equal(known(line(soldier(), now + HOUR)).bonus, 2);
  assert.equal(known(line(soldier('s1a2-4'), now + HOUR)).bonus, 0);
  assert.equal(known(line(soldier(), now + HOUR, savedGame(1))).bonus, 0);
  assert.equal(known(line(soldier('s1a2-3', 'Flare'), now + HOUR)).bonus, 0);
  assert.equal(line(soldier('secret-user-call')).call, undefined);
  assert.equal(line(soldier('s1a2-3', 'private words')).call, undefined);
  assert.equal(line(soldier('other-2')).call, undefined);
  assert.equal(encounter(game, battle([soldier(), mate])), undefined);
  const stale = recognition(JSON.stringify([rescue]), now, now + 400 * 24 * HOUR)!;
  assert.ok(!('soldier' in stale.result));
  assert.equal(stale.bonus, 0);
});

test('a known world and assignment can travel to public service, no raw label or foreign metadata can', () => {
  const run = battle([soldier(), mate]);
  const safe = impression(run, mate).result!;
  assert.equal(safe.region, 'tern/cold-harbor');
  assert.equal(safe.order, 'Defense');
  assert.equal(safe.primary, true);
  assert.deepEqual(pilotResult(JSON.stringify(safe)), safe);
  assert.doesNotMatch(JSON.stringify(safe), /Wick|Private|s1a2|receipt|other-1|publication/);
  for (const altered of [
    { ...run, place: 'My own planet' },
    { ...run, objective: 'secret message' },
  ]) {
    assert.equal(battlefield(altered), undefined);
    assert.equal(encounter(game, altered, mate), undefined);
    assert.equal(impression(altered, mate).result?.region, undefined);
  }
  for (const untrusted of [{ region: 'unlisted' }, { order: 'unknown' }, { primary: 'yes' }]) {
    const wrong = pilotResult(JSON.stringify({ ...safe, ...untrusted, peer: 'Ada' }))!;
    assert.equal(wrong.region, undefined);
    assert.equal(wrong.order, undefined);
    assert.ok(!('peer' in wrong));
  }
});

test('paid room evidence builds the same personal history across a sweep without revealing it on any public card', async () => {
  const {
    named,
    ask,
    clock,
    deps: { database },
    signIn,
  } = accounts();
  clock.now = now;
  const token = await named('Ada');
  const second = await named('Ben');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const file = { alias: 'Ada', pledge: 'Jovian', intro: { seed: 42 } };
  assert.ok(await keepSave(database, id, game, JSON.stringify(file), now, true));
  await database
    .prepare("INSERT INTO command_duty (pilot, owner, automatic, since, until) VALUES('p7',?1,0,?2,?3)")
    .bind(id, now, now + 60 * HOUR)
    .run();
  await population(database, now);
  const settle = (number: number, one: Sent) =>
    pay(
      database,
      id,
      game,
      JSON.stringify({
        alias: 'Ada',
        seed: 42,
        credits: 100,
        alloy: 0,
        shards: 0,
        relief: ['p7'],
        reliefPads: [1],
        sortie: { ...battle([one, mate], now + number * HOUR), id: 'private-receipt' + number },
      }),
    );
  const read = async (token: string) => {
    const res = await ask('POST', '/v1/social', { token, body: { watch: true } });
    assert.equal(res.status, 200);
    return res.body['watch'] as Watch;
  };
  const rescue = soldier();
  assert.ok(await settle(1, rescue));
  assert.ok(await settle(2, rescue));
  assert.ok(await settle(2, rescue));
  clock.now += 3 * HOUR;
  const known = async () => (await watch(database, id, clock.now)).contacts.find((entry) => entry.id === 'p7')!;
  const card = await known();
  assert.equal(card.shared, 2);
  assert.equal(card.connection!.trust, 84);
  assert.equal(card.connection!.lastMission, now + 2 * HOUR);
  assert.equal(card.connection!.soldier, 'Wick');
  assert.equal(card.connection!.missionSite, 'Defense at Cold Harbor, Tern');
  assert.equal(card.connection!.lesson, 'Wick helped my soldier at Cold Harbor, Tern.');
  assert.match(card.mind!.field!.landmark!, /needed help during the defense at Cold Harbor, Tern/);
  assert.doesNotMatch(JSON.stringify(card.mind), /s1a2|Private Name|receipt|publication/);
  for (const reader of [token, second])
    assert.doesNotMatch(JSON.stringify(await read(reader)), /Wick helped my soldier|private-receipt|s1a2/);
  const stored = await database.prepare('SELECT result FROM command_sorties').first<{ result: string }>();
  assert.doesNotMatch(stored!.result, /Wick|Private|s1a2|receipt|other-1|publication/);
  const state = async () =>
    (await database
      .prepare("SELECT * FROM command_contacts WHERE account_id=?1 AND pilot='p7'")
      .bind(id)
      .first<NonNullable<Parameters<typeof connection>[0]>>())!;
  await sweep(database, now + 10 * 24 * HOUR);
  assert.equal(connection(await state(), now + 10 * 24 * HOUR)!.lesson, card.connection!.lesson);
  const login = (await signIn('Ada')).body['token'] as string;
  for (let event = 3; event <= 17; event++) assert.ok(await settle(event, soldier('s4-1', 'Spoke', {})));
  assert.ok(await settle(0, soldier('s2-9', 'Boots')));
  const saved = await state();
  assert.equal((JSON.parse(saved.veterans!) as unknown[]).length, 12);
  const current = connection(saved, now + 18 * HOUR)!;
  assert.equal(current.lastMission, now + 17 * HOUR);
  assert.equal(current.soldier, 'Spoke');
  clock.now = now + 18 * HOUR;
  assert.equal((await known()).connection!.lesson, current.lesson);
  assert.ok((await read(login)).contacts.some((entry) => entry.id === 'p7' && entry.shared > card.shared));
  await database.prepare("UPDATE command_contacts SET bond='blocked' WHERE pilot='p7'").run();
  assert.ok(await settle(19, rescue));
  assert.equal((await state()).veterans, saved.veterans);
  assert.equal(connection(await state(), now + 19 * HOUR), undefined);
});

test('the last recruit and the most memorable rescue can be different people', () => {
  const rescue = line(soldier());
  const current = line(soldier('s1a2-4', 'Flare', {}), now + HOUR);
  const time = now + HOUR;
  const person = pilot(0, startWatch()[0]!, time);
  const ask = (visits: (typeof rescue)[], words: string) => {
    const memory = recognition(JSON.stringify(visits), time, time);
    assert.ok(memory);
    return converse(person, time, words, 'company', undefined, {
      trust: 55,
      respect: 60,
      resentment: 0,
      episodes: [],
      ...memory.result,
    })?.text;
  };
  assert.match(ask([current, rescue], 'who did I bring?') ?? '', /Flare/);
  assert.match(ask([rescue, current], 'who flew for me?') ?? '', /Flare/);
  assert.match(ask([current, rescue], 'remember my soldier?') ?? '', /Wick/);
  assert.doesNotMatch(ask([rescue], 'who did I send?') ?? '', /Wick/);
  assert.doesNotMatch(ask([current, { ...rescue, at: time }], 'who did I send?') ?? '', /Wick|Flare/);
  assert.doesNotMatch(converse(person, time, 'who did I bring?', 'court')?.text ?? '', /Wick|Flare/);
});
