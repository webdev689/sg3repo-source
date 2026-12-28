// The operations build exercises the actual survey door, with a short measured course and no GPU.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Bytes } from '../../client/src/mission/operations/missionGround.ts';
import { controller, motionOf, type MotionInput } from './movement.ts';

const mission = new WebAssembly.Module(
  readFileSync(
    process.env['STARGRIM_SURVEY_WASM'] ??
      new URL('../../target/operations/wasm32-unknown-unknown/release/mission_wasm.wasm', import.meta.url),
  ),
);
const at = { x: 0, z: 0 },
  look = { yaw: 0, pitch: 0 },
  idle: MotionInput = { x: 0, z: 0, dt: 1 / 60, sprint: false, brake: false, actions: [] };
type Wall = [x: number, y: number, z: number, w: number, h: number, d: number];
function course(walls: Wall[] = []) {
  const bytes = new Bytes(),
    side = 81;
  bytes.whole(2).metres(-80, -80, 2).whole(side, side);
  for (let i = 0; i < side * side; i++) bytes.centimetres(3);
  for (let i = 0; i < side * side; i++) bytes.byte(2);
  bytes.whole(4);
  for (let i = 0; i < 4; i++) bytes.turn((i * Math.PI) / 2).metres(79);
  bytes.whole(walls.length);
  for (const wall of walls)
    bytes
      .whole(0)
      .metres(...wall)
      .turn(0);
  bytes.whole(0);
  return bytes.done();
}

function runner(walls: Wall[] = []) {
  const rules = controller(new WebAssembly.Instance(mission, {}));
  rules.ground(course(walls), at, true);
  let direction = look;
  const step = (held: Partial<MotionInput> = {}, ticks = 1) => {
    const input = { ...idle, ...held };
    let state = rules.advance(direction, input, false, true);
    direction = state.p;
    for (let i = 1; i < ticks; i++) {
      state = rules.advance(direction, { ...input, actions: [] }, false, true);
      direction = state.p;
    }
    return state;
  };
  return { rules, step };
}

test('the survey preserves a jump across a terrain update, then lands at standing eye height', () => {
  const { rules, step } = runner();
  const up = step({ actions: ['jump'] }, 14);
  assert.equal(up.p.motion.kind, 'jump');
  assert.ok(up.p.y > 4.9);
  rules.ground(course(), at, false);
  const next = step();
  assert.equal(next.p.motion.tick, up.p.motion.tick + 1);
  const down = step({}, 100);
  assert.equal(down.p.motion.kind, 'ground');
  assert.ok(Math.abs(down.p.y - 4.61) < 1e-6);
});

test('a jump between ticks and a diagonal sprint cover the same ground at different draw rates', () => {
  const atRate = (hz: number) => runner().step({ dt: 1 / hz, x: 1, z: 1, sprint: true, actions: ['jump'] }, hz / 4);
  const base = atRate(60);
  assert.equal(base.p.motion.kind, 'jump');
  assert.deepEqual(atRate(120), base);
  assert.deepEqual(atRate(20), base);
});

test('sprinting consumes stamina and the same crouch input slides at pace, ducks at rest', () => {
  const { step } = runner();
  const sprint = { z: 1, sprint: true };
  const running = step(sprint, 45);
  assert.ok(running.sprint && running.stamina < 1);
  assert.ok(Math.abs(motionOf(running).speed - 6.25) < 0.01);
  const slide = step({ ...sprint, actions: ['slide'] }, 5);
  assert.equal(slide.p.motion.kind, 'slide');
  assert.ok(slide.p.motion.low);
  assert.equal(step(sprint, 80).p.motion.kind, 'ground');
  step({}, 42);
  assert.ok(step({ actions: ['slide'] }, 10).p.motion.low);
});

test('a low lip grants a mantle, a taller one a climb, and a high wall blocks the soldier', () => {
  for (const [height, kind] of [
    [1, 'mantle'],
    [1.7, 'climb'],
  ] as const) {
    const { step } = runner([[0, 3 + height / 2, -2.6, 6, height, 4]]);
    const top = step({ z: 1, actions: ['jump'] });
    assert.equal(top.p.motion.kind, kind);
    assert.ok(step({}, 75).p.motion.height > 3.9);
  }
  const { rules, step } = runner([[0, 7, -3, 8, 8, 0.5]]);
  const stop = step({ z: 1 }, 90);
  assert.ok(stop.p.z > -3 && stop.p.z < -2);
  rules.ground(course(), at, false);
  assert.ok(step({ z: 1 }, 60).p.z < -5);
});

test('the Panther uses its gearbox, brakes, seat and actual chassis contacts without moving the parked hull', () => {
  const { rules, step } = runner([[0, 5, -29, 60, 4, 1]]);
  assert.ok(rules.call(at, 0));
  const rolling = step({ z: 1 }, 90);
  const car = rolling.vehicles![0]!;
  assert.ok(rolling.driving && car.speed > 7 && car.gear >= 2);
  assert.ok(car.roam?.crew === 1 && car.roam.springs.length === 4);
  const against = step({ z: 1 }, 180).vehicles![0]!;
  assert.ok(against.z > -29 && against.z < -24);
  step({ brake: true }, 120);
  const parked = step({ actions: ['vehicle'] });
  assert.ok(!parked.driving && motionOf(parked).near);
  assert.ok(Math.hypot(parked.p.x - against.x, parked.p.z - against.z) > 1.5);
  assert.ok(step({ actions: ['vehicle'] }).driving);
  const back = step({ z: -1, x: 0.5 }, 60).vehicles![0]!;
  assert.ok(back.speed < 0 && Math.abs(back.yaw) > 0.01);
});
