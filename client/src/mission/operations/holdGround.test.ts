import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { missionFrom } from '../../rules/mission.ts';
import { holdGround } from './holdGround.ts';
import { firsts } from './provinces.ts';

const MODULE = new WebAssembly.Module(
  readFileSync(new URL('../../../../generated/wasm/mission.wasm', import.meta.url)),
);
/** A place on each world whose machine stands where no sample of the ground is near it. */
const SEEDS = [96, 7, 8, 9, 10, 11, 12];
const FILE = { version: 3, alias: 'Kestrel', save: 'pad', starter: 'Dorset' };

test('the rules take the place each world makes, and land the soldier armed on its ground', () => {
  for (const [i, province] of firsts.entries()) {
    const { region, place, parts, land, orders } = holdGround(province, SEEDS[i]!),
      { id } = province;
    const mission = missionFrom(MODULE);
    mission.make(FILE, { assist: false, story: false, steady: false }, 1847);
    mission.deploy(land, orders);
    mission.tick();
    const run = mission.state()!;
    assert.equal(run.step, 'operation', id);
    assert.equal(run.gun, 'Dorset', id);
    assert.ok(
      Math.abs(run.p.motion!.height - region.height(run.p.x, run.p.z)) < 0.1,
      `${id}: the feet are off the ground`,
    );
    const { core, gates } = run.hold!;
    const middle = place.world(place.plan.centre);
    assert.ok(Math.hypot(core.x - middle.x, core.z - middle.z) < 0.01, id);
    assert.equal(gates.length, 8, id);
    // The rules name what they broke by its place in `parts`: a wall by the way in must be the wall it draws.
    assert.ok(
      parts.some((part) => part.id.startsWith('wall-gate')),
      id,
    );
  }
});

test('the same seed makes the same ground to the byte', () => {
  const [a, b] = [holdGround(firsts[2]!, 99), holdGround(firsts[2]!, 99)];
  assert.deepEqual(a.land, b.land);
  assert.deepEqual(a.orders, b.orders);
});
