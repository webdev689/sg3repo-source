import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { VehicleState } from '../../rules/vehicles.ts';
import type { G, Model, Point } from '../render/g.ts';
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

/** Which way each wheel's top points, by the mesh it is. */
function tops(car: Partial<VehicleState>) {
  const drawn = new Map<Model, Point>();
  const own: Record<string | symbol, unknown> = {
    cam: { x: 0, y: 2, z: 0, yaw: 0, pitch: 0 },
    model: (mesh: Model, _x: Point, up: Point) => drawn.set(mesh, up),
  };
  const g = new Proxy(own, { get: (known, key) => known[key] ?? (() => {}) });
  drawVehicle(g as unknown as G, { ...parked, ...car }, 1, true, () => 0);
  const { fl, fr, rl, rr } = motors.panther;
  return [fl, fr, rl, rr].map((wheel) => drawn.get(wheel)!);
}

test("a Panther's wheels roll the way it drives", () => {
  for (const [far, ahead] of [
    [0.1, true],
    [-0.1, false],
  ] as const)
    for (const top of tops({ left: far, right: far }))
      // Its nose is to the north, where z falls.
      assert.equal(top[2] < 0, ahead, `${far} m: ${String(top)}`);
});
