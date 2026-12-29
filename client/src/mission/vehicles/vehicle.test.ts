import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { VehicleState } from '../../rules/vehicles.ts';
import type { G, Model, Point } from '../render/g.ts';
import { hubs, tyreRadius } from '../field/pantherDrive.ts';
import { move } from '../field/pantherRig.ts';
import { fallHeight } from './dropFrame.ts';
import { distantArmour } from './vehicleLod.ts';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier !== './motorPool.ts') return next(specifier, context);
    const parts = ['hull', 'turret', 'barrel', 'fl', 'fr', 'rl', 'rr'];
    const panther = JSON.stringify(Object.fromEntries(parts.map((part) => [part, { part }])));
    return { url: `data:text/javascript,export const motors={panther:${panther}}`, shortCircuit: true };
  },
});
const { drawVehicle } = await import('./vehicle.ts');
const { motors } = await import('./motorPool.ts');
const { drawFall } = await import('./rounds.ts');

const parked: VehicleState = {
  id: 1,
  frame: 'panther',
  side: null,
  x: 4,
  y: 0,
  z: -7,
  yaw: 0,
  pitch: 0,
  roll: 0,
  hp: 165,
  full: 165,
  running: false,
  speed: 0,
  left: 0,
  right: 0,
  steer: 0,
  braking: 0,
  turret: { yaw: 0, pitch: 0, heat: 0, locked: false, wait: 0, fired: null },
  struck: null,
  wrecked: null,
  roam: { arms: 'roof', springs: [0, 0, 0, 0], sides: [0, 0, 0, 0], dirt: 0, service: 0, crew: 0 },
} as unknown as VehicleState;

test('army vehicles change detail with projected scale but keep the local, close and sighted rigs intact', () => {
  const far = { ...parked, z: -120 };
  for (const [visualTier, limit] of [
    [0, 17],
    [1, 13],
    [2, 9],
  ] as const) {
    const cam = { x: parked.x, y: 2, z: 11, yaw: 0, pitch: 0, visualTier };
    let k = limit - 0.01;
    const view = { cam, project: (x: number, y: number, z: number) => ({ x, y, depth: cam.z - z, k }) };
    assert.equal(distantArmour(view, parked, undefined), false);
    assert.equal(distantArmour(view, far, far.id), false);
    assert.equal(distantArmour(view, { ...far, frame: 'mastiff' }, undefined), false);
    for (const frame of ['panther', 'meerkat'] as const) {
      const car = { ...far, frame };
      k = limit - 0.01;
      assert.equal(distantArmour(view, car, far.id + 1), true);
      k = limit * 1.1;
      assert.equal(distantArmour(view, car, undefined), true, 'a step nearer and back changes nothing');
      k = limit * 1.13;
      assert.equal(distantArmour(view, car, undefined), false);
      k = limit;
      assert.equal(distantArmour(view, car, undefined), false);
    }
  }
});

/** The actual wheel meshes' axes and the number of contact patches on the ground. */
function wheels(car: Partial<VehicleState>) {
  const drawn = new Map<Model, Point>();
  const angles = new Map<Model, number>();
  let contacts = 0;
  const own: Record<string | symbol, unknown> = {
    cam: { x: 0, y: 2, z: 0, yaw: 0, pitch: 0 },
    model: (mesh: Model, axle: Point, up: Point) => {
      drawn.set(mesh, up);
      angles.set(mesh, Math.atan2(axle[2], axle[0]));
    },
    quad: (_a: Point, _b: Point, _c: Point, _d: Point, tint: string) => {
      if (tint === '#181416') contacts++;
    },
  };
  const g = new Proxy(own, { get: (known, key) => known[key] ?? (() => {}) });
  drawVehicle(g as unknown as G, { ...parked, ...car }, 1, true, () => 0);
  const { fl, fr, rl, rr } = motors.panther;
  const parts = [fl, fr, rl, rr] as const;
  return { tops: parts.map((wheel) => drawn.get(wheel)!), turns: parts.map((wheel) => angles.get(wheel)!), contacts };
}

test("a Panther's wheels roll the way it drives", () => {
  for (const [far, ahead] of [
    [0.1, true],
    [-0.1, false],
  ] as const)
    for (const top of wheels({ left: far, right: far }).tops)
      // Its nose is to the north, where z falls.
      assert.equal(top[2] < 0, ahead, `${far} m: ${String(top)}`);
});

test('both steering knuckles follow the driveline turn radius, at speed and at full lock', () => {
  for (const steer of [-1, -0.25, 0.25, 1])
    for (const speed of [-5, 0, 12, 24]) {
      const { turns } = wheels({ steer, speed });
      const curve = Math.tan((steer * 0.48) / (1 + 0.00272 * speed * speed)) / 3.4;
      const [inside, outside] = steer > 0 ? [turns[1]!, turns[0]!] : [turns[0]!, turns[1]!];
      assert(outside * steer > 0 && Math.abs(outside) < Math.abs(inside));
      for (const i of [0, 1]) {
        const across = hubs[i]![1];
        assert.ok(Math.abs(3.4 / Math.tan(turns[i]!) + across - 1 / curve) < 1e-8);
      }
      assert.equal(Math.abs(turns[2]!) + Math.abs(turns[3]!), 0);
    }
});

test('a lifted wheel loses its contact patch before the whole Panther leaves the ground', () => {
  for (const [down, count] of [
    [15, 4],
    [7, 3],
    [6, 2],
    [0, 0],
  ] as const)
    assert.equal(wheels({ roam: { ...parked.roam!, down } }).contacts, count);
  assert.equal(wheels({}).contacts, 4);
  assert.equal(wheels({ roam: { ...parked.roam!, contact: 0 } }).contacts, 0);
  assert.equal(wheels({ roam: { ...parked.roam!, tumbles: true, down: 15 } }).contacts, 0);
});

test('the drop frame carries all four wheels until the Panther touches down', () => {
  const age = 1.6;
  const ground = 6;
  const heights: number[] = [];
  let shadows = 0;
  const own: Record<string | symbol, unknown> = {
    model(mesh: Model, x: Point, y: Point, z: Point, at: Point) {
      const wheel = hubs.find(([id]) => motors.panther[id] === mesh);
      if (wheel) heights.push(move([x, y, z], [wheel[1], tyreRadius, wheel[2]], at)[1]);
    },
    quad() {
      shadows++;
    },
  };
  const g = new Proxy(own, { get: (known, key) => known[key] ?? (() => {}) }) as unknown as G;
  drawFall(g, { frame: parked.frame, side: parked.side }, [0, ground, 0], -0.27, age, age, true, () => {
    throw new Error('the frame is still carrying the wheels');
  });
  assert.equal(heights.length, 4);
  for (const hub of heights) assert.ok(Math.abs(hub - (ground + fallHeight(age)! + tyreRadius)) < 1e-8);
  assert.equal(shadows, 0);
});

test('the roof flash and heat follow the baked barrel tip through recoil and wait for the shot', () => {
  const car = {
    ...parked,
    roll: 0.17,
    pitch: -0.1,
    yaw: 0.81,
    turret: { ...parked.turret, fired: 1, heat: 0.7, yaw: -0.42, pitch: 0.23 },
  };
  const draw = (t: number) => {
    const tips: Point[] = [];
    const hot: Point[] = [];
    const own: Record<string | symbol, unknown> = {
      model(mesh: Model, x: Point, y: Point, z: Point, at: Point) {
        if (mesh === motors.panther.barrel) tips.push(move([x, y, z], [0, 2.519, -1.693], at));
      },
      glow(x: number, y: number, z: number, _r: number, hue: string) {
        if (hue === '#ff6a2c') hot.push([x, y, z]);
      },
    };
    const g = new Proxy(own, { get: (known, key) => known[key] ?? (() => {}) }) as unknown as G;
    const { muzzle } = drawVehicle(g, car, t, true, () => 0);
    assert.equal(tips.length, 1);
    assert.equal(hot.length, 3);
    for (const [i, axis] of muzzle.entries()) {
      assert.ok(Math.abs(axis - tips[0]![i]!) < 1e-8);
      assert.ok(Math.abs(axis - hot[2]![i]!) < 1e-8);
    }
    return muzzle;
  };
  const before = draw(0.95);
  assert.deepEqual(before, draw(1.2));
  assert.notDeepEqual(before, draw(1));
  assert.notDeepEqual(before, draw(1.05));
});
