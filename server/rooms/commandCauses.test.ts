// Compare two cold account saves through the actual launch, Wasm steering and room receipt.
// The fixture controls the human inputs, seed and end time. It never moves the visitor.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodePlan } from '../../shared/commandPlan.ts';
import { now } from '../../shared/crew/crewForTests.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { savedGame } from '../../shared/rooms/roomNames.ts';
import { accounts } from '../accounts/accountsForTests.ts';
import { reserve } from '../accounts/commandDuty.ts';
import { startWatch } from '../accounts/commandPopulation.ts';
import { learnReturn, trialOutcome } from '../accounts/commandRehearsal.ts';
import { observe } from '../accounts/commandDiscovery.ts';
import { causeBook, compareTrial } from '../accounts/commandCause.ts';
import { returnedPay } from '../accounts/commandReturns.ts';
import { relief } from '../accounts/commandWatch.ts';
import { HOUR } from '../accounts/limits.ts';
import { keepSave } from '../accounts/saves.ts';
import { FILES, HOLD, pads, WAR } from './missionForTests.ts';
import { MissionOrders } from './missionOrders.ts';

const a = encodePlan(63, 0, 4, 4),
  b = encodePlan(63, 0, 3, 4);
const hour = Math.floor(now / HOUR);
async function mission(paired: boolean) {
  const {
    named,
    ask,
    clock,
    deps: { database },
  } = accounts();
  clock.now = now;
  const token = await named('Harrow');
  const { id } = (await ask('GET', '/v1/me', { token })).body['account'] as { id: string };
  const fleet = startWatch(),
    row = fleet[55]!;
  for (let pass = 0; pass < 5; pass++)
    observe(55, row, 0, a, trialOutcome(0, a, 3 * pass, 1, 5).score, hour - 10 + pass, 'practice');
  if (paired) {
    row.causes = causeBook(55);
    for (let i = 0; i < 6; i++)
      assert.ok(compareTrial(row.causes, hour - 5 + i, 0, a, b, (plan) => trialOutcome(0, plan, i, 1, 5)));
  }
  await database
    .prepare('INSERT INTO command_population(id,hour,body) VALUES(1,?1,?2)')
    .bind(hour, JSON.stringify(fleet))
    .run();
  assert.ok(await keepSave(database, id, savedGame(0), JSON.stringify(FILES.ada), now, true));
  await reserve(database, id, 'p55', now, false, 3).run();
  const team = await relief(database, id, now);
  const orders = new MissionOrders(() => Promise.resolve(WAR));
  await orders.refresh();
  const room = pads({}, {}, undefined, orders, team);
  const lead = await room.arrives('ada', { flight: HOLD, ready: true });
  room.pass(3.3);
  await settled();
  room.pass(0.2);
  const start = lead.rally!.start!;
  const tactics = start.soldiers[1]!.relief!.tactics!;
  assert.equal(tactics.plan, paired ? b : a);
  assert.doesNotMatch(JSON.stringify(start), /causes|warnings|mechanisms|pairs|notebook/);
  lead.lands();
  const motion = Array.from({ length: 14 }, () => {
    room.pass(0.5, () => ({ x: 1 }));
    const state = lead.state(),
      mate = state.squad.mates[0]!.p;
    return { leader: [state.p.x, state.p.z], ally: [mate.x, mate.z] };
  });
  room.over.how = room.over.done = true;
  room.pass(0.5);
  const receipt = room.paid[0]!;
  const own = returnedPay('p55', 1, receipt.sortie, receipt.reliefPay);
  const self = own?.samples?.filter((item) => item.sample & 4096);
  assert.deepEqual(
    self?.map((sample) => sample.plan),
    [tactics.plan],
  );
  const count = row.research!.n;
  learnReturn(55, row, hour + 1, own!.samples);
  assert.ok(row.research!.n > count);
  assert.equal(room.restarts.count, 0);
  return { motion, seed: start.seed, ordinary: { ...tactics, plan: 0 } };
}
test('paired range evidence changes a real visitor’s path, survives a cold load and returns a witnessed sample', async (context) => {
  const before = await mission(false),
    after = await mission(true);
  assert.equal(before.seed, after.seed);
  assert.deepEqual(before.ordinary, after.ordinary);
  assert.deepEqual(
    before.motion.map((x) => x.leader),
    after.motion.map((x) => x.leader),
  );
  const gap = Math.max(
    ...before.motion.map(({ ally }, i) => Math.hypot(...ally.map((n, j) => n - after.motion[i]!.ally[j]!))),
  );
  context.diagnostic(
    JSON.stringify({
      pilot: 55,
      seed: before.seed,
      frames: before.motion.length,
      maxPathGap: gap,
      before: a,
      after: b,
    }),
  );
  assert.ok(gap > 0.1, JSON.stringify({ before, after }));
});
