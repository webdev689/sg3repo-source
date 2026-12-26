// The host runs the room and all pages. Only the outcome and account storage are fixtures.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accounts } from '../../server/accounts/accountsForTests.ts';
import type { Fought } from '../../server/accounts/ballots.ts';
import { HOUR } from '../../server/accounts/limits.ts';
import { count, theWar } from '../../server/accounts/war.ts';
import { FILES, idsOf, pads } from '../../server/rooms/missionForTests.ts';
import { crewOf } from '../../shared/crew/crewForTests.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { RELAY_POST } from '../../shared/rooms/rally.ts';
import { CONTROL, WATCH } from '../../shared/war/fleet.ts';
import type { War } from '../../shared/war/war.ts';
import { HOUR_NOW, warWith } from '../../shared/war/warForTests.ts';

const region = 'nacre/east-pier';
const front = { region, attacker: 'Jovian', defender: 'Crimson' } as const;
const flight = { at: region, kind: 'conquest', level: 1, drop: null } as const;
function combat(guard: number, hour = HOUR_NOW): War {
  const ends = hour + WATCH;
  const orbit = { ...front, front: HOUR_NOW, hour, ends, until: ends + CONTROL, guard, raid: 0 };
  return { ...warWith(front), hour, orbits: [orbit] };
}

async function ledger(seed: War) {
  const { database } = accounts().deps;
  const now = seed.hour * HOUR;
  await database.prepare('INSERT INTO war (id, version, body) VALUES (1, 1, ?1)').bind(JSON.stringify(seed)).run();
  return { report: (flight: Fought) => count(database, flight, now), read: () => theWar(database, now) };
}

for (const job of ['raid', 'guard'] as const)
  test(`a ${job} uses the launch watch and only the room's relay flag once for the whole Company`, async () => {
    const pledge = job === 'raid' ? front.attacker : front.defender;
    const member = (alias: string) => ({ ...FILES.ada, alias, pledge });
    const files = { ada: member('Ada'), ben: member('Ben'), cam: member('Cam'), dev: member('Dev') };
    const saved = combat(1);
    const { read, report } = await ledger(saved);
    const room = pads({}, files, report);
    const { wages, arrives, pass, counted, over } = room;
    wages(combat(0));
    const lead = await arrives('ada', { flight });
    const pages = [lead, await arrives('ben'), await arrives('cam'), await arrives('dev')];
    for (const page of pages) page.says({ ready: true });
    pass(2);
    wages(saved);
    pass(1.3);
    const start = lead.rally!.start!;
    assert.ok(start, 'another mission changing the score did not reset the countdown');
    assert.equal(start.planned.cause?.sides?.fleet?.job, job);
    for (const page of pages) {
      assert.deepEqual(page.rally!.start, start);
      page.lands();
    }
    pass(1);
    const held = job === 'raid';
    if (held) over.heldPosts = 1 << RELAY_POST;
    // Without a simulated capture, the real opening flags include only A and B on defence.
    Object.assign(over, { done: true, how: true });
    pass(1);
    await settled();
    pass(0.1);
    assert.equal(counted.length, 1);
    assert.deepEqual(counted[0]!.fleet, { hour: HOUR_NOW, secured: held });
    for (const page of pages) {
      assert.deepEqual(page.rally!.told?.fleet, {
        job,
        marks: 1,
        ...(held ? { status: 'scored' } : { status: 'missed', countedRun: true }),
      });
      assert.equal(page.rally!.told?.delivery?.loads, 1);
    }
    const war = await read();
    assert.equal(war.orbits![0]!.raid, Number(held));
    assert.equal(war.orbits![0]!.guard, 1);
    const replay = await report(counted[0]!);
    assert.deepEqual(replay.fleet, lead.rally!.told?.fleet);
    assert.deepEqual(await read(), war);
  });

test('a later contest at the same front does not inherit an earlier relay victory', async () => {
  const later = combat(0, HOUR_NOW + WATCH + CONTROL);
  const { read, report } = await ledger(later);
  const { wages, arrives, pass, over, counted } = pads({}, {}, report);
  wages(combat(0));
  const ada = await arrives('ada', { flight });
  ada.says({ ready: true });
  pass(3.3);
  ada.lands();
  pass(1);
  wages(later);
  Object.assign(over, { done: true, how: true, heldPosts: 31 });
  pass(1);
  await settled();
  pass(0.1);
  assert.deepEqual(counted[0]!.fleet, { hour: HOUR_NOW, secured: true });
  assert.equal(ada.rally!.told?.fleet?.status, 'expired');
  assert.equal((await read()).orbits![0]!.raid, 0);
  assert.ok(ada.rally!.told?.moved);
});

test('two commanders and two crew mates earn a single extraction mark while votes stay with surviving human seats', async () => {
  const saved = combat(1);
  const { read, report } = await ledger(saved);
  const crews = { ada: crewOf(3, 'Harrow'), ben: crewOf(3, 'Quill') };
  const { wages, arrives, pass, counted, over } = pads(crews, { ben: { ...FILES.ben, pledge: 'Jovian' } }, report);
  wages(saved);
  const lead = await arrives('ada', { flight, squad: idsOf(crews.ada), ready: true });
  const wing = await arrives('ben', { squad: idsOf(crews.ben), ready: true });
  pass(3.3);
  assert.deepEqual(
    lead.rally!.start!.soldiers.map(({ seat }) => seat),
    [0, 1, 0, 1],
  );
  for (const pilot of [lead, wing]) pilot.lands();
  pass(2);
  Object.assign(over, {
    done: true,
    how: true,
    heldPosts: 1 << RELAY_POST,
    status: ['left', 'carried', 'standing', 'standing'],
  });
  pass(0.2);
  await settled();
  pass(0.1);
  assert.equal(counted.length, 1);
  assert.deepEqual(counted[0]!.pledges, ['Jovian', 'Jovian']);
  assert.deepEqual(
    counted[0]!.voters?.map(({ account }) => account),
    ['ben'],
  );
  assert.equal((await read()).orbits![0]!.raid, 1);
  assert.deepEqual(lead.rally!.told?.fleet, { job: 'raid', marks: 1, status: 'scored' });
  assert.deepEqual(wing.rally!.told?.fleet, lead.rally!.told?.fleet);
});
