import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { MissionInput } from '../rules/input.ts';
import { directions } from '../mission/operations/expeditionPath.ts';
import { distance } from '../mission/operations/land.ts';
import { flight, OPTIONS, squad } from './deploymentForTests.ts';
const module = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));

// Send the same sticks, heading and hold as a player. No teleporting or opening a gate in the fixture.
// The first nine visit every district. Then climb and descend four floors and enter the wide mine.
for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 14, 17]) {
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
    function use(goal: 'relay' | 'roll' | 'release' | 'box' | 'exit') {
      const target = plan[goal],
        deadline = state.t + 65;
      while (!state.dead && !state.expedition!.outcome && distance(state.p, target) > 1.4 && state.t < deadline) {
        const way = route(state.p, target, state.expedition!);
        assert.ok(way.length, goal);
        const [x, z] = way.find(([x, z]) => Math.hypot(state.p.x - x, state.p.z - z) > 1.3) ?? way.at(-1)!;
        state = play(6, { look: [Math.atan2(x - state.p.x, state.p.z - z), 0], z: 1, sprint: true });
      }
      assert.ok(distance(state.p, target) < 2.4, goal);
      play(15);
      state = play(200, { interact: true });
    }
    use('relay');
    assert.ok(play(60 * 14).expedition!.powered);
    state = play(1);
    use('roll');
    assert.equal(state.expedition!.exit.phase, 'ready');
    assert.equal(state.expedition!.opened, false);
    use('box');
    assert.equal(state.expedition!.opened, true);
    use('release');
    assert.equal(state.expedition!.shortcut, true);
    use('exit');
    assert.equal(play(60 * 52).expedition!.outcome, 'out');
  });
}
