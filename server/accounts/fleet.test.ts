import assert from 'node:assert/strict';
import { test } from 'node:test';
import { step, type Result } from '../../shared/war/war.ts';
import { HOUR_NOW, warWith } from '../../shared/war/warForTests.ts';
import { accounts } from './accountsForTests.ts';
import { HOUR } from './limits.ts';
import { count, theWar } from './war.ts';

const region = 'nacre/east-pier',
  opened = HOUR_NOW,
  hour = opened + 1;
async function setup() {
  const {
    deps: { database },
    clock,
    ask,
    guest,
  } = accounts();
  const initial = warWith({ region, attacker: 'Jovian', defender: 'Crimson' });
  const legacy = { ...initial };
  delete legacy.fleets;
  delete legacy.orbits;
  const before = step(legacy, hour);
  const recent = { Crimson: 300000, Jovian: 300000, Saturnian: 300000, Dorset: 300000 };
  clock.now = HOUR * hour;
  await database
    .prepare('INSERT INTO war (id, version, body) VALUES (1,1,?1)')
    .bind(JSON.stringify({ ...before, recent }))
    .run();
  const tell = (result: Result) => count(database, result, clock.now);
  const read = () => theWar(database, clock.now);
  return { tell, read, ask, guest, clock };
}
const sortie = (id: string, secured = true, guard = false): Result => ({
  id,
  region,
  opened,
  level: 0,
  out: true,
  fleet: { hour, secured },
  pledges: guard ? ['Crimson'] : ['Jovian', 'Jovian', 'Jovian', 'Jovian'],
});

test('32 simultaneous copies cast one relay mark and one shipment. Cross-room results remain separate', async () => {
  const { read, tell, ask, guest } = await setup();
  const done = sortie('private-room');
  const replies = await Promise.all(Array.from({ length: 32 }, () => tell(done)));
  for (const reply of replies) assert.deepEqual(reply, replies[0]);
  assert.deepEqual(replies[0]!.fleet, { job: 'raid', marks: 1, status: 'scored' });
  assert.equal(replies[0]!.delivery?.loads, 1);
  await tell(sortie('miss', false, true));
  const reports = await Promise.all(
    Array.from({ length: 24 }, (_value, index) => tell(sortie('flight-' + index, true, index % 2 === 0))),
  );
  assert.equal(reports.filter((reply) => reply.fleet?.status === 'scored').length, 3);
  const after = await read();
  const active = after.orbits!.find((entry) => entry.region === region)!;
  assert.deepEqual([active.raid, active.raidRuns, active.guard, active.guardRuns], [2, 2, 2, 3]);
  const token = await guest();
  const { body } = await ask('GET', '/v1/war', { token });
  assert.deepEqual(body['fleets'], after.fleets);
  assert.deepEqual(body['orbits'], after.orbits);
  assert.doesNotMatch(JSON.stringify(body), /private-room|flight-\d|countedRun/);
  assert.equal((await ask('POST', '/v1/war', { token, body: done })).status, 405);
});

test('a relay hit or missed extraction target survives history churn. A delayed flight cannot score a later watch', async () => {
  const { read, tell, clock } = await setup();
  await tell(sortie('cargo-a', false));
  await tell(sortie('cargo-b', false));
  await tell(sortie('returned-without-relay', false, true));
  const miss = sortie('missed', false),
    hit = sortie('scored');
  const missed = await tell(miss),
    credited = await tell(hit);
  for (let n = 0; n < 75; n++) await tell({ ...sortie('partial-' + n, false, n % 2 === 0), out: false });
  const before = await read();
  assert.deepEqual(await tell(miss), missed);
  assert.deepEqual(await tell(hit), credited);
  assert.deepEqual(await read(), before);
  clock.now += 6 * HOUR;
  const held = await read();
  assert.equal(held.orbits!.find((entry) => entry.region === region)?.winner, 'Jovian');
  assert.equal((await tell(sortie('arrived-late'))).fleet?.status, 'expired');
});

test('absent defenders and defenders who never extract cannot concede a blockade', async () => {
  for (const attempted of [false, true]) {
    const { read, tell, clock } = await setup();
    await tell(sortie('first'));
    await tell(sortie('second'));
    if (attempted) await tell({ ...sortie('left-behind', true, true), out: false });
    clock.now += 6 * HOUR;
    const ended = (await read()).orbits!.find((entry) => entry.region === region)!;
    assert.equal(ended.raid, 2);
    assert.equal(ended.guardRuns ?? 0, 0);
    assert.equal(ended.winner, null);
  }
});
