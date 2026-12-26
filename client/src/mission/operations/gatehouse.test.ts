import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FINISH, FLOATS } from '../render/geometry.ts';
import { cityParts } from './cityParts.ts';
import { planCity } from './cityPlan.ts';
import { gateway } from './cityStreets.ts';
import { colony } from './colony.ts';
import { siteKit } from './siteKit.ts';
import { capture } from './meshForTests.ts';

const plan = planCity(7242);
const posts = cityParts(plan).filter(({ id }) => id.startsWith('checkpoint-'));

function draw(seed: number, angle: number, city = plan) {
  let mirror = 0;
  const mesh = capture((g) => {
    const kit = siteKit(g, 0, 0, 0, angle, seed);
    mirror = kit.mirror;
    gateway(colony(kit, 'crystal'), city);
    assert.equal(kit.rnd(), siteKit(g, 0, 0, 0, angle, seed).rnd(), 'neighbouring lots keep their own draws');
  });
  return { mesh, mirror };
}

test('both booths at every gate look down the approach and serve the lane even when the city is reflected', () => {
  const orientations = new Set<number>();
  assert.equal(posts.length, 16);
  for (const seed of [38, 15897, 1879, 0]) {
    const angle = (seed % 5) - 1.3;
    const { mesh, mirror } = draw(seed, angle);
    orientations.add(mirror);
    assert.ok(mesh.every(Number.isFinite));
    assert.ok(mesh.length / (3 * FLOATS) < 4200, 'the city keeps all four gates in one batch');
    for (const [index, post] of posts.entries()) {
      let ahead = false,
        tray = false,
        foot = false;
      for (let i = 0; i < mesh.length; i += FLOATS) {
        const x = mirror * (mesh[i]! * Math.cos(angle) + mesh[i + 2]! * Math.sin(angle)) - post.x,
          z = mesh[i + 2]! * Math.cos(angle) - mesh[i]! * Math.sin(angle) - post.z;
        const u = x * Math.cos(post.yaw) + z * Math.sin(post.yaw),
          v = z * Math.cos(post.yaw) - x * Math.sin(post.yaw),
          y = mesh[i + 1]!;
        if (Math.abs(u) > post.w / 2 + 0.31 || Math.abs(v) > post.d / 2 + 0.31) continue;
        foot ||= y === 0 && Math.abs(u) >= post.w / 2 - 1e-5 && Math.abs(v) >= post.d / 2 - 1e-5;
        ahead ||= mesh[i + 6] === FINISH.glass && v > post.d / 2;
        tray ||= y > 1.2 && y < 1.4 && u * (index % 4 === 0 ? 1 : -1) > post.w / 2 + 0.2;
      }
      assert.ok(foot, post.id + ' sits on its shell');
      if (post.h > 2) assert.ok(ahead && tray, post.id + ' has outward glass and an inward counter');
    }
  }
  assert.equal(orientations.size, 2);
});

test('the seed varies the fittings without moving the checkpoint', () => {
  const original = draw(1, 0).mesh;
  assert.deepEqual(original, draw(1, 0).mesh);
  assert.notDeepEqual(original, draw(1, 0, { ...plan, seed: 151 }).mesh);
});
