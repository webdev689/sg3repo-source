import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lootColor, type FieldDrop } from '../loot.ts';
import { basis, box, face, glow, project, rgb, rod } from '../render/geometry.ts';
import type { G } from '../render/g.ts';
import { drawFieldLoot, lootPose } from './worldLoot.ts';

const sample: FieldDrop = {
  id: 27,
  kind: 'medkit',
  tier: 2,
  count: 1,
  x: 0,
  y: 0,
  z: -3,
  fromX: -0.75,
  fromZ: -4,
  born: 0,
};

test('the scatter reaches the floor and completes both rebounds before collection', () => {
  const at = (t: number) => lootPose(sample, t);
  assert.equal(at(0).x, sample.fromX);
  assert.equal(at(0).z, sample.fromZ);
  assert.ok(at(0.16).y > at(0).y);
  assert.ok(at(0.44).y > at(0.52).y && at(0.52).y > at(0.55).y);
  for (const t of [0.55, 4.7, 91]) {
    assert.equal(at(t).x, sample.x);
    assert.equal(at(t).z, sample.z);
    assert.equal(at(t).yaw, at(0.55).yaw);
    assert.ok(at(t).y > 0 && at(t).y < 0.11);
  }
  assert.equal(lootPose({ ...sample, y: -0.31 }, 4.7).y, at(4.7).y - 0.31);
});

// Feed the same vertices to the geometry routines the game submits to WebGPU.
// Avoid loading the campaign, textures, sound or art for this check.
function mesh(drop: FieldDrop, t = 2, steady = false, eyeZ = 0, floor?: (x: number, z: number) => number) {
  const cam = { x: 0, y: 1.6, z: eyeZ, yaw: 0, pitch: -0.15 };
  const m = basis(cam);
  const solid: number[] = [],
    lights: number[] = [];
  const g: Pick<G, 'sprite' | 'cam' | 'project' | 'tri' | 'quad' | 'box' | 'rod' | 'glow'> = {
    sprite() {
      assert.fail('Loot must never fall back to a sprite');
    },
    cam,
    project: (x, y, z) => project(cam, m, x, y, z),
    tri: (a, b, c, tint) => face(solid, a, b, c, null, tint),
    quad: (...a) => face(solid, ...a),
    box: (...a) => box(solid, ...a),
    rod: (...a) => rod(solid, ...a),
    glow: (...a) => glow(lights, m, ...a),
  };
  drawFieldLoot(g as G, [drop], t, steady, floor);
  return { solid, lights };
}
test('bags, dressings and cases stay on the ground at all detail levels', () => {
  for (const kind of ['credits', 'alloy', 'weapon', 'shards', 'medkit', 'ammo'] as const) {
    const most = 0.3;
    let previous = Infinity;
    for (const z of [-3, -12, -28]) {
      const drop = { ...sample, kind, z };
      const { solid, lights } = mesh(drop);
      assert.ok(solid.length > 0 && solid.length < previous);
      previous = solid.length;
      assert.ok(lights.length > 0);
      assert.ok([...solid, ...lights].every(Number.isFinite));
      for (let i = 0; i < solid.length; i += 8) {
        assert.ok(Math.abs(solid[i]!) < most);
        assert.ok(Math.abs(solid[i + 2]! - z) < most);
        assert.ok(solid[i + 1]! >= 0 && solid[i + 1]! < 0.31);
      }
      const [r, g, b] = rgb(lootColor(drop));
      const strength = lights[3]! / r;
      assert.ok(Math.abs(lights[4]! - g * strength) < 1e-8 && Math.abs(lights[5]! - b * strength) < 1e-8);
    }
  }
});
test('a landed bag stops moving and the patch keeps the grade of a dressing', () => {
  for (const kind of ['credits', 'medkit', 'ammo'] as const) {
    const item = { ...sample, kind };
    assert.deepEqual(mesh(item, 0.6), mesh(item, 113));
    assert.deepEqual(mesh(item, 0.55, true), mesh(item, 113, true));
  }
  for (const tier of [0, 1]) assert.notDeepEqual(mesh({ ...sample, tier }), mesh(sample));
  for (const tier of [3, 4]) assert.deepEqual(mesh({ ...sample, tier }), mesh({ ...sample, tier: 2 }));
  assert.deepEqual(mesh({ ...sample, born: 3 }), { solid: [], lights: [] });
  assert.deepEqual(mesh({ ...sample, z: 6 }), { solid: [], lights: [] });
});

test('a dressing turns face up in flight and settles flat before it can be taken', () => {
  const item = { ...sample, x: 0.0031, fromX: 1.19 };
  const halfway = lootPose(item, 0.19);
  assert.ok(halfway.pitch < 0 && halfway.pitch > -Math.PI / 2);
  const settled = lootPose(item, 0.55);
  assert.equal(settled.pitch, -Math.PI / 2);
  assert.equal(settled.x, item.x);
  for (const t of [0, 0.14, 0.34, 0.39, 0.44, 0.51, 0.55]) {
    const { solid } = mesh(item, t);
    const heights = solid.filter((_, i) => i % 8 === 1);
    assert.ok(Math.min(...heights) >= item.y);
    if (t === 0.55) assert.ok(Math.max(...heights) < 0.09);
  }
  assert.deepEqual(mesh(item, 0, true), mesh(item, 2));
  assert.equal(lootPose({ ...item, kind: 'ammo' }, 0.19).pitch, 0);
});

test('lower detail never moves the lamp or changes the outline height of a drop', () => {
  for (const kind of ['credits', 'ammo', 'medkit'] as const) {
    const drop = { ...sample, kind };
    const near = mesh(drop);
    const top = (vertices: number[]) => Math.max(...vertices.filter((_, i) => i % 8 === 1));
    for (const eyeZ of [9, 25]) {
      const { solid, lights } = mesh(drop, 2, false, eyeZ);
      assert.deepEqual(lights, near.lights, kind);
      assert.ok(Math.abs(top(solid) - top(near.solid)) < 0.005, kind);
    }
  }
});

test('a contact shadow stays on its deck and never bridges a drop at a ledge', () => {
  const deck = { ...sample, kind: 'ammo' as const, y: 2 };
  const flat = mesh(deck, 2, false, 0, () => 2);
  assert.deepEqual(
    mesh(deck, 2, false, 0, () => 0),
    flat,
  );
  const ledge = mesh(deck, 2, false, 0, (x) => (x < 0 ? 0 : 2));
  assert.equal(flat.solid.length - ledge.solid.length, 6 * 8);
  assert.deepEqual(flat.lights, ledge.lights);
  assert.deepEqual(ledge.solid, flat.solid.slice(6 * 8));
});

test('off-axis packages are culled even if the camera shares their depth', () => {
  const beside = { ...sample, x: 8, y: 1.5, z: 0 };
  assert.deepEqual(mesh(beside), { solid: [], lights: [] });
});
