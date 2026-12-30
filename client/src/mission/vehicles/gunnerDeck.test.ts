import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { VehicleState } from '../../rules/vehicles.ts';
import { SCALE } from '../field/meerkatGauge.ts';
import { bank, compose, move, tilt, type Axes, type PantherRig } from '../field/pantherRig.ts';
import { dot, mul, sub } from '../ordnance/kit.ts';
import type { Model, Point } from '../render/g.ts';
import { basis } from '../render/geometry.ts';
import { gunnerDeck } from './gunnerDeck.ts';
import { mountPanther } from './pantherMount.ts';

test('roof sights use the sprung weapon joint without testing tyre contacts or placing the exterior', () => {
  const a = {
    x: 1,
    y: 4,
    z: 19,
    yaw: -2,
    pitch: 0.31,
    roll: -0.29,
    gunYaw: 1.2,
    gunPitch: -0.11,
    sag: 0,
    loose: false,
    tint: [1, 1, 1] as Point,
    down: 15,
  };
  const unused = () => assert.fail('the gunner does not need the running gear');
  const rig = {} as PantherRig;
  const shot = mountPanther(undefined, rig, a, unused, unused);
  let probes = 0;
  const outside = mountPanther(
    { model() {}, quad() {} },
    rig,
    a,
    () => ({ x: 1, z: 19, steer: 0, travel: 1, lift: 0 }),
    () => {
      probes++;
      return 0;
    },
  );
  assert.ok(probes > 0);
  for (const key of ['base', 'body', 'joint', 'gun'] as const) assert.deepEqual(shot[key], outside[key]);
});

// A triangle may cover the reticle even when all three of its vertices miss the dot.
test('the sprung guard keeps the centre ray clear of lifting eyes at the suspension limits', () => {
  const hull = { vertices: new Float32Array(0), texture: {} } as Model;
  for (const [frame, height, size] of [
    ['panther', 2.679, 1],
    ['meerkat', 3.56, SCALE],
  ] as const) {
    for (const [grade, bankAngle, yaw, pitch] of [
      [0.5, 0.36, 1.1 * Math.PI, -0.52],
      [0.45, 0.49, 1.5 * Math.PI, -0.32],
      [0.72, -0.49, 0.45, -0.72],
      [-0.72, 0.49, -0.8, 0.3],
    ] as const) {
      const [r, u, b] = compose(tilt(grade), bank(bankAngle));
      const body: Axes = [mul(r, size), mul(u, size), mul(b, size)];
      const cam = { x: 0, y: height, z: 0, yaw, pitch, fov: 1.09 };
      const { R, U, F } = basis(cam);
      let triangles = 0;
      const check = (mesh: Model, x: Point, y: Point, z: Point, at: Point) => {
        const v = mesh.vertices;
        const eye: Point = [cam.x, cam.y, cam.z];
        const point = (i: number): Point => {
          const p = sub(move([x, y, z], [v[i]!, v[i + 1]!, v[i + 2]!], at), eye);
          return [dot(R, p), dot(U, p), dot(F, p)];
        };
        const area = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
        for (let i = 0; i < v.length; i += 24) {
          triangles++;
          const a = point(i),
            b = point(i + 8),
            c = point(i + 16);
          const u = area(b, c),
            t = area(c, a),
            w = area(a, b);
          if (Math.min(u, t, w) < 0 && Math.max(u, t, w) > 0) continue;
          const total = u + t + w;
          if (Math.abs(total) < 1e-12) continue;
          const depth = (a[2] * u + b[2] * t + c[2] * w) / total;
          assert.ok(depth <= 0.045, frame + ' deck crosses centre at ' + depth + ' m');
        }
      };
      gunnerDeck({ cam, model: check, quad() {} }, { frame, turret: { yaw } } as VehicleState, hull, [1, 1, 1], {
        base: [0, 0, 0],
        body,
      });
      assert.ok(triangles > 0);
    }
  }
});
