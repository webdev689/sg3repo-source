import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DistrictMesh } from './districtMesh.ts';
import { glow, sides } from './industrialFrame.ts';
import { shopFixtures } from './marketFixtures.ts';
import { atelierPlot, shopWidth, type ShopDesign } from './marketPlan.ts';
import { finish } from './marketSigns.ts';
import type { City } from './raumData.ts';
import { diff, dot } from './raumPath.ts';

const designs: readonly ShopDesign[] = ['black', 'convenience', 'tailor', 'atelier'];

function stock(id: ShopDesign, width?: number) {
  const city: City = {
    parts: [],
    tex: {},
    lights: [],
    glows: [],
    flora: [],
    movers: [],
    blocks: [],
    people: [],
    cutData: { clips: [], periods: {}, aliases: {}, once: [], samples: '', poses: '' },
  };
  const index = id === 'atelier' ? atelierPlot : designs.indexOf(id);
  const mesh = new DistrictMesh(city, index, () => assert.fail('stock consumed a lettering slot'), true);
  shopFixtures(mesh, id, width);
  assert.equal(city.blocks.length, 0);
  assert.equal(city.lights.length, 0);
  return mesh;
}

test('both furnished walls stay within the shop collision strips in either orientation', () => {
  for (const id of designs)
    for (const width of [undefined, 2.35]) {
      const mesh = stock(id, width);
      const points = mesh.finish();
      const center = mesh.world(0, 0, 0);
      const across = diff(mesh.world(1, 0, 0), center);
      const inward = diff(mesh.world(0, 0, 1), center);
      assert.ok(points.length % 36 === 0 && points.length / 36 <= 2500 && points.every(Number.isFinite), id);
      const pelmets = new Set<number>();
      const merchandise = new Set<number>();
      const light = parseInt(finish[id][3].slice(1), 16);
      for (let i = 0; i < points.length; i += 12) {
        const y = points[i + 1]!;
        const offset = diff([points[i]!, y, points[i + 2]!], center);
        const x = dot(offset, across);
        const z = dot(offset, inward);
        const depth = (width ?? shopWidth) - Math.abs(x);
        assert.ok(depth >= -0.00001 && depth <= 0.57 && y >= 0.1 && y <= 2.75 && z >= -3.75 && z <= -0.95, id);
        if (y > 2.5 && points[i + 11] === glow) {
          const tint =
            (Math.round(points[i + 6]! * 255) << 16) |
            (Math.round(points[i + 7]! * 255) << 8) |
            Math.round(points[i + 8]! * 255);
          assert.equal(tint, light, id);
          pelmets.add(Math.sign(x));
        }
        // Interior stock excludes the rails, shelf lips and outer frame.
        if (y > 1.3 && y < 1.8 && depth > 0.24 && depth < 0.48 && Math.abs(z + 2.35) < 0.8)
          merchandise.add(Math.sign(x));
      }
      assert.deepEqual(pelmets, new Set(sides), id);
      assert.deepEqual(merchandise, new Set(sides), id);
    }
});
