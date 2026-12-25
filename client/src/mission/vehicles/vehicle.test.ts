import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { VehicleState } from '../../rules/vehicles.ts';
import type { G, Model, Point } from '../render/g.ts';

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

/** Which way each wheel's top points, by the mesh it is. */
function tops(car: Partial<VehicleState>) {
  const drawn = new Map<Model, Point>();
  const g = new Proxy({ cam: { x: 0, y: 2, z: 0, yaw: 0, pitch: 0 } } as Record<string, unknown>, {
    get: (own, key) =>
      own[key as string] ?? (key === 'model' ? (mesh: Model, _x: Point, up: Point) => drawn.set(mesh, up) : () => {}),
  });
  drawVehicle(g as unknown as G, { ...parked, ...car }, 1, true, () => 0);
  const { fl, fr, rl, rr } = motors.panther;
  return [fl, fr, rl, rr].map((wheel) => drawn.get(wheel as Model)!);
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
