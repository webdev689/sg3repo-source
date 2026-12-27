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
function mesh(drop: FieldDrop & { art?: OffscreenCanvas }, t = 2, steady = false) {
  const cam = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: -0.15 };
  let sprites = 0;
  const m = basis(cam);
  const solid: number[] = [],
    lights: number[] = [];
  const g: Pick<G, 'sprite' | 'cam' | 'project' | 'tri' | 'quad' | 'box' | 'rod' | 'glow'> = {
    sprite(art) {
      sprites++;
      assert.equal(art, drop.art);
    },
    cam,
    project: (x, y, z) => project(cam, m, x, y, z),
    tri: (a, b, c, tint) => face(solid, a, b, c, null, tint),
    quad: (...a) => face(solid, ...a),
    box: (...a) => box(solid, ...a),
    rod: (...a) => rod(solid, ...a),
    glow: (...a) => glow(lights, m, ...a),
  };
  drawFieldLoot(g as G, [drop], t, steady);
  assert.equal(sprites, drop.art ? 1 : 0);
  return { solid, lights };
}
test('models and marker lights stay local to each drop at all detail levels', () => {
  for (const kind of ['credits', 'alloy', 'medkit', 'ammo'] as const) {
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
        assert.ok(solid[i + 1]! >= 0 && solid[i + 1]! < 3);
      }
      const [r, g, b] = rgb(lootColor(drop));
      const strength = lights[3]! / r;
      assert.ok(Math.abs(lights[4]! - g * strength) < 1e-8 && Math.abs(lights[5]! - b * strength) < 1e-8);
    }
  }
});
test('light height signals rarity, and reduced motion holds the whole model still after impact', () => {
  const top = (drop: FieldDrop) => Math.max(...mesh(drop).solid.filter((_, i) => i % 8 === 1));
  let height = top({ ...sample, kind: 'credits' });
  for (let tier = 0; tier < 3; tier++) {
    const next = top({ ...sample, tier });
    assert.ok(next > height);
    height = next;
  }
  for (const tier of [3, 4]) assert.deepEqual(mesh({ ...sample, tier }), mesh({ ...sample, tier: 2 }));
  assert.deepEqual(mesh(sample, 0.55, true), mesh(sample, 113, true));
  assert.deepEqual(mesh({ ...sample, born: 3 }), { solid: [], lights: [] });
  assert.deepEqual(mesh({ ...sample, z: 6 }), { solid: [], lights: [] });
});

test('all five weapon rarity lights share the inventory colours and rise by tier', () => {
  const tops: number[] = [];
  const colors = new Set<string>();
  for (let tier = 0; tier <= 4; tier++) {
    const drop = { ...sample, kind: 'weapon' as const, tier, art: {} as OffscreenCanvas };
    const { solid } = mesh(drop);
    tops.push(Math.max(...solid.filter((_, i) => i % 8 === 1)));
    colors.add(lootColor(drop));
  }
  assert.equal(colors.size, 5);
  assert.ok(tops.slice(1).every((top, n) => top > tops[n]!));
});
