// Run with node tools/survey/flora.check.ts. The guide opens on a real deployment on each world.
// Use actual regions here. The small, flat fixtures in the unit suite isolate different planting rules.
import assert from 'node:assert/strict';
import { understory } from '../../client/src/mission/field/understory.ts';
import { clearances } from '../../client/src/mission/operations/clearance.ts';
import { deploy } from '../../client/src/mission/operations/deployments.ts';
import { paintField } from '../../client/src/mission/operations/ecology.ts';
import { digs, fieldRay } from '../../client/src/mission/operations/fieldDamage.ts';
import { scatter } from '../../client/src/mission/operations/groundCover.ts';
import { provinces } from '../../client/src/mission/operations/provinces.ts';
import { generateRegion } from '../../client/src/mission/operations/surveyRegion.ts';
import type { G, Picture } from '../../client/src/mission/render/g.ts';
import { basis, project } from '../../client/src/mission/render/geometry.ts';
import { hasPlot, shot, studySeed } from './views.ts';

const cells = new Set<number>();
const atlas = {} as Picture;
understory.push(atlas);

for (const province of provinces) {
  const op = deploy(generateRegion(province, studySeed), 'Operations', 1);
  const { cleared } = clearances(op.trails, []);
  const paint = { ...paintField(op), cleared };
  assert.ok(hasPlot(op), province.id);
  const frames = [0, 0.41, 1].map((along) => {
    const cam = shot(op, 'growth', along);
    return { cam, axes: basis(cam), plants: 0, stones: 0 };
  });
  function count(x: number, y: number, z: number, kind: 'plants' | 'stones') {
    for (const frame of frames) {
      const pixel = project(frame.cam, frame.axes, x, y, z, 844, 390);
      if (pixel.depth > 0.05 && pixel.depth < 8 && pixel.x >= 10 && pixel.y >= 12 && pixel.x < 834 && pixel.y < 380)
        frame[kind]++;
    }
  }

  // The player's first charge must meet soil within reach.
  const cam = frames[1]!.cam,
    ray = fieldRay(cam, 844, 390);
  let hit = false;
  for (let t = 0; t < 20; t += 0.02) {
    const x = cam.x + ray[0] * t,
      z = cam.z + ray[2] * t;
    if (cam.y + ray[1] * t > op.height(x, z)) continue;
    hit = digs(op, x, z);
    break;
  }
  assert.ok(hit, province.id);

  let plants = 0,
    faces = 0,
    footprints = 0;
  const mesh: Pick<G, 'sprite' | 'tri' | 'contact'> = {
    sprite(image, x, y, z, w, h, _deck, plant) {
      assert.equal(image, atlas);
      assert.ok(typeof plant === 'object' && plant.cell !== undefined && plant.cell >= 0 && plant.cell < 32);
      cells.add(plant.cell);
      assert.ok(w > 0 && h > 0 && Number.isFinite(w + h));
      assert.ok(op.height(x, z) > y && op.height(x, z) < y + h, province.id);
      assert.ok(!cleared(x, z) && op.roadDistance(x, z) >= 7.7, province.id);
      count(x, y + h * 0.5, z, 'plants');
      plants++;
    },
    contact(x, _y, z, _w, _h, _opacity, _sole, _rise, detail) {
      assert.ok(detail === 'blade' || detail === 'chip');
      assert.ok(!cleared(x, z) && op.roadDistance(x, z) >= 7.7, province.id);
      footprints++;
    },
    tri(_a, _b, tip, _colour, sink) {
      if (faces++ % 4) return;
      assert.ok(sink && sink > 0 && tip[1] > op.height(tip[0], tip[2]) - 0.01, province.id);
      count(...tip, 'stones');
    },
  };
  const east = Math.floor((cam.x + op.radius) / 64),
    north = Math.floor((cam.z + op.radius) / 64);
  for (let i = east - 1; i <= east + 1; i++)
    for (let j = north - 1; j <= north + 1; j++) scatter(mesh, op, paint, i, j);
  assert.equal(faces % 4, 0);
  assert.equal(footprints, plants + faces / 4);
  for (const frame of frames) assert.ok(frame.plants && frame.stones, province.id);
  console.log(province.id, plants, 'plants', faces / 4, 'stones');
}
assert.equal(cells.size, 32);
