import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withFieldSeed } from '../field/kit.ts';
import type { G } from '../render/g.ts';
import { FLOATS, box, face, rod } from '../render/geometry.ts';
import { cityHeights, cityLots, loadingBay } from './cityBlocks.ts';
import { colony } from './colony.ts';
import { district } from './hamlets.ts';
import { siteKit } from './siteKit.ts';

function blocks(seed: number, world: string) {
  const data: number[] = [];
  const g: Pick<G, 'box' | 'tri' | 'quad' | 'rod'> = {
    box: (...args) => box(data, ...args),
    rod: (...args) => rod(data, ...args),
    quad: (...args) => face(data, ...args),
    tri: (a, b, c, color) => face(data, a, b, c, null, color),
  };
  const kit = siteKit(g as G, 0, 0, 0, 0, seed);
  withFieldSeed(seed ^ 0xb27441, () => district(colony(kit, world)));
  return { data, mirror: kit.mirror };
}

test('the ten city lots leave a full-height boulevard and an open loading bay beneath the service lintel', () => {
  assert.equal(cityLots.length, 10);
  assert.equal(new Set(cityLots.map(({ x, z }) => x + '/' + z)).size, 10);
  const seen = new Set<number>();
  for (const seed of [0, 3, 24, 74, 341, 7242]) {
    const { data, mirror } = blocks(seed, seed % 2 ? 'briar' : 'suture');
    seen.add(mirror);
    const bay = loadingBay;
    assert.ok(data.length / (3 * FLOATS) < 38000);
    let lintel = false,
      back = false;
    for (let i = 0; i < data.length; i += 3 * FLOATS) {
      const x = [data[i]!, data[i + FLOATS]!, data[i + 2 * FLOATS]!].map((v) => v * mirror);
      const y = [data[i + 1]!, data[i + FLOATS + 1]!, data[i + 2 * FLOATS + 1]!];
      const z = [data[i + 2]!, data[i + FLOATS + 2]!, data[i + 2 * FLOATS + 2]!];
      if (Math.max(...y) < 0.21) continue;
      const left = Math.min(...x),
        right = Math.max(...x);
      const low = Math.min(...y),
        high = Math.max(...y);
      const near = Math.max(...z),
        far = Math.min(...z);
      assert.ok(left >= 4.5 || right <= -4.5 || low > 4.21, 'boulevard clearance at ' + [x, y, z].join(' / '));
      if (left >= bay.x + bay.width / 2 - 0.015 || right <= bay.x - bay.width / 2 + 0.015) continue;
      if (near > bay.z - 0.24 && far < bay.z + 0.24) {
        assert.ok(low >= bay.height + bay.base - 0.005, 'permanent obstruction in loading bay');
        if (Math.abs(low - bay.height - bay.base) < 0.005) lintel = true;
      }
      if (left < bay.x && right > bay.x && high > 2 && Math.abs(near - bay.back) < 0.005) back = true;
      if (left < bay.x + 0.45 && right > bay.x - 0.45 && near > bay.back + 0.42 && far < 50)
        assert.ok(low > 2.9, 'receiving room obstructed');
    }
    assert.ok(lintel && back);
  }
  assert.equal(seen.size, 2);
});

test('the city skyline, its frontages and street furniture are stable across revisits and change with the colony', () => {
  const a = blocks(7314, 'mire').data;
  const b = blocks(7314, 'rusk').data;
  assert.notDeepEqual(a, b);
  assert.deepEqual(a, blocks(7314, 'mire').data);
  const peak = (data: number[]) => {
    let h = 0;
    for (let i = 1; i < data.length; i += FLOATS) h = Math.max(h, data[i]!);
    return h;
  };
  const roofs = cityHeights(7314);
  assert.equal(roofs.length, cityLots.length);
  assert.notDeepEqual(roofs, cityHeights(7315));
  assert.ok(peak(a) > 68);
  assert.notEqual(peak(a), peak(blocks(7315, 'mire').data));
});
