import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { MissionInput } from '../rules/input.ts';
import { contractOf } from '../mission/operations/shiftContract.ts';
import { directions } from '../mission/operations/expeditionPath.ts';
import { distance } from '../mission/operations/land.ts';
import { length } from '../mission/operations/ways.ts';
import { flight, OPTIONS, squad } from './deploymentForTests.ts';
const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));

// Send the same sticks, heading and hold as a player. No teleporting or opening a gate in the fixture.
// Visit every district, climb and descend four floors, enter the wide mine, then
// take a long return from the recorder to the freight latch at each site.
for (const seed of [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 17, 19, 20, 21, 28, 29, 30, 193, 209, 198, 109, 110, 111, 112, 115, 117,
  119, 120, 113, 116, 118, 122, 123,
]) {
  test('Expedition ' + seed + ' can be walked from the pad to the recorder and all the way home', () => {
    const { mission, rules } = flight(module, '?operation=expedition&seed=' + seed + '&level=0', undefined, [
      ...squad,
      squad[0]!,
    ]);
    const { run } = mission.land(OPTIONS);
    assert.equal(run.squad!.mates.length, 3);
    const plan = mission.field.shift!;
    const route = directions(plan);
    function play(ticks: number, input: MissionInput = {}) {
      for (let i = 0; i < ticks; i++) rules.tick(input);
      rules.events();
      return rules.state()!;
    }
    let state = play(60);
    function use(goal: 'panel' | 'relay' | 'roll' | 'release' | 'box' | 'exit' | 'site') {
      const target =
        goal === 'site'
          ? state.expedition!.contract!.objective
          : goal === 'panel'
            ? state.expedition!.incident!.panel!
            : plan[goal];
      const metres = length(state.p, route(state.p, target, state.expedition!));
      // A shutter can close after a runner starts. Seed 193 sends the squad back
      // through freight mid-leg. Budget for the replacement route only on closure.
      const stop = state.t + 140;
      let intake = state.expedition!.incident?.intake;
      let deadline = Math.min(stop, state.t + 18 + metres / 4.5);
      while (!state.dead && !state.expedition!.outcome && distance(state.p, target) > 1.4 && state.t < deadline) {
        const way = route(state.p, target, state.expedition!);
        assert.ok(way.length, goal);
        const open = state.expedition!.incident?.intake;
        if (intake && !open) deadline = Math.min(stop, state.t + 18 + length(state.p, way) / 4.5);
        intake = open;
        const [x, z] = way.find(([x, z]) => Math.hypot(state.p.x - x, state.p.z - z) > 1.3) ?? way.at(-1)!;
        state = play(6, { look: [Math.atan2(x - state.p.x, state.p.z - z), 0], z: 1, sprint: true });
      }
      assert.ok(distance(state.p, target) < 2.4, goal);
      play(15);
      state = play(200, { interact: true });
    }
    if (contractOf(seed)) {
      assert.equal(state.expedition!.contract?.kind, contractOf(seed));
      for (let i = 0; i < 6 && !state.expedition!.contract.completed; i++) {
        const current = state.expedition!.contract;
        if (current.action === 3) {
          // Follow the suspended load with the same movement controls. It stops
          // at either end if every soldier moves away.
          for (let j = 0; j < 140 && state.expedition!.contract?.action === 3; j++) {
            const target = state.expedition!.contract.objective;
            const gap = distance(state.p, target);
            state = play(6, {
              look: [Math.atan2(target.x - state.p.x, state.p.z - target.z), 0],
              z: gap > 1.3 ? 1 : 0,
            });
          }
        } else use('site');
        assert.ok(state.expedition!.contract.phase > current.phase, 'order ' + current.action);
      }
      assert.equal(state.expedition!.exit.phase, 'ready');
      assert.equal(state.expedition!.contract.completed, true);
      assert.equal(state.expedition!.opened, false);
      if (seed === 119) {
        assert.equal(state.expedition!.contract.depth, 1);
      }
      use('box');
      assert.equal(state.expedition!.opened, true);
      if (!state.expedition!.shortcut) use('release');
      assert.equal(state.expedition!.shortcut, true);
      use('exit');
      assert.equal(play(60 * 52).expedition!.outcome, 'out');
      return;
    }
    const job = state.expedition!.incident!.job;
    const isolate = job === 1 || job === 2 || seed === 4 || seed === 29;
    if (isolate) {
      use('panel');
      assert.ok(state.expedition!.incident!.isolated);
    }
    function charge() {
      use('relay');
      state = play(60 * 14);
      assert.equal(state.expedition!.powered, true);
    }
    if (job !== 1) charge();
    else assert.ok(state.expedition!.shortcut && !state.expedition!.powered);
    use('roll');
    assert.equal(state.expedition!.recovered, true);
    if (job === 1 || job === 3) assert.equal(state.expedition!.exit.phase, 'locked');
    assert.equal(state.expedition!.opened, false);
    use('box');
    assert.equal(state.expedition!.opened, true);
    if (job === 1) charge();
    if (job === 3) use(seed === 29 ? 'relay' : 'release');
    assert.equal(state.expedition!.exit.phase, 'ready');
    if (!isolate) {
      assert.ok(state.expedition!.incident!.spent);
      assert.ok(state.expedition!.shortcut);
      if (seed === 1) assert.equal(state.expedition!.incident!.intake, false);
    }
    if (!state.expedition!.shortcut) use('release');
    assert.equal(state.expedition!.shortcut, true);
    use('exit');
    assert.equal(play(60 * 52).expedition!.outcome, 'out');
  });
}
