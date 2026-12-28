import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { MissionInput } from '../rules/input.ts';
import { ShiftLog } from '../mission/operations/expeditionLog.ts';
import { directions } from '../mission/operations/expeditionPath.ts';
import { deck } from '../mission/operations/expeditionPlan.ts';
import { distance, type XZ } from '../mission/operations/land.ts';
import { elevation } from '../mission/operations/shiftStrata.ts';
import { flight, OPTIONS, squad } from './deploymentForTests.ts';

const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const documents = {
  'Cinder coast': 'Admission copy',
  'White shelf': 'Switchboard slip',
  'Salt marsh': 'Dental chart',
  'Basalt flues': 'Hoist test',
  'Blue ice': 'Lamp receipt',
  'Root vault': 'Pump log',
  'Low orbit': 'Pay envelope',
  'Shatter belt': 'Packing slip',
  'Red giant': 'Repair bill',
};

// Start at the boat with ordinary kit. Use the squad's route only to reach the room.
// The first nine cover every district on Easy. Then try the generated layouts
// on Normal through Grim, including a full return leg and a central summit.
const generated = [61, 72, 38, 19];
for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, ...generated]) {
  test('Expedition ' + seed + ' allows a missed jump and a full crossing without a pack', () => {
    const level = generated.indexOf(seed) + 1;
    const { mission, rules } = flight(module, '?operation=expedition&seed=' + seed + '&level=' + level, undefined, [
      ...squad,
      squad[0]!,
    ]);
    const { run } = mission.land(OPTIONS);
    assert.equal(run.squad!.mates.length, 3);
    assert.ok(!rules.profile()!.boostPack);
    const plan = mission.field.shift!;
    assert.equal(plan.level, level);
    const room = plan.rooms.find((room) => room.crossing);
    assert.ok(room?.crossing);
    const { pads } = room.crossing;
    assert.ok(pads.length >= 3);
    const floor = deck + elevation(plan, room.z);
    const route = directions(plan);
    const log = new ShiftLog();

    function play(ticks: number, input: MissionInput = {}) {
      for (let i = 0; i < ticks; i++) rules.tick(input);
      rules.events();
      const state = rules.state()!;
      assert.ok(!state.dead && !state.expedition!.outcome);
      return state;
    }
    let state = play(60);
    function toward(target: XZ): MissionInput {
      return { look: [Math.atan2(target.x - state.p.x, state.p.z - target.z), 0], z: 1 };
    }
    function walk(target: XZ) {
      for (let i = 0; i < 80 && distance(state.p, target) > 0.1; i++) {
        state = play(4, { ...toward(target), z: Math.min(1, distance(state.p, target) * 2) });
      }
      state = play(18);
      assert.ok(distance(state.p, target) < 0.2, 'walk to ' + JSON.stringify(target));
    }
    function land(index: number) {
      const target = pads[index]!;
      const launch = state.p.motion!.kind;
      assert.equal(launch, index === 0 ? 'mantle' : 'jump', 'takeoff toward pad ' + index);
      for (let i = 0; i < 50 && state.p.motion!.kind !== 'ground'; i++) {
        assert.equal(log.read(plan, state), null, 'no discovery in midair');
        state = play(2, distance(state.p, target) > 1 ? { ...toward(target), sprint: true } : {});
        assert.ok(!state.p.motion!.clipped, 'headroom at pad ' + index);
      }
      const { x, z, motion } = state.p;
      assert.equal(motion!.kind, 'ground');
      if (index > 0) assert.equal(motion!.landing, 'jump', 'clean landing on pad ' + index);
      assert.ok(Math.abs(motion!.height - floor - target.h) < 0.02, 'height at pad ' + index);
      assert.ok(
        Math.abs(x - target.x) < target.w / 2 && Math.abs(z - target.z) < target.d / 2,
        'boots on pad ' + index,
      );
      assert.equal(log.read(plan, state)?.who, index === pads.length - 1 ? documents[plan.district] : undefined);
      walk(target);
    }
    while (distance(state.p, room) > 1.35 && state.t < 65) {
      const way = route(state.p, room, state.expedition!);
      assert.ok(way.length);
      const [x, z] = way.find(([x, z]) => Math.hypot(state.p.x - x, state.p.z - z) > 1.3) ?? way.at(-1)!;
      state = play(6, { ...toward({ x, z }), sprint: true });
    }
    walk(room);
    const first = pads[0]!;
    walk({ x: first.x, z: room.z });
    walk({ x: first.x, z: first.z + Math.sign(room.z - first.z) * (first.d / 2 + 0.9) });
    state = play(1, { ...toward(first), acts: ['jump'] });
    land(0);

    // Walk off the first lip without jumping. Release the stick as soon as the boots leave it.
    for (let i = 0; i < 40 && state.p.motion!.kind === 'ground'; i++) state = play(2, toward(pads[1]!));
    assert.equal(state.p.motion!.kind, 'fall');
    state = play(40);
    assert.equal(state.p.motion!.kind, 'ground');
    assert.ok(Math.abs(state.p.motion!.height - floor) < 0.02);
    state = play(1, { ...toward(first), acts: ['jump'] });
    land(0);

    for (let i = 1; i < pads.length; i++) {
      const from = pads[i - 1]!;
      const runUp = { ...toward(pads[i]!), sprint: true };
      if (state.p.stam < 30) state = play(120);
      const margin = () =>
        Math.min(from.w / 2 - Math.abs(state.p.x - from.x), from.d / 2 - Math.abs(state.p.z - from.z));
      for (let j = 0; j < 50 && margin() > 0.3; j++) state = play(1, runUp);
      assert.ok(margin() >= 0 && margin() <= 0.3, 'takeoff at pad ' + (i - 1));
      assert.equal(state.p.motion!.kind, 'ground');
      state = play(1, { ...runUp, acts: ['jump'] });
      land(i);
    }
    if (level > 0) {
      // Walk off the summit using only the directions out. The first pad
      // may be directly below the route back to the squad.
      const until = state.t + 12;
      let dropped = false;
      while (distance(state.p, room) > 1.2 && state.t < until) {
        const way = route(state.p, room, state.expedition!);
        const turn = way.find(([x, z]) => Math.hypot(state.p.x - x, state.p.z - z) > 0.2);
        assert.ok(turn);
        state = play(4, { ...toward({ x: turn[0], z: turn[1] }), sprint: true });
        if (state.p.motion!.kind === 'fall') dropped = true;
      }
      assert.ok(dropped && distance(state.p, room) <= 1.2);
      assert.equal(state.p.motion!.kind, 'ground');
      assert.ok(Math.abs(state.p.motion!.height - floor) < 0.02);
    }
  });
}
