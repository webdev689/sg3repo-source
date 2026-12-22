import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Particle, Trace } from '../run.ts';
import { basis, project } from '../render/geometry.ts';
import { flashGrade, lightCel } from './ignition.ts';
import { guns } from './guns.ts';
import {
  ignition,
  impulse,
  ironView,
  kickOf,
  noteShot,
  recoilLens,
  recoilPixels,
  shotClock,
  shotsFor,
} from './kick.ts';

const p = { x: 0, y: 1.61, z: 0, yaw: 0 };
const fx: Particle[] = [];
const shot = (born: number, kind: Trace['kind'] = 'Crimson'): Trace => ({
  born,
  kind,
  organic: true,
  beam: false,
  impact: true,
  x: 0,
  y: 1,
  z: -10,
});
const first = shot(0);
noteShot([], fx, { t: 0, p, trace: first }, false);

test('the shot peaks near 40 ms, settles, and leaves a lighter kick at the sights', () => {
  const log = shotsFor(fx);
  const high = kickOf(log, 0.04, 0);
  const sight = kickOf(log, 0.04, 1);
  assert.ok(high.pitch > 0.023 && high.pitch < 0.029);
  assert.ok(high.yaw > 0);
  assert.equal(sight.pitch, high.pitch * 0.6);
  assert.equal(sight.yaw, high.yaw * 0.6);
  assert.ok(kickOf(log, 0.2, 0).pitch < 0.0026);
  assert.equal(kickOf(log, 0.9, 0).pitch, 0);
  assert.equal(kickOf(log, 0, 0).bloom, 3);
  assert.equal(kickOf(log, 0.12, 0).bloom, 3 * Math.exp(-1));
  assert.deepEqual(impulse({ gun: 'Crimson', action: 'fire', aim: 0, steady: true }, 1.04, log, 0.04), {
    pitch: 0,
    yaw: 0,
  });
});

test('single shots keep the original hip and aimed camera transfer', () => {
  const log = shotsFor(fx);
  const eye = (gun: string, aim: number) => impulse({ gun, action: 'idle', aim, steady: false }, 1.04, log, 0.04);
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-12;
  for (const aim of [0, 1]) {
    const kick = kickOf(log, 0.04, aim);
    assert.ok(kick.pitch > 0);
    assert.ok(near(eye('Crimson', aim).pitch, 0.85 * kick.pitch));
    assert.ok(near(eye('Crimson', aim).yaw, 0.85 * kick.yaw));
  }
});

test('only an actual new shot can kick, including on a rotary burst or a paused frame', () => {
  const a: Particle[] = [],
    b: Particle[] = [];
  noteShot([], a, { p, t: 0, trace: shot(0, 'Gatling') }, false);
  noteShot(a, b, { p, t: 0.133, trace: shot(0.133, 'Gatling') }, false);
  noteShot(b, b, { p, t: 0.133, trace: shot(0.133, 'Gatling') }, false);
  assert.equal(shotsFor(b).length, 2);
  assert.ok(kickOf(shotsFor(b), 0.133, 0).bloom > 3);
  noteShot(b, b, { p, t: 0.4, trace: null }, true);
  assert.equal(shotsFor(b).length, 0);
});

test('fluid ignition is delayed until its authored release, and only opaque weapon texels take light', () => {
  const c: Particle[] = [];
  noteShot([], c, { p, t: 0, trace: shot(0, 'Jovian') }, false);
  assert.equal(kickOf(shotsFor(c), 0.023, 1).bloom, 0);
  assert.equal(kickOf(shotsFor(c), 0.024, 1).bloom, 3);
  assert.deepEqual([0, 1 / 60, 2 / 60].map(flashGrade), [2, 1, 0]);
  const a = Uint8ClampedArray.from([47, 50, 56, 0, 47, 50, 56, 255]);
  lightCel(a, 'Jovian', 2);
  assert.deepEqual([...a.subarray(0, 4)], [47, 50, 56, 0]);
  assert.ok(a[4]! > 47 && a[7] === 255);
});

test('both R5 first-person starters fire at their visible flash while the shoulder keeps its lead', () => {
  for (const kind of ['Jovian', 'Saturnian'] as const) {
    const particles: Particle[] = [];
    noteShot([], particles, { p, t: 0, trace: shot(0, kind) }, false);
    const shots = shotsFor(particles);
    assert.equal(ignition(shots[0]!, true), 0);
    assert.ok(ignition(shots[0]!, false) > 0);
    assert.equal(kickOf(shots, 0, 0, true).bloom, 3);
    assert.equal(kickOf(shots, 0, 0, false).bloom, 0);
    assert.deepEqual(recoilPixels({ aim: 0, steady: true }, shots, 0.04), { x: 0, y: 0 });
  }
});

test('every field lens projects the same pixel kick through irons and magnified sights', () => {
  for (const pitch of [-1.28, -0.74, 0, 0.4, 1.26]) {
    for (const fov of [1.04, 0.73, 2 * Math.atan(Math.tan(0.365) / 2.25)]) {
      const eye = { ...p, yaw: 1.3, pitch, fov };
      const [x, y, z] = basis(eye).F;
      const lens = recoilLens(pitch, fov, { x: 3, y: 12 });
      const camera = { ...eye, yaw: eye.yaw + lens.yaw, pitch: lens.pitch };
      for (const [width, height] of [
        [768, 432],
        [768, 576],
        [1024, 432],
      ] as const) {
        const at = project(camera, basis(camera), eye.x + x, eye.y + y, eye.z + z, width, height);
        assert.ok(Math.abs(at.x - width / 2 - 3) < 1e-8);
        assert.ok(Math.abs(at.y - height / 2 - 12) < 1e-8);
      }
    }
  }
  for (const pitch of [-Math.PI / 2, Math.PI / 2]) {
    const view = recoilLens(pitch, 1.04, { x: 7, y: 14 });
    assert.ok(Number.isFinite(view.yaw) && Number.isFinite(view.pitch));
  }
});

test('a rotary shot samples the appropriate barrel and never reuses another barrel’s event clock', () => {
  guns['Gatling']!.clips['AimFire'] = {
    columns: 8,
    ms: Array<number>(40).fill(40),
    durationMs: 1600,
    loop: false,
    events: Array.from({ length: 9 }, (_, i) => ({ frame: 6 + i * 3, atMs: 240 + i * 120, id: 'fire' })),
    sceneOffset: Array.from({ length: 40 }, (_, i) => [i, 0]),
  };
  for (let i = 0; i < 9; i++) {
    const s = { gun: 'Gatling', action: 'fire', aim: 1, age: 0.05, ammo: 71 - i };
    const at = shotClock(s)!;
    assert.ok(Math.abs(at.elapsed - 0.05) < 1e-8);
    assert.equal(at.cel, 7 + 3 * i);
    assert.equal(at.offset?.[0], at.cel);
    assert.equal(shotClock({ ...s, age: 0.12 }), undefined);
  }
});

test('iron sights stay on the central ray with bottom coverage through tablet and wide screens', () => {
  for (const h of [432, 433, 502, 576, 768]) {
    const view = ironView(true, h, 'Dorset');
    assert.equal(view.y + 216 * view.scale, Math.round(h / 2));
    assert.ok(view.y + 432 * view.scale >= h);
    assert.equal(ironView(false, h, 'Dorset').y, h - 432);
  }
});
