import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flight, OPTIONS } from './deploymentForTests.ts';
import { distance, type XZ } from '../mission/operations/land.ts';
import { directions } from '../mission/operations/expeditionPath.ts';
import { deck } from '../mission/operations/expeditionPlan.ts';
import { gallery, stepHeight, shaftTop } from '../mission/operations/shiftGalleries.ts';
import { elevation } from '../mission/operations/shiftStrata.ts';
import type { MissionInput } from '../rules/input.ts';

const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));

for (const seed of [2, 3, 5, 10, 12, 17]) {
  test('A soldier can walk under the court, climb both levels and ride the freight car in survey ' + seed, () => {
    const { mission, rules } = flight(module, '?operation=expedition&seed=' + seed + '&level=0');
    mission.land(OPTIONS);
    const plan = mission.field.shift!;
    const room = plan.rooms.find((bay) => bay.form === 'court')!;
    const { car, approach, side, bottom } = gallery(room, plan);
    const origin = deck + elevation(plan, room.z);
    function play(n: number, input: MissionInput = {}) {
      for (let i = 0; i < n; i++) rules.tick(input);
      rules.events();
      const state = rules.state()!;
      assert.ok(!state.dead && !state.expedition?.outcome);
      return state;
    }
    let state = play(60);
    const local = (x: number, z: number) => ({ x: room.x + x, z: room.z + z * approach });
    const toward = (target: XZ): MissionInput => ({
      look: [Math.atan2(target.x - state.p.x, state.p.z - target.z), 0],
      z: 1,
    });
    function walk(x: number, z: number, rise: number) {
      const target = local(x, z);
      for (let i = 0; i < 95 && distance(state.p, target) > 0.1; i++) {
        state = play(4, { ...toward(target), z: Math.min(1, distance(state.p, target) * 2) });
      }
      state = play(16);
      assert.ok(
        distance(state.p, target) < 0.2,
        JSON.stringify([x, z, state.p.x - room.x, approach * (state.p.z - room.z), state.p.motion!.height - origin]),
      );
      assert.equal(state.p.motion!.kind, 'ground');
      assert.ok(
        Math.abs(state.p.motion!.height - origin - rise) < 0.05,
        JSON.stringify([x, z, rise, state.p.motion!.height - origin]),
      );
    }
    const route = directions(plan);
    while (distance(state.p, room) > 1.35 && state.t < 45) {
      const way = route(state.p, room, state.expedition!);
      assert.ok(way.length);
      const [x, z] = way.find(([x, z]) => Math.hypot(state.p.x - x, state.p.z - z) > 1.3) ?? way.at(-1)!;
      state = play(6, { ...toward({ x, z }), sprint: true });
    }
    walk(0, 0, 0);
    walk(0, 9.45, 0);
    walk(6.8, 9.45, 0);
    walk(6.8, 2.55, stepHeight);
    walk(4.4, 2.55, stepHeight);
    walk(4.4, 9.45, stepHeight);
    walk(6.8, 9.45, stepHeight);
    walk(6.8, 2.55, shaftTop);
    const lane = bottom ? 6.6 * side : 0;
    walk(lane, 2.55, shaftTop);
    walk(lane, -5.8, shaftTop);
    walk(7.35 * side, -5.8, shaftTop);
    const waitFor = (level: number) => {
      const stop = state.t + 17;
      // Wait through a complete approach to get the whole three-second loading interval.
      if (Math.abs(state.expedition!.lift! - level) < 0.01)
        while (state.t < stop && Math.abs(state.expedition!.lift! - level) < 0.01) state = play(4);
      while (state.t < stop && Math.abs(state.expedition!.lift! - level) > 0.001) state = play(4);
      assert.ok(Math.abs(state.expedition!.lift! - level) < 0.003);
    };
    waitFor(shaftTop);
    walk(car.u, -5.8, shaftTop);
    waitFor(0);
    assert.ok(Math.abs(state.p.motion!.height - origin) < 0.04);
    waitFor(shaftTop);
    assert.ok(Math.abs(state.p.motion!.height - origin - shaftTop) < 0.04);
    walk(7.35 * side, -5.8, shaftTop);
    walk(-3.1 * side, -5.8, shaftTop);
    // Read each turning as the HUD does, from the live boots after each input.
    const end = state.t + 25;
    let fell = false;
    while ((distance(state.p, room) > 0.4 || state.p.motion!.height > origin + 0.26) && state.t < end) {
      const next = route(state.p, room, state.expedition!).find(
        ([x, z]) => Math.hypot(state.p.x - x, state.p.z - z) > 0.2,
      );
      assert.ok(next);
      state = play(3, toward({ x: next[0], z: next[1] }));
      fell ||= state.p.motion!.kind === 'fall';
    }
    assert.ok(
      distance(state.p, room) < 0.51,
      JSON.stringify([
        state.p.x - room.x,
        (state.p.z - room.z) * approach,
        state.p.motion!.height - origin,
        route(state.p, room, state.expedition!),
      ]),
    );
    assert.ok(!fell, 'the course home uses the stairs');
    walk(0, 0, 0);
  });
}
