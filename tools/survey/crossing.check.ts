// The same automatic controls as the field worker. Never drag a camera along the highway.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { landing } from '../../client/src/mission/operations/landings.ts';
import { generateRegion } from '../../client/src/mission/operations/regions.ts';
import { FieldDamage } from '../../client/src/mission/operations/fieldDamage.ts';
import { distance } from '../../client/src/mission/operations/land.ts';
import { roadBook } from './crossing.ts';
import { journeys } from './drives.ts';
import { convoyRun } from './convoyRun.ts';
import { movement } from './movement.ts';
import type { Draw } from './messages.ts';
import { restoreGround } from './journal.ts';
const mission = new WebAssembly.Module(
  readFileSync(new URL('../../target/operations/wasm32-unknown-unknown/release/mission_wasm.wasm', import.meta.url)),
);
for (const [name, option] of Object.entries(journeys))
  test(name + ' / walk, board locally, reach the stop and brake', () => {
    const { province, seed, shape } = landing(name)!;
    const region = generateRegion(province, seed, shape),
      engine = new WebAssembly.Instance(mission, {}),
      damage = new FieldDamage(region, engine);
    const plan = roadBook(region, option)!;
    assert.ok(plan);
    const guide = convoyRun(region, movement(region, damage, engine, mission), option)!;
    assert.ok(guide);
    const phases = new Set<string>();
    let last,
      changed = 0,
      maxStep = 0,
      meter = 0;
    let seconds = 0;
    for (let j = 0; j < 5500; j++) {
      const dt = name === 'rusk/last-bore' ? [0.034, 0.017, 0.049][j % 3]! : 0.05;
      seconds += dt;
      const packet = {
        motion: { dt },
        fieldTime: seconds,
        time: seconds,
        missionSeed: 1,
        steady: false,
        weather: 0.04,
      } as Draw;
      const { actor, info } = guide(packet);
      phases.add(info.phase);
      const pose = actor.motion;
      if (last) {
        if (last.driving !== pose.driving) changed++;
        maxStep = Math.max(maxStep, distance(last, pose));
      } else assert.ok(distance(pose, plan.start) < 1, 'spawn shifted outside wilderness');
      assert.ok(info.metres >= meter);
      meter = info.metres;
      if (info.done) {
        assert.equal(info.failed, false);
        assert.equal(changed, 1);
        assert.ok(maxStep < 1.6);
        assert.ok(distance(pose, plan.path.at(-1)!) < 8);
        assert.ok(info.fraction > 0.97 && packet.weather > 0.9 && Math.abs(pose.speed) < 0.5);
        if (plan.highway)
          assert.deepEqual([...phases], ['On foot', 'Board Panther', 'Highway', 'Slowing down', 'Highway stop']);
        else
          assert.deepEqual(
            [...phases],
            ['On foot', 'Board Panther', 'Mountain road', 'River crossing', 'Far bank', 'Town approach', 'Settlement'],
          );
        console.log(name, { seconds: seconds.toFixed(2), meter, maxStep, changes: changed });
        if (name === 'spar/iron-walk') {
          const at = plan.start;
          const hit = damage.fire(at, [0, -1, 0], 'blast', 90);
          assert.notEqual(hit, 'No damage');
          const before = damage.craters.length;
          assert.ok(before > 0);
          damage.reset();
          restoreGround(damage, [[at.x, at.y, at.z, 0, -1, 0, 'blast']]);
          assert.equal(damage.craters.length, before);
        }
        return;
      }
      last = pose;
    }
    assert.fail('route did not finish');
  });
