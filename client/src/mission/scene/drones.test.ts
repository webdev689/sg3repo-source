import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DroneState } from '../../rules/mission.ts';
import { Paper } from '../crew/figuresForTests.ts';
import { lerpPoint } from '../field/kit.ts';
import { move } from '../field/pantherRig.ts';
import type { G, Point } from '../render/g.ts';
import { basis, modelPlanes, project, zoom } from '../render/geometry.ts';
import type { Run } from '../run.ts';
import { drawDrones } from './drones.ts';
import { orbitalLayout } from './quickOrbitals.ts';
import { delta } from './ribbon.ts';
import { edges, screenOf } from './screen.ts';

globalThis.OffscreenCanvas = Paper as unknown as typeof OffscreenCanvas;
const p = { x: 0, y: 1.61, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0 };
const med: DroneState = { x: 1.08, y: 2.16, z: -1.4, yaw: 0, kind: 'medDrone', grade: 2, remaining: 55, left: 24 };
const gun: DroneState = { ...med, kind: 'supportDrone', remaining: 7 };
const trace = { x: 4, y: 0.7, z: -12, born: 9.98 };
const close = (a: Point, b: Point) => assert.ok(Math.hypot(...delta(a, b)) < 1e-6, a.join(',') + ' / ' + b.join(','));

function view(drone?: DroneState, steady = false, remote?: DroneState, t = 10) {
  const models: Parameters<G['model']>[] = [];
  const quads: Parameters<G['quad']>[] = [];
  const rods: Parameters<G['rod']>[] = [];
  const glows: Parameters<G['glow']>[] = [];
  const lights: Parameters<G['light']>[] = [];
  const chips: Parameters<G['box']>[] = [];
  const g: Partial<G> = {
    cam: p,
    model: (...args) => models.push(args),
    quad: (...args) => quads.push(args),
    rod: (...args) => rods.push(args),
    glow: (...args) => glows.push(args),
    light: (...args) => lights.push(args),
    box: (...args) => chips.push(args),
  };
  const squad = remote ? { mates: [{ p: { ...p, x: 3, z: -6, yaw: Math.PI / 2 }, drone: remote }] } : undefined;
  drawDrones(g as G, { p, drone, squad, t } as unknown as Run, steady, modelPlanes(p, basis(p), ...zoom(768, 432)));
  return { models, quads, rods, glows, lights, chips };
}

test('The two lift fans share their mesh. Each role keeps its airframe and its payload on the live pose.', () => {
  assert.equal(view().models.length, 0);
  const both = view(med, false, { ...gun, x: 5, z: -8 });
  assert.equal(both.models.length, 8);
  const [airframe, left, right, tool, other, far, , weapon] = both.models;
  close(airframe![4], [med.x, med.y, med.z]);
  close(other![4], [5, gun.y, -8]);
  assert.equal(left![0], right![0]);
  assert.equal(left![0], far![0]);
  assert.notDeepEqual(left![1], right![1]);
  assert.notEqual(tool![0], weapon![0]);
  assert.notEqual(airframe![0], other![0]);
  const again = view({ ...med, grade: 0, x: -2 });
  assert.equal(airframe![0], again.models[0]![0]);
  assert.equal(again.rods.length, 1);
  assert.equal(both.rods.length, 6);
  for (const [model] of both.models) {
    assert.ok(model.vertices.length > 0 && model.vertices.length % 24 === 0);
    assert.ok(model.vertices.every(Number.isFinite));
    assert.equal(model.texture, airframe![0].texture);
  }
});

test('Only a confirmed transfer draws a link. It goes to the correct shoulder through a change of owner.', () => {
  assert.equal(view(med).quads.length, 0);
  const remote = { ...med, x: 2.3, z: -7, healing: true };
  const linked = view({ ...med, healing: true }, true, remote);
  assert.equal(linked.quads.length, 6);
  const end = (i: number) => lerpPoint(linked.quads[i]![2], linked.quads[i]![3], 0.5);
  close(end(1), [0.21, 1.25, 0]);
  close(end(4), [3, 1.25, -5.79]);
  const own = view(gun, true, remote);
  assert.equal(own.quads.length, 3);
  close(lerpPoint(own.quads[1]![2], own.quads[1]![3], 0.5), end(4));
  assert.equal(view({ ...med, healing: true, spent: 9.97 }).quads.length, 0);
});

test('A room shot leaves the moving barrel on its own bearing, including the last round.', () => {
  const fired = view({ ...gun, trace });
  const [, x, y, z, origin] = fired.models[3]!;
  const muzzle = move([x, y, z], [0, 0, -0.296], origin);
  const shot = fired.rods.at(-1)!;
  const target: Point = [trace.x, trace.y, trace.z];
  close(shot[0], muzzle);
  close(shot[1], lerpPoint(muzzle, target, (10 - trace.born) / 0.065));
  const final = view({ ...gun, trace, remaining: 0, spent: trace.born });
  assert.equal(final.models.length, 0);
  close(final.rods.at(-1)![0], muzzle);
  close(final.rods.at(-1)![1], shot[1]);
  assert.ok(final.chips.length > 0);
  assert.equal(view({ ...gun, trace: { ...trace, born: 7 } }).rods.length, 3);
});

test('Burnout ends on the room clock. Reduced motion keeps a steady signal and omits flying fragments.', () => {
  const spent = { ...med, remaining: 0, spent: 10 };
  const calm = view(spent, true, undefined, 10.06);
  assert.equal(calm.glows.length, 1);
  assert.equal(calm.models.length + calm.lights.length + calm.rods.length + calm.chips.length, 0);
  const normal = view(spent, false, undefined, 10.06);
  assert.ok(normal.glows.length && normal.lights.length && normal.chips.length);
  assert.deepEqual(view(spent, false, undefined, 10.5), view());
  assert.deepEqual(view({ ...gun, x: 0, y: 1.63, z: 0.24 }), view());
});

test('the field skips an unseen airframe without losing a shot or healing link crossing the view', () => {
  const behind = { ...gun, z: 3, x: 1 };
  assert.deepEqual(view(behind), view());
  const shot = view({ ...behind, trace });
  assert.equal(shot.models.length, 0);
  assert.equal(shot.rods.length, 1);
  const link = view(undefined, true, { ...med, healing: true, z: 3, x: 1 });
  assert.equal(link.models.length, 0);
  assert.equal(link.quads.length, 3);
});

test('At the shoulder the whole rig is in plain view on a phone, tablet, monitor and wide display.', () => {
  const lens = basis(p);
  for (const drone of [med, gun]) {
    const { models } = view(drone);
    for (const [w, h] of [
      [844, 390],
      [1024, 768],
      [1920, 1080],
      [3440, 1440],
    ] as const) {
      // Right of the panels, under the Orbitals tab and off the reticle.
      const e = edges(screenOf({ width: w, height: h, ratio: 1 }));
      const { top, height } = orbitalLayout(e, h < 400);
      const tab = ((top + height) * h) / e.h;
      for (const [{ vertices }, x, y, z, origin] of models) {
        for (let i = 0; i < vertices.length; i += 8) {
          const at = move([x, y, z], [vertices[i]!, vertices[i + 1]!, vertices[i + 2]!], origin);
          const px = project(p, lens, ...at, w, h);
          assert.ok(px.x > w * 0.63 && px.x < w && px.y > tab && px.y < h * 0.49, `${w}x${h}: ${px.x}, ${px.y}`);
        }
      }
    }
  }
});
