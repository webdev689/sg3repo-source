import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MissionState } from '../../rules/mission.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import type { G, Point } from '../render/g.ts';
import { FieldWear, type FieldPart } from './fieldDamage.ts';
import { PressedCover } from './pressedCover.ts';
import type { Region } from './regions.ts';
import { SurfaceTraces } from './surfaceTraces.ts';
import { RoadSkin } from './traceRoad.ts';

const ground = {
  province: { climate: 'snow' },
  radius: 512,
  roadDistance: () => 20,
  height: () => 8,
} as unknown as Region;
const make = () => new SurfaceTraces(ground, ground.height);
const panel = (id: string) =>
  ({ x: 5, y: 9, z: 6, h: 2, w: 2, d: 2, id, kind: 'shell', yaw: 0, paint: 0 }) as FieldPart;

test('the field and survey read real strides, skip upper storeys, jumps and seats and leave no trails on a camera cut', () => {
  const traces = make();
  const at = (x: number, mode = 'ground', height = 8) =>
    ({ x, z: 1, yaw: 1.57, motion: { kind: mode, height } }) as MissionState['p'];
  traces.follow({ p: at(0) }, 0);
  traces.follow({ p: at(1.24) }, 0.2);
  traces.follow({ p: at(2, 'jump') }, 0.33);
  traces.follow({ p: at(3) }, 0.46);
  traces.follow({ p: at(4, 'ground', 11) }, 0.58);
  traces.follow({ p: at(5), driving: true }, 0.7);
  traces.follow({ p: at(6) }, 0.85);
  traces.follow({ p: at(40) }, 0.99);
  traces.follow({ p: at(41), dead: true }, 1.14);
  assert.equal(traces.stats().boots, 2);
  const car = (x: number, wrecked: number | null = null, tipped = false) =>
    ({
      id: 12,
      x,
      y: 8,
      z: 0,
      frame: 'panther',
      yaw: Math.PI / 2,
      speed: 9,
      roam: { contact: 1, tipped },
      wrecked,
    }) as VehicleState;
  for (const [i, one] of [car(0), car(1.7), car(3, null, true), car(4), car(6, 2), car(6, 2)].entries())
    traces.follow({ vehicles: [one] }, 1.4 + i * 0.15);
  assert.equal(traces.stats().tyres, 2);
  assert.equal(traces.stats().scorch, 1);
  assert.equal(traces.stats().rubble, 1);
});

test('fresh marks remain the responsibility of the room and old stains never fall through a storey', () => {
  const traces = make();
  const stain = { x: 1, z: 4, radius: 0.7, seed: 3, born: 0, level: 0, type: 'seep' } as const;
  const marks = [stain, { ...stain, level: 3, seed: 98 }, { ...stain, type: 'fracture' as const, seed: 4 }];
  traces.follow({ marks }, 1);
  traces.follow({ marks }, 2);
  assert.equal(traces.stats().blood, 0);
  traces.follow({ marks: [] }, 3);
  assert.equal(traces.stats().blood, 1);
  assert.equal(traces.stats().rubble, 1);
  traces.reset();
  assert.equal(traces.stats().oldest, null);
});

test('a corrected cut takes its scorch with it and only Overrun ruins spread growth', () => {
  const wear = new FieldWear(ground, [panel('overrun-lot-2'), panel('village-lot-2')]);
  const craters = [{ x: 30, z: 6, radius: 2, depth: 1 }];
  const parts = [0, 1].map((id) => ({ id, hp: 0, scar: 0.4, dx: 1, dz: 0, at: 1 }));
  wear.take({ parts, craters }, 1);
  wear.take({ parts, craters }, 2);
  assert.equal(wear.traces.stats().scorch, 1);
  assert.equal(wear.traces.stats().lattice, 1);
  assert.equal(wear.traces.stats().rubble, 2);
  assert.equal(wear.traces.floor(30, 6), 7);
  wear.take({ parts, craters: [] }, 3);
  assert.equal(wear.traces.stats().scorch, 0);
  assert.equal(wear.traces.floor(30, 6), 8);
  wear.reset();
  assert.equal(wear.traces.stats().cells, 0);
});

test('another crater leaves the squares of the rest as they were, and a correction leaves tracks and blood', () => {
  const wear = new FieldWear(ground, [panel('village-lot-2')]);
  const made: string[] = [];
  const seen = () => {
    made.length = 0;
    const g = { cam: { x: 40, z: 6 }, cache: (key: string, _: unknown, at: string) => made.push(key + at) };
    wear.traces.draw(g as unknown as G, 1, () => 'visible');
    return [...made];
  };
  const [first, second] = [30, 70].map((x) => ({ x, z: 6, radius: 2, depth: 1 }));
  wear.take({ parts: [], craters: [first!] }, 1);
  const before = seen();
  wear.take({ parts: [], craters: [first!, second!] }, 2);
  assert.deepEqual(seen().slice(0, 1), before);
  assert.equal(wear.traces.stats().scorch, 2);
  wear.take({ parts: [], craters: [{ ...first!, depth: 2 }, second!] }, 3);
  assert.equal(wear.traces.stats().scorch, 2, 'a deeper crater has one stain');
  wear.traces.mark('blood', 12, 12, 1, 3, 4);
  for (let i = 0; i < 8; i++) wear.traces.boot(1, 50, i * 0.7, 0, 3 + i * 0.1);
  const { boots } = wear.traces.stats();
  assert.ok(boots > 4);
  wear.take({ parts: [{ id: 0, hp: 0, scar: 0.4, dx: 1, dz: 0, at: 4 }], craters: [first!] }, 4);
  assert.equal(wear.traces.stats().rubble, 1);
  wear.mend();
  wear.take({ parts: [], craters: [first!] }, 5);
  const { rubble, blood, scorch, boots: left } = wear.traces.stats();
  assert.deepEqual({ rubble, blood, scorch, left }, { rubble: 0, blood: 1, scorch: 1, left: boots });
});

test('road contact uses the exact first diagonal, including travel under a bridge', () => {
  const skin = new RoadSkin();
  skin.record([-2, 5, -2], [2, 9, -2], [2, 7, 2], [-2, 6, 2]);
  assert.equal(skin.height(0, 0, 1), 6);
  assert.equal(skin.height(1, -1, 1), 7.5);
  assert.equal(skin.height(-1, 1, 1), 6);
  assert.equal(skin.height(0, 0, 1, 3), 1);
  assert.equal(skin.height(-3, 0, 1), 1);
  skin.clear();
  assert.equal(skin.height(0, 0, 1), 1);
});

test('grass remembers wheel load, scorch wins across a batch edge and the cache settles', () => {
  const cover = new PressedCover();
  cover.press(0, 0, 0.8, false, true);
  const left = cover.patch(-64, -64, 0)!;
  const key = left.key;
  assert.equal(left.at(-0.2, -0.2), 1);
  assert.equal(cover.patch(0, 0, 0)?.at(0.2, 0.2), 1);
  cover.press(0, 0, 1, true, true);
  assert.equal(left.at(-0.2, -0.2), 2);
  assert.equal(cover.patch(-64, -64, 0.5)?.key, key);
  assert.notEqual(cover.patch(-64, -64, 1)?.key, key);
  const burnt = left.key;
  cover.press(0, 0, 0.8, false, false);
  assert.equal(cover.patch(-64, -64, 3)?.key, burnt);
  assert.equal(left.at(-0.2, -0.2), 2);
  cover.press(0, 0, 1, true, false);
  assert.equal(cover.patch(-64, -64, 4), undefined);
});

test('the mission atlas is reused, blood can be hidden and only the growing square rebuilds', () => {
  const traces = make();
  const made = new Map<string, string>();
  const sizes: number[] = [];
  const tiles: Point[][] = [];
  let builds = 0;
  const image = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class {
    constructor(w: number) {
      sizes.push(w);
    }
    readonly getContext = (kind: string) => {
      assert.equal(kind, '2d');
      return { fillRect() {}, drawImage() {} };
    };
  } as unknown as typeof OffscreenCanvas;
  try {
    const g = {
      cam: { x: 1, z: 1 },
      cache: (k: string, f: () => void, rev: string) => {
        if (made.get(k) === rev) return;
        made.set(k, rev);
        builds++;
        f();
      },
      tile: (_: unknown, a: Point, b: Point, c: Point, d: Point) => tiles.push([a, b, c, d]),
      rod() {},
      quad() {},
    } as unknown as G;
    traces.mark('lattice', 2, 1, 3, 0, 4);
    traces.mark('blood', 19, 1, 0.7, 0, 2);
    traces.tyres(1, 1, 2, 0, 0);
    traces.tyres(1, 1, 1, 0, 0.1);
    traces.blood = false;
    traces.draw(g, 1, () => 'both');
    assert.equal(builds, 3);
    assert.equal(tiles.length, 4);
    assert.ok(tiles.every((points) => points.every((p) => Math.abs(p[1] - 8.018) < 1e-6)));
    assert.ok(tiles[0]![0]![0] < 0 && tiles.at(-1)![0]![0] > 1);
    traces.draw(g, 2, () => 'both');
    assert.equal(builds, 3);
    traces.draw(g, 25, () => 'both');
    assert.equal(builds, 4);
    traces.blood = true;
    traces.draw(g, 26, () => 'both');
    assert.ok(tiles.length > 8);
    assert.equal(sizes.filter((n) => n === 192).length, 1);
    const built = builds;
    traces.draw(g, 67, () => 'light');
    assert.equal(builds, built);
  } finally {
    globalThis.OffscreenCanvas = image;
  }
});

test('30 minutes of movement and impacts stay bounded and keep the original fight on a return trip', () => {
  const traces = make();
  traces.mark('lattice', 2, 2, 2, 0, 74);
  const steps = 30 * 60 * 60;
  for (let frame = 0; frame < steps; frame++) {
    const t = frame / 60,
      angle = t * 0.06;
    const x = 420 * Math.cos(angle),
      z = 420 * Math.sin(angle);
    traces.tyres(3, x, z, angle, t);
    traces.boot(8, 130 * Math.cos(angle), 130 * Math.sin(angle), angle, t);
    if (frame % 120 === 0) traces.mark('scorch', 10 + (t % 13), 12, 1.3, t, frame);
  }
  const counts = traces.stats();
  assert.ok(counts.cells <= 128 && counts.tyres + counts.boots <= 80 * 72);
  assert.ok(counts.tyres > 0 && counts.boots > 0);
  assert.equal(counts.oldest, 0);
  assert.equal(counts.lattice, 1);
  assert.ok(counts.scorch <= 32);
  console.log('30-minute pooled local history', counts);
});
