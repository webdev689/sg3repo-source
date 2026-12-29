import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G } from '../render/g.ts';
import { FLOATS } from '../render/geometry.ts';
import { solids } from './breakable.ts';
import { cityScene, levelFor } from './cityScene.ts';
import { sight } from './drawnForTests.ts';
import { provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';
import { capture } from './meshForTests.ts';

const region = generateRegion(provinces[5], 7242, 'Fallen city');
const place = region.landmarks.find((h) => h.city)!.city!;

/** The batches one frame names, by the detail each is drawn at, and the triangles they hold when `count` is set. */
function look(draw: ReturnType<typeof cityScene>, x: number, z: number, count = false, height = 3) {
  const [ex, , ez] = place.p(x, 0, z);
  const levels = new Map<string, string>();
  let triangles = 0;
  const g = {
    cache(key: string, paint: () => void, revision: string) {
      levels.set(key, revision);
      if (count) triangles += capture((mesh) => (Object.assign(g, mesh), paint())).length / FLOATS / 3;
    },
  } as unknown as G;
  draw(g, { x: ex, y: place.y + height, z: ez, yaw: 0, pitch: 0 }, 'r', () => 'both');
  return { levels, triangles };
}

test('a block is drawn underfoot where the rules stand a soldier: at the street, or on the floor of a room', () => {
  const seen = new Set<string>();
  for (const block of place.plan.blocks) {
    const lots = block.buildings.filter(({ form }) => !seen.has(form));
    if (!lots.length) continue;
    let mesh: number[] = [];
    const [ex, , ez] = place.p(lots[0]!.x, 0, lots[0]!.z);
    const g = {
      cache: (key: string, paint: () => void) => {
        if (key === 'ops-city-block' + block.id) mesh = capture((pen) => (Object.assign(g, pen), paint()));
      },
    } as unknown as G;
    cityScene(place, 'storm')(g, { x: ex, y: place.y + 3, z: ez, yaw: 0, pitch: 0 }, 'r', () => 'both');
    for (const b of lots) {
      seen.add(b.form);
      const [c, s] = [Math.cos((b.spin * Math.PI) / 2), Math.sin((b.spin * Math.PI) / 2)],
        over: number[] = [];
      // A little past the lot too, over the pavement round it.
      for (let i = 0; i < 81; i++) {
        const [u, v] = [((i % 9) / 8 - 0.5) * (b.w + 5), (Math.floor(i / 9) / 8 - 0.5) * (b.d + 5)],
          on = solids(b).filter(([x, z, w, d]) => Math.abs(u - x) < w / 2 + 0.2 && Math.abs(v - z) < d / 2 + 0.2);
        if (on.some(({ 4: low, 5: high }) => low < 1.8 && high > 0.3)) continue;
        const [x, , z] = place.p(b.x + u * c - v * s, 0, b.z + u * s + v * c),
          floor = Math.max(0, ...on.map(({ 5: high }) => high).filter((high) => high < 0.3));
        const drawn = 0.3 - sight(mesh, [x, place.y + 0.3, z], [x, place.y - 1, z]).far;
        // The rooms are drawn apart from the block, which may only keep under their floors.
        if (!floor || drawn > floor) over.push(drawn - floor);
      }
      const worst = over.sort((a, b) => Math.abs(a) - Math.abs(b))[Math.floor(over.length * 0.9)] ?? 0;
      assert.ok(Math.abs(worst) < 0.05, `${b.form} ${b.id}: ${worst.toFixed(3)} m`);
    }
  }
  assert.ok(seen.size > 9, [...seen].join());
});

test('detail falls with distance and does not flicker on the line between two levels', () => {
  assert.deepEqual(
    [10, 200, 900].map((d) => levelFor(d)),
    [0, 1, 2],
  );
  for (const [line, fine] of [
    [92, 0],
    [330, 1],
  ] as const) {
    assert.equal(levelFor(line + 4, fine), fine, 'keeps the finer level just past its line');
    assert.equal(levelFor(line + 4), fine + 1);
    assert.equal(levelFor(line * 1.12, fine), fine + 1);
  }
});

test('a walk down the avenue rebuilds at most two batches a frame and still catches up', () => {
  const draw = cityScene(place, 'crystal'),
    { gates, half } = place.plan;
  const x = gates[0].x;
  let last = look(draw, x, half.z - 10).levels,
    most = 0,
    total = 0;
  for (let step = 1; step < 90; step++) {
    const next = look(draw, x, half.z - 10 - step * 2).levels;
    const changed = [...next].filter(([key, level]) => last.has(key) && last.get(key) !== level).length;
    most = Math.max(most, changed);
    total += changed;
    last = next;
  }
  assert.ok(total > 10, String(total));
  assert.ok(most <= 2, String(most));
  for (let still = 0; still < 40; still++) last = look(draw, x, half.z - 10 - 89 * 2).levels;
  const fresh = look(cityScene(place, 'crystal'), x, half.z - 10 - 89 * 2).levels;
  const coarser = [...fresh].filter(([key, level]) => last.get(key)! > level);
  assert.deepEqual(coarser, []);
});

test('a step up to a building and back makes no block again, and fits its rooms out but once', () => {
  const draw = cityScene(place, 'crystal'),
    some = place.plan.blocks.flatMap(({ id, buildings }) =>
      buildings.filter(({ form }) => form === 'office' || form === 'row' || form === 'slab').map((b) => ({ b, id })),
    );
  assert.ok(some.length > 8);
  for (const { b, id } of some.slice(0, 8)) {
    const wall = b.x + (b.spin % 2 ? b.d : b.w) / 2,
      changed: string[] = [];
    let last = look(draw, wall + 5.5, b.z).levels;
    for (let still = 0; still < 40; still++) last = look(draw, wall + 5.5, b.z).levels;
    // Further off the ground falls away, as beside a railway's cutting.
    for (let step = 0; step < 10; step++) {
      const next = look(draw, wall + (step % 2 ? 5.5 : 2.5), b.z, false, step % 2 ? -3 : 3).levels;
      changed.push(...[...next].flatMap(([key, marks]) => (last.has(key) && last.get(key) !== marks ? [key] : [])));
      last = next;
    }
    assert.ok(!changed.includes('ops-city-block' + id), `${b.form} ${b.id}: ${changed.join()}`);
    assert.equal(new Set(changed).size, changed.length, `${b.form} ${b.id}: ${changed.join()}`);
  }
});

test('the whole city stands in one view within its triangle budget', () => {
  const { centre, half } = place.plan;
  const street = look(cityScene(place, 'crystal'), centre.x + 20, centre.z + 30, true),
    road = look(cityScene(place, 'crystal'), 0, half.z + 500, true);
  assert.ok(street.triangles > 150_000 && street.triangles < 330_000, String(street.triangles));
  assert.ok(road.triangles < 70_000, String(road.triangles));
  // From the road the towers are all still there: every block is drawn.
  assert.equal([...road.levels.keys()].filter((k) => k.startsWith('ops-city-block')).length, place.plan.blocks.length);
});
