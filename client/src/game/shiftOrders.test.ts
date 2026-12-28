import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { OPTIONS } from './deploymentForTests.ts';
import { mapOf } from './briefMaps.ts';
import { provinces } from '../mission/operations/provinces.ts';
import { expeditionGround } from '../mission/operations/expeditionGround.ts';
import { assignment, directions, unsealed } from '../mission/operations/expeditionPath.ts';
import { ports } from '../mission/operations/shiftEgress.ts';
import { sunPass } from '../mission/operations/shiftDaylight.ts';
import { outage } from '../mission/operations/shiftFailures.ts';
import { missionFrom } from '../rules/mission.ts';

globalThis.ImageData = class {} as unknown as typeof ImageData;
const wasm = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const jobs = [
  ['relay', 'roll', 'recorder'],
  ['feed', 'roll', 'relay', 'recorder'],
  ['circuit', 'relay', 'roll', 'recorder'],
  ['relay', 'roll', 'transmit', 'recorder'],
];

for (let level = 0; level < 5; level++) {
  test('Briefing, doors and live circuit agree on all four assignments at level ' + level, () => {
    const rules = missionFrom(wasm);
    for (const seed of [1, 11, 21, 28]) {
      const ground = expeditionGround(provinces[1], seed, level);
      const { shift: plan } = ground;
      const [brief] = mapOf({ kind: 'expedition', seed, level, ground });
      rules.make({ version: 3, alias: 'Mercer', save: 'pad', starter: 'Dorset' }, OPTIONS, seed);
      rules.deploy(ground.land, ground.orders);
      rules.tick({});
      const initial = rules.state()!.expedition!;
      const circuit = initial.incident!;
      assert.equal(circuit.job, brief.interior!.sequence);
      assert.deepEqual(
        brief.jobs.map((job) => job.task),
        jobs[circuit.job],
      );
      assert.ok(circuit.panel?.x === plan.rooms[1]!.x && circuit.panel?.z === plan.rooms[1]!.z);
      const path = directions(plan);
      const first = assignment(plan, initial, plan.landing, (a, b) => path(a, b, initial));
      assert.ok(first.at.x === brief.jobs[0]!.x);
      assert.ok(first.at.z === brief.jobs[0]!.z);
      assert.ok(path(plan.landing, first.at, initial).length);
      const clear = {
        ...initial,
        powered: true,
        recovered: true,
        shortcut: true,
        incident: { ...circuit, intake: true },
      };
      const closed = { ...clear, incident: { ...clear.incident, intake: false, age: 13, spent: true } };
      const intake = plan.doors.find((door) => door.kind === 'relay')!;
      assert.ok(unsealed(intake, clear));
      assert.ok(!unsealed(intake, closed));
      const h = plan.halls.find((a) => a.x === intake.x && a.z === intake.z)!;
      for (const from of [h.a, h.b]) {
        const room = plan.rooms[from]!;
        const sign = (locks: typeof clear) =>
          ports(plan, room, locks).find((passage) => passage.next === (from === h.a ? h.b : h.a))!;
        assert.ok(!sign(clear).closed);
        assert.ok(sign(closed).closed && !sign(closed).home);
        assert.ok(!sign(clear).closed);
      }
      for (const room of plan.rooms) assert.ok(path(room, plan.exit, closed).length);
      assert.equal(outage(plan, closed, plan.roll.x, plan.roll.z), 1);
      assert.equal(outage(plan, closed, plan.exit.x, plan.exit.z), 0);
      assert.equal(
        outage(plan, { ...closed, incident: { ...closed.incident, isolated: true } }, plan.roll.x, plan.roll.z),
        0,
      );
    }
  });
}

test('The host shadow follows a continuous clock through an orbit', () => {
  assert.equal(sunPass(0), 1);
  assert.ok(sunPass(146) < 0.2);
  for (let i = 1; i <= 360; i++) {
    assert.ok(Math.abs(sunPass(i) - sunPass(i - 1)) < 0.1);
    assert.ok(Math.abs(sunPass(i + 180) - sunPass(i)) < 1e-6);
  }
});
