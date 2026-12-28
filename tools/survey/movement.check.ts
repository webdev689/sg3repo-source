// The operations build exercises the actual survey door, with a short measured course and no GPU.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Bytes } from '../../client/src/mission/operations/missionGround.ts';
import type { Region } from '../../client/src/mission/operations/regions.ts';
import { FieldWear } from '../../client/src/mission/operations/fieldDamage.ts';
import { walkGround } from './walkGround.ts';
import { controller, motionOf, traction, type MotionInput } from './movement.ts';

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

test('a Panther braking on glaze takes longer to stop, independent of picture rate', () => {
  function braking(hz: number, ice: boolean) {
    const { rules, step } = runner();
    assert.ok(rules.call(at, 0));
    let state = step({ z: 1 }, 90);
    const start = state.vehicles![0]!.z;
    for (let i = 0; i < hz / 2; i++)
      state = rules.advance(state.p, { ...idle, dt: 1 / hz, brake: true }, false, true, ice);
    return start - state.vehicles![0]!.z;
  }
  const slick = braking(60, true);
  assert.ok(slick > braking(60, false) + 0.3);
  assert.ok(Math.abs(slick - braking(20, true)) < 1e-6);
  assert.ok(Math.abs(slick - braking(120, true)) < 1e-6);
});

function level() {
  return {
    radius: 128,
    height: () => 3,
    bed: () => 3,
    roadDistance: () => 0,
    roads: [],
    trails: [],
    landmarks: [],
  } as unknown as Region;
}

test('a bridge over the freight cutting carries a soldier and leaves the bed walkable beneath it', () => {
  const sunk = (x: number) => Math.abs(x) < 12;
  const region = {
    ...level(),
    height: (_x: number, z: number) => (Math.abs(z + 8) <= 4 ? 10.5 : 3),
    landmarks: [{ city: { sunk } }],
  } as unknown as Region;
  const damage = new FieldWear(region, [
    { id: 'span', kind: 'deck', x: 0, y: 9.9, z: -8, w: 24, h: 1.2, d: 8, yaw: 0, paint: 0 },
  ]);
  const { land } = walkGround(region, damage, [], at);
  const { rules, step } = runner();
  rules.ground(land, { x: 0, z: -8 }, true);
  assert.equal(step().p.motion.height, 10.5);
  rules.ground(land, at, true);
  const under = step({ z: 1 }, 125);
  assert.ok(under.p.z < -4 && under.p.z > -12);
  assert.equal(under.p.motion.height, 3);
  rules.ground(walkGround(region, damage, [], under.p).land, under.p, false);
  const past = step({ z: 1 }, 140);
  assert.ok(past.p.z < -12);
  assert.equal(past.p.motion.height, 3);
});

test('a rising ford closes real terrain contacts, then lets the same surveyor cross on the ebb', () => {
  const region = level();
  const damage = new FieldWear(region, []);
  const pool = { road: 0, x: 0, z: -15, bed: 3, ux: 0, uz: 1, rise: 0.74, closed: true };
  const { rules, step } = runner();
  rules.ground(walkGround(region, damage, [], at, pool).land, at, false);
  const bank = step({ z: 1 }, 230);
  assert.ok(bank.p.z < -6 && bank.p.z > -12, String(bank.p.z));
  rules.ground(walkGround(region, damage, [], at).land, at, false);
  const past = step({ z: 1 }, 250);
  assert.ok(past.p.z < -21, String(past.p.z));
  assert.ok(past.t > bank.t);
});

test('yielding mud takes speed from boots and Panther wheels through mission controls', () => {
  function travel(driving: boolean, mud: boolean) {
    const { rules, step } = runner();
    if (driving) assert.ok(rules.call(at, 0));
    const move = { ...idle, z: 1 };
    const bog = { surface: 'mud' as const, slip: 0.61, inundation: 0 };
    const state = step(mud ? traction(move, bog, driving) : move, 90);
    return -motionOf(state).z;
  }
  for (const seat of [true, false]) {
    const smooth = travel(seat, false),
      bog = travel(seat, true);
    assert.ok(bog > 1 && bog < smooth - 0.35, JSON.stringify({ seat, bog, smooth }));
  }
});
