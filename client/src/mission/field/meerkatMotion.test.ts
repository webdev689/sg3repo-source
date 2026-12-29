import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { VehicleState } from '../../rules/vehicles.ts';
import type { G, Model, Point } from '../render/g.ts';
import { gauge, SCALE } from './meerkatGauge.ts';
import { barrelStroke, DROOP, meerkatBelt, SHOE_PITCH, shoes } from './meerkatMotion.ts';
import { move, type Axes } from './pantherRig.ts';

// Draw through the mission entry with empty meshes in place of the art download. Each part keeps its identity.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './mastiffMetal.ts' && context.parentURL?.endsWith('/meerkatSleeve.ts')) {
      // Supply only the texture in Node. The sleeve keeps its real geometry and recoil transform.
      const source = JSON.stringify(next(specifier, context).url);
      const code = `export * from ${source}; const texture = {}; export const mastiffSkin = () => texture;`;
      return { url: 'data:text/javascript,' + encodeURIComponent(code), shortCircuit: true };
    }
    if (specifier !== './motorPool.ts' && specifier !== '../vehicles/motorPool.ts') return next(specifier, context);
    const stub = 'export const motors={meerkat:new Proxy({}, {get:(rig,key)=>rig[key]??={}})}';
    return { url: 'data:text/javascript,' + encodeURIComponent(stub), shortCircuit: true };
  },
});
const { drawVehicle } = await import('../vehicles/vehicle.ts');
const { motors } = await import('../vehicles/motorPool.ts');
const tank: VehicleState = {
  id: 1,
  frame: 'meerkat',
  side: null,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  roll: 0,
  speed: 0,
  slip: 0,
  yawRate: 0,
  throttle: 0,
  steer: 0,
  braking: 0,
  gear: 1,
  rpm: 0.14,
  skid: 0,
  hp: 200,
  full: 200,
  running: true,
  struck: null,
  wrecked: null,
  left: 0,
  right: 0,
  turret: { yaw: 0, pitch: 0, heat: 0, locked: false, wait: 0, fired: 1 },
};
const gear = {
  arms: 'cannon',
  by: 0,
  crew: 1,
  sides: [0, 0, 0, 0],
  dirt: 0,
  service: 0,
  side: 0,
  shows: 0,
  contact: 1,
  down: 1023,
  grade: [0, 0],
  rough: 0,
  traverse: 0,
  hand: false,
  tumbles: false,
  tipped: false,
  springs: gauge.stations.flatMap(() => [0, 0]),
} as const;

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} versus ${b}`);

test('two belts cross the soil in opposite directions during a pivot and only loaded shoes scrub', () => {
  const car = { ...tank, yawRate: 1, roam: gear };
  const left = meerkatBelt(car, -1);
  const right = meerkatBelt(car, 1);
  near(left.speed, gauge.track * SCALE);
  near(right.speed, -left.speed);
  assert.ok(left.scrub > 0 && left.scrub === right.scrub);
  const banked = {
    ...car,
    roam: { ...gear, down: 0b0101010101, contact: 0.5, springs: gauge.stations.flatMap(() => [0.08, -DROOP]) },
  };
  assert.ok(meerkatBelt(banked, -1).load > left.load);
  assert.equal(meerkatBelt(banked, 1).load, 0);
  assert.equal(meerkatBelt(banked, 1).scrub, 0);
  assert.equal(meerkatBelt({ ...car, roam: { ...gear, contact: 0 } }, -1).load, 0);
  assert.equal(meerkatBelt({ ...car, roam: { ...gear, tumbles: true } }, 1).scrub, 0);
});

test('the shoes turn to the slope between adjacent road wheels, without moving the upper rollers', () => {
  const far = -6.13;
  const rest = shoes(far);
  const lifts = [0.06, -0.06, 0, 0, 0];
  const belt = shoes(far, lifts);
  const next = shoes(far + SHOE_PITCH / SCALE, lifts);
  let sloping = 0;
  for (const [i, [f, y, angle]] of belt.entries()) {
    const [x, up] = rest[i]!;
    near(x, f);
    near(next[i]![1], y);
    if (up > gauge.hub + 0.22) near(y, up);
    if (up > 0.03 || f < gauge.stations[1] || f > gauge.stations[0]) continue;
    near(Math.tan(angle), 0.12 / (gauge.stations[0] - gauge.stations[1]));
    near(y, up - 0.06 + Math.tan(angle) * (f - gauge.stations[1]));
    sloping++;
  }
  assert.ok(sloping >= 4);
});

function draw(car: VehicleState, t: number, floor = (_x: number, _z: number) => 0) {
  const contacts: Point[] = [];
  const pins: Point[] = [];
  const wheels: Point[] = [];
  const own: Record<string | symbol, unknown> = {
    cam: { x: 0, y: 3, z: 8, yaw: 0, pitch: 0 },
    contact(x: number, y: number, z: number) {
      contacts.push([x, y, z]);
    },
    model(mesh: Model, x: Point, y: Point, z: Point, where: Point) {
      const rig = motors.meerkat;
      const arm = mesh === rig.armL || mesh === rig.armR;
      if (!arm && mesh !== rig.wheelL && mesh !== rig.wheelR) return;
      const axes: Axes = [x, y, z];
      const track = mesh === rig.armL || mesh === rig.wheelL ? -gauge.track : gauge.track;
      (arm ? pins : wheels).push(move(axes, [track, gauge.hub, 0], where));
    },
  };
  const g = new Proxy(own, { get: (o, key) => o[key] ?? (() => {}) }) as unknown as G;
  return { ...drawVehicle(g, car, t, false, floor), contacts, pins, wheels };
}

test('the ten road wheels follow their own stops and only supported ones cast contact shadows', () => {
  const springs = gauge.stations.flatMap((_, i) => [i % 2 ? -DROOP : 0.13, 0]);
  const car = { ...tank, roam: { ...gear, springs, contact: 0.2, down: 0b1000000001 } };
  const { pins, contacts } = draw(car, 0, () => {
    throw new Error('free driving must use the actual wheel heights');
  });
  assert.equal(contacts.length, 2);
  near(contacts[0]![1], 0.13 + 0.01 * SCALE);
  near(contacts[0]![2], -gauge.stations[0] * SCALE);
  near(contacts[1]![2], gauge.stations[0] * SCALE);
  assert.equal(pins.length, 10);
  for (const [i, [x, y, z]] of pins.entries()) {
    const side = i < gauge.stations.length ? 0 : 1;
    const row = i % gauge.stations.length;
    near(x, (side ? 1 : -1) * gauge.track * SCALE);
    near(y, gauge.hub * SCALE + springs[2 * row + side]!);
    near(z, -gauge.stations[row]! * SCALE);
  }
  assert.equal(draw({ ...tank, roam: { ...gear, contact: 0, down: 0 } }, 0).contacts.length, 0);
  const chase = draw(tank, 0, (x) => (x < 0 ? 0.06 : -0.5));
  assert.equal(chase.contacts.length, 5);
  near(chase.pins[0]![1], gauge.hub * SCALE + 0.06);
});

test('wheel centres stay on the arm pins under compression, reverse travel and hull rotation', () => {
  const springs = gauge.stations.flatMap((_, i) => (i % 2 ? [-DROOP, 0.13] : [0.13, -DROOP]));
  for (const far of [0, 0.34, Math.PI * (gauge.wheel + gauge.belt / 2) * SCALE, -3.45]) {
    const { pins, wheels } = draw(
      {
        ...tank,
        yaw: 1.13,
        pitch: -0.22,
        roll: 0.17,
        left: far,
        right: -far,
        roam: { ...gear, springs },
      },
      0,
    );
    assert.equal(wheels.length, 10);
    for (const [i, wheel] of wheels.entries())
      for (const [axis, value] of wheel.entries()) near(value, pins[i]![axis]!);
  }
  const chase = draw({ ...tank, left: 0.52, right: -0.31 }, 0, (x) => (x < 0 ? 0.06 : -0.5));
  for (const [i, wheel] of chase.wheels.entries())
    for (const [axis, value] of wheel.entries()) near(value, chase.pins[i]![axis]!);
});

test('a Meerkat falls back to its cannon for both the barrel and recoil if the mount belongs to another hull', () => {
  for (const t of [0.95, 1.05, 1.32]) {
    const cannon = draw({ ...tank, arms: 'cannon' }, t);
    assert.deepEqual(draw({ ...tank, arms: 'machine' }, t).muzzle, cannon.muzzle);
    assert.deepEqual(
      draw({ ...tank, arms: 'machine', roam: { ...gear, arms: 'auto' } }, t).muzzle,
      draw({ ...tank, arms: 'auto', roam: { ...gear, arms: 'auto' } }, t).muzzle,
    );
  }
});

test('a shot takes up the buffer, then the barrel and flash point return together on the original aim axis', () => {
  for (const [arms, stroke, time] of [
    ['auto', 0.085, 0.11],
    ['cannon', 0.3, 0.85],
    ['launcher', 0.12, 0.15],
  ] as const) {
    const car = {
      ...tank,
      pitch: 0.12,
      roll: 0.08,
      turret: { ...tank.turret, yaw: -0.68, pitch: 0.22 },
      roam: { ...gear, arms },
    };
    const back = Math.min(0.05, time / 3);
    const before = draw(car, 0.95),
      fired = draw(car, 1),
      thrown = draw(car, 1 + back),
      settled = draw(car, 1 + back + time);
    assert.deepEqual(before.muzzle, fired.muzzle);
    assert.deepEqual(thrown.gun, fired.gun);
    assert.deepEqual(settled.muzzle, fired.muzzle);
    for (const [i, end] of thrown.muzzle.entries()) near(end, fired.muzzle[i]! + stroke * fired.gun[2][i]!);
    assert.ok(barrelStroke(back / 2, time) > 0.5);
    assert.ok(barrelStroke(back + time * 0.5, time) > 0.5);
    assert.equal(barrelStroke(back + time, time), 0);
  }
});
