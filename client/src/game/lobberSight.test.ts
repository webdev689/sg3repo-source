// The Lobber's ladder and its marks at the hip against grenades the rules themselves fly: what stands for a distance
// is level with the ground where a grenade fired there comes down.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EYE_FOV } from '../mission/render/geometry.ts';
import type { Run } from '../mission/run.ts';
import { heavyHands } from '../mission/scene/heavySight.ts';
import { broughtMission } from './deploymentForTests.ts';

const MODULE = new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/mission.wasm', import.meta.url)));
const SCREEN = { w: 1920, h: 1080 };

/** A mission on level ground, with the Lobber called down, walked to and taken. */
function armed() {
  const { mission, state } = broughtMission(MODULE, ['lobber', 'pack', 'beam', 'barrage']);
  const { yaw } = state().p;
  mission.tick({ acts: [{ call: 'lobber' }], look: [yaw, -0.9] });
  mission.tick({ acts: ['ordnance'] });
  for (let i = 0; i < 230; i++) mission.tick();
  while (!state().landed![0]!.near) mission.tick({ look: [yaw, -0.9], z: 1 });
  mission.tick({ acts: ['use'] });
  for (let i = 0; i < 60; i++) mission.tick();
  assert.equal(state().gun, 'Lobber');
  return { mission, state };
}

test('each mark of the Lobber stands where the rules bring a grenade down that far away', () => {
  const { mission, state } = armed();
  const { yaw } = state().p;
  /** How far below the middle of the view a grenade lands `far` metres away, as a slope, once the look is raised for
   *  it, and what the hands show then. */
  const landed = (far: number, aim: boolean) => {
    let [low, high] = [-0.4, 0.4];
    for (let i = 0; i < 24; i++) {
      const pitch = (low + high) / 2;
      mission.tick({ aim, look: [yaw, pitch] });
      const { p, ahead } = state();
      if (ahead && Math.hypot(ahead.x - p.x, ahead.z - p.z) < far) low = pitch;
      else high = pitch;
    }
    const { p, ahead } = state();
    const away = Math.hypot(ahead!.x - p.x, ahead!.z - p.z);
    assert.ok(Math.abs(away - far) < 0.01, `a grenade lands ${away} m away for ${far}`);
    return {
      slope: Math.tan(p.pitch + Math.atan2(p.y - ahead!.y, away)),
      hands: heavyHands(state() as unknown as Run, SCREEN)!,
    };
  };
  for (let i = 0; i < 60; i++) mission.tick({ aim: true });
  for (const [i, far] of [10, 20, 30, 40].entries()) {
    const { rungs, mark } = landed(far, true).hands.sight!;
    assert.equal(rungs[i]!.far, far);
    assert.ok(Math.abs(rungs[i]!.y - mark) < 0.1, `the ${far} m rung is ${rungs[i]!.y - mark} of a pixel out`);
  }
  for (let i = 0; i < 60; i++) mission.tick();
  for (const [i, far] of [10, 20, 30].entries()) {
    const { slope, hands } = landed(far, false);
    const out = hands.ticks![i]! - (slope * SCREEN.h) / 2 / Math.tan(EYE_FOV / 2);
    assert.ok(Math.abs(out) < 0.5, `the ${far} m mark at the hip is ${out} pixels out`);
  }
});
