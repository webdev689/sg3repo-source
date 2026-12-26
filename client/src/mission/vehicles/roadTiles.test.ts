import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flora, species } from '../field/kit.ts';
import { plant, sprig, understory } from '../field/understory.ts';
import type { FieldG, Picture, Point } from '../render/g.ts';
import { roadX } from './road.ts';
import { drawRoad, fires, phases, TILE, type Wave } from './roadTiles.ts';

const road = { base: 80, half: 7, bends: [[46, 190, 0.4]], hills: [[9, 210, 1.2]] } as const;
const cam = { x: 0, y: 90, z: -4000, yaw: 0, pitch: 0 };
const wave = (front: number): Wave => ({ x: 0, z: -4290, front });

/** Counts the ground laid on a frame, in the cache and out of it, and keeps the cache as the renderer does. */
function counter() {
  const kept = new Map<string, string>();
  const laid = { kept: 0, live: 0 };
  let caching = false;
  const calls: Partial<FieldG> = {
    ground: () => void laid[caching ? 'kept' : 'live']++,
    cache(key, draw, revision = '') {
      if (kept.get(key) === revision) return;
      kept.set(key, revision);
      caching = true;
      draw();
      caching = false;
    },
  };
  const g = new Proxy(calls, { get: (from, key): unknown => Reflect.get(from, key) ?? (() => undefined) }) as FieldG;
  return (front?: number, yaw = 0) => {
    Object.assign(laid, { kept: 0, live: 0 });
    drawRoad(g, road, { ...cam, yaw }, front === undefined ? undefined : wave(front));
    return { ...laid };
  };
}

test('a column is still until the front is near it, and again once it has gone by', () => {
  assert.match(phases(road, 107, wave(-20)), /^0+$/);
  assert.match(phases(road, 107, wave(2000)), /^2+$/);
  // The front runs out from the middle: what it has left is inside, and what it has yet to reach is outside.
  assert.match(phases(road, 107, wave(300)), /^0*1+2+1+0*$/);
});

test('only the ground the front is crossing is laid on every frame', () => {
  const frame = counter();
  const whole = frame().kept;
  assert.ok(whole > 5000, String(whole));
  assert.equal(frame().live, 0);
  for (let i = 0; i < 35; i++) frame();
  // The wave setting out changes nothing yet.
  assert.deepEqual(frame(-20), { kept: 0, live: 0 });
  let most = 0;
  for (let front = 0; front < 1100; front += 1.2) most = Math.max(most, frame(front).live);
  assert.ok(most > 0 && most < whole * 0.45, `${most} of ${whole}`);
});

test('the road behind is made ready before the camera turns round on it', () => {
  const frame = counter();
  for (let i = 0; i < 35; i++) frame();
  assert.equal(frame(undefined, Math.PI).kept, 0);
});

test('something always burns along the road, off its lanes and before the camera, in the same places as it goes by', () => {
  const seen = new Set<string>();
  for (let z = -1400; z > -6000; z -= 90) {
    const view = { ...cam, z, yaw: Math.PI };
    const burning = [...fires(road, view)];
    assert.ok(burning.length > 0 && burning.length < 14, `${burning.length} at ${z}`);
    for (const [x, , at] of burning) {
      assert.ok(at > z, 'behind the camera');
      assert.ok(Math.abs(x - 46 * Math.sin(at / 190 + 0.4)) > road.half + 3, `on the road at ${at}`);
      seen.add(`${x} ${at}`);
    }
  }
  assert.ok(seen.size > 20 && seen.size < 60, `${seen.size} places`);
});

test('old and new plants take root on the actual roadside triangles and change with the Axis, clear of the ring', () => {
  const z0 = cam.z,
    z1 = z0 - TILE;
  const spared = [roadX(road, z0 - 22) + 13, z0 - 22, 8] as const;
  const ground: [Point, Point, Point][] = [];
  const roots: Parameters<FieldG['sprite']>[] = [];
  const calls: Partial<FieldG> = {
    cache(_id, draw) {
      draw();
    },
    ground(a, b, c) {
      if (a[2] <= z0 && a[2] > z1) ground.push([a, b, c]);
    },
    sprite(...root) {
      if (root[3] <= z0 && root[3] > z1) roots.push(root);
    },
  };
  const g = new Proxy(calls, { get: (o, k): unknown => Reflect.get(o, k) ?? (() => undefined) }) as FieldG;
  // Barycentric height from the submitted triangles, independent of road layout and the land noise.
  const grade = (x: number, z: number) => {
    for (const [a, b, c] of ground) {
      const cross = (p: Point, q: Point, u: number, v: number) => (p[0] - u) * (q[2] - v) - (q[0] - u) * (p[2] - v);
      const area = cross(a, b, c[0], c[2]);
      const u = cross(b, c, x, z) / area,
        v = cross(c, a, x, z) / area;
      if (u >= 0 && v >= 0 && u + v <= 1) return a[1] * u + b[1] * v + c[1] * (1 - u - v);
    }
    assert.fail('root outside its tile');
  };
  flora.push(...species.map(() => ({}) as Picture));
  understory.push({} as Picture);
  try {
    for (const front of [0, 270, 2000]) {
      ground.length = roots.length = 0;
      const crossing = front === 270,
        turned = front === 2000;
      drawRoad(g, road, cam, turned ? { ...wave(2000), spared } : crossing ? wave(front) : undefined);
      let small = 0;
      const families = new Set<number>();
      for (const [sheet, x, y, z, width, h, , style] of roots) {
        assert.ok(typeof style === 'object');
        assert.ok(Math.abs(x - roadX(road, z)) - width / 2 > road.half + 3);
        if (turned) assert.ok(Math.hypot(x - spared[0], z - spared[1]) - width / 2 > spared[2] - 0.1);
        const little = sheet === understory[0];
        if (little) small++;
        const kind = little ? style.cell! % 16 : flora.indexOf(sheet);
        if (little) families.add(Math.floor(kind / 4));
        if (!crossing) assert.equal(Math.floor(kind / 4), turned ? 2 : 1);
        const check: Pick<FieldG, 'sprite'> = {
          sprite(page, _x, foot) {
            assert.equal(sheet, page);
            assert.ok(Math.abs(y - foot) < 1e-7, 'plant at ' + [x, y, z].join());
          },
        };
        (little ? sprig : plant)(check, kind, x, grade(x, z), z, h);
      }
      if (crossing) assert.deepEqual([...families].sort(), [1, 2]);
      assert.ok(small > 4 && small <= 70 && roots.length > small);
    }
  } finally {
    flora.length = 0;
    understory.length = 0;
  }
});
