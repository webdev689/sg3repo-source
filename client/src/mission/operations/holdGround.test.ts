import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findsAt } from '../../../../shared/missionPay.ts';
import { checkSources } from './findsForTests.ts';
import { missionFrom } from '../../rules/mission.ts';
import { holdGround, holdRegion, holdWithin } from './holdGround.ts';
import { firsts } from './provinces.ts';

const MODULE = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);
/** A place on each world whose machine stands where no sample of the ground is near it. */
const SEEDS = [96, 7, 8, 9, 10, 11, 12];
const FILE = { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Dorset' };

test('the rules take the place each world makes, and land the soldier armed on its ground', () => {
  for (const [i, province] of firsts.entries()) {
    const { region, place, parts, land, orders, hold, samples, field, positions } = holdGround(
        holdRegion(province, SEEDS[i]!),
        i % 5,
      ),
      { id } = province;
    const mission = missionFrom(MODULE);
    mission.make(FILE, { assist: false, story: false, steady: false }, 1847);
    mission.deploy(land, orders);
    mission.tick();
    const run = mission.state()!;
    assert.equal(run.step, 'operation', id);
    assert.equal(run.front?.ours, field.ours, id);
    assert.equal(run.front?.region, field.region, id);
    for (const at of positions) assert.ok(samples.outdoors(samples.near(at)), id);
    assert.equal(run.gun, 'Dorset', id);
    assert.ok(
      Math.abs(run.p.motion!.height - region.height(run.p.x, run.p.z)) < 0.1,
      `${id}: the feet are off the ground`,
    );
    const { core, gates, finds } = run.hold!;
    const lie = (kind: string) => hold.finds.filter((find) => find.kind === kind).length;
    assert.deepEqual({ alloy: lie('alloy'), shards: lie('shards'), weapon: lie('weapon') }, findsAt(i % 5), id);
    // The rules leave Shards on one mission in four, and not on this one.
    const sources = finds.filter((one) => one.container);
    checkSources(id, samples, parts, hold.containers, finds, run.p, holdWithin(hold));
    assert.equal(finds.length, sources.length + hold.finds.length - lie('shards'), id);
    for (const find of finds) {
      assert.equal(samples.outdoors(samples.near(find)) || !!find.container, true, id);
      if (find.y === undefined) assert.equal(samples.room[samples.near(find)], 2, id);
    }
    const middle = place.world(place.plan.centre);
    assert.ok(Math.hypot(core.x - middle.x, core.z - middle.z) < 0.01, id);
    assert.equal(gates.length, 8, id);
    // The map of it is cut at the very edge the rules hold the soldier to.
    const within = holdWithin(hold);
    assert.ok(within(core.x, core.z) > 40 && within(hold.exit.x, hold.exit.z) > 2, id);
    for (const gate of hold.gates) assert.ok(gate.inner || Math.abs(within(gate.x, gate.z) - 12) < 0.01, id);
    // The rules name what they broke by its place in `parts`: a wall by the way in must be the wall it draws.
    assert.ok(
      parts.some((part) => part.id.startsWith('wall-gate')),
      id,
    );
  }
});

test('the same seed makes the same ground to the byte', () => {
  const [a, b] = [holdGround(holdRegion(firsts[2]!, 99), 1), holdGround(holdRegion(firsts[2]!, 99), 1)];
  assert.deepEqual(a.land, b.land);
  assert.deepEqual(a.orders, b.orders);
});
