import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PursuitState, VehicleState } from '../../rules/vehicles.ts';
import type { FieldG, G, Point } from '../render/g.ts';
import { Cards, type StrikeLayer } from '../render/strikeLayer.ts';
import { chaseAir, horizon } from './pursuitWorld.ts';
import { roadGround, roadRidge, roadX, roadY, roughAt, wetAt } from './road.ts';
import { roadsideHit, severedRoad, spanAt } from './roadBreaks.ts';
import { landHeight } from './roadLand.ts';
import { roadTracks, scrape, spray } from './roadTracks.ts';
import { crossings, clearance, spur, waterAt } from './wash.ts';

const road = {
  bends: [
    [46, 190, 0.4],
    [17, 74, 2.1],
    [5.5, 37, 4.6],
  ],
  hills: [
    [9, 210, 1.2],
    [3.2, 88, 0.3],
    [0.7, 31, 2.2],
  ],
  base: 80,
  half: 7,
} as const;

test('the rendered path follows the room across the fork, crests, fords and elevated tank road', () => {
  for (let d = 0; d < 3100; d += 5) {
    const z = -1400 - d;
    for (const u of [-26, -22, -5, 0, 5, roadRidge(z), 22, 26]) {
      const x = roadX(road, z) + u;
      assert.equal(landHeight(road, x, z), roadGround(road, x, z));
    }
  }
  const z = -3780;
  assert.ok(landHeight(road, roadX(road, z) + roadRidge(z), z) > roadY(road, z) + 3);
  assert.equal(roadRidge(-4140), 0);
});

test('each signed feeder starts clear behind a berm, tapers into its own lane and stops there', () => {
  for (const entry of [360, -600, 1170, -1762, 2120]) {
    const z = -1400 - Math.abs(entry);
    const side = Math.sign(entry);
    assert.equal(spur(z + 101), 0);
    assert.equal(spur(z + 60), side * 22);
    assert.equal(spur(z - 32), side * 13.5);
    assert.equal(spur(z - 80), side * 5);
    assert.equal(spur(z - 81), 0);
    assert.ok(clearance(z + 60, side) >= 26);
    const peak = z + 37;
    const middle = roadX(road, peak);
    const lane = (u: number) => roadGround(road, middle + side * u, peak);
    assert.ok(lane(14) > lane(9) + 4 && lane(14) > lane(19) + 2);
    const paving: number[] = [];
    const calls: Partial<FieldG> = {
      box() {},
      quad(a, b, _c, _d, colour) {
        if (colour === 0x785f4a || colour === 0x494540)
          paving.push(side * (a[0] - roadX(road, a[2])), side * (b[0] - roadX(road, b[2])));
      },
    };
    crossings(calls as FieldG, road, z + 105, 190, 2.5, (x, v) => landHeight(road, x, v));
    assert.ok(paving.length > 150);
    assert.ok(
      paving.every((u) => u > 0),
      'no phantom lane crossing the centre stripe',
    );
  }
});

test('the old highway clears the escarpment and the salvo arrives at the call, even on a retry', () => {
  const sample = (distance: number) => {
    let blasts = 0;
    const heights: number[] = [];
    const calls: Partial<G> = {
      quad(a, b, _c, _d, colour) {
        if (colour !== 0x43403b || a[2] > -2130 || a[2] < -2162) return;
        const x = (a[0] + b[0]) / 2;
        heights.push(a[1] - landHeight(road, x, a[2]));
      },
      light() {
        blasts++;
      },
      box() {},
      tri() {},
      glow() {},
      rod() {},
    };
    severedRoad(calls as G, road, -1400 - distance, 40, false);
    return { heights, blasts };
  };
  const first = sample(650);
  assert.equal(first.blasts, 0);
  assert.equal(first.heights.length, 5);
  assert.ok(first.heights.every((gap) => gap > 1));
  assert.equal(sample(676).blasts, 1);
  assert.deepEqual(sample(650), first);
});

test('the wet bank uses the field water shader on contiguous sections and dry gravel elsewhere', () => {
  const rows = (start: number) => {
    const points: Point[] = [];
    const calls: Partial<FieldG> = {
      ground(a, b, c, l, m, n) {
        for (const material of [l, m, n]) assert.ok(material.slope < -0.4);
        points.push(a, b, c);
      },
      box() {},
      quad() {},
    };
    crossings(calls as FieldG, road, start, 40, 2.5, (x, z) => landHeight(road, x, z));
    return points;
  };
  for (const split of [-2400, -2920, -3360]) {
    assert.equal(wetAt(split), 1);
    assert.equal(roughAt(split), 1);
    const middle = roadX(road, split);
    assert.equal(waterAt(road, middle, split), 1);
    assert.equal(waterAt(road, middle + 12, split), 0);
    const boundary = (points: Point[]) =>
      [...new Set(points.filter((p) => p[2] === split).map((p) => p.join()))].sort();
    const last = boundary(rows(split + 40));
    assert.equal(last.length, 5);
    assert.deepEqual(last, boundary(rows(split)));
  }
  assert.equal(rows(-2750).length, 0);
});

test('the span loses its marked pier and falls over the actual gutter after the shot', () => {
  const z = -2730,
    x = roadX(road, z) - 8,
    y = landHeight(road, x, z);
  const pier = { kind: 'support', x, y, z } as const;
  const centre = roadX(road, z);
  for (const s of [-1, 1]) {
    const { left, right, side } = spanAt(road, centre + 8 * s, z);
    assert.equal(side, s);
    assert.equal(left, centre + (s > 0 ? -5.2 : -10));
    assert.equal(right, centre + (s > 0 ? 10 : 5.2));
  }
  const watch = (broken: number | null) => {
    let marks = 0;
    const deck: number[] = [];
    const calls: Partial<G> = {
      rod(_a, _b, _r, col) {
        if (typeof col === 'number' && (col & 0xffffff) === 0xff8432) marks++;
      },
      box(_x, h, _z, _w, _h, d) {
        if (d === 4.6) deck.push(h);
      },
    };
    roadsideHit(calls as G, road, { ...pier, broken }, 9, true);
    return { marks, deck };
  };
  const before = watch(null),
    after = watch(7);
  assert.equal(before.marks, 4);
  assert.equal(after.marks, 0);
  assert.equal(after.deck.length, 5);
  after.deck.forEach((h, i) => assert.ok(before.deck[i]! - h > 3));
  const impact = watch(9 - 0.86);
  const falling = watch(9 - 0.8);
  impact.deck.forEach((h, i) => {
    assert.ok(Math.abs(h - after.deck[i]!) < 1e-8);
    assert.ok(falling.deck[i]! > h);
  });
  assert.deepEqual(watch(null), before);
});

test('the same suspension bits that set wheel contact gate spray, knuckle sparks and field tracks', () => {
  let shards = 0;
  const calls: Partial<G> = {
    rod() {
      shards++;
    },
    tri() {
      shards++;
    },
    glow() {},
  };
  const car = {
    x: 0,
    y: 0,
    z: -2400,
    yaw: 0,
    pitch: 0,
    roll: 0,
    speed: 18,
    skid: 0.88,
    slip: 1.2,
    yawRate: 0.36,
    frame: 'panther',
    id: 4,
    running: true,
    wrecked: null,
    braking: 0.3,
    roam: { contact: 1, down: 15, springs: [0, 0, 0, 0], rough: 0.8, sides: [0, 0, 0, 0] },
  } as unknown as VehicleState;
  spray(calls as G, car, 2, wetAt(car.z), false);
  assert.ok(shards > 20);
  shards = 0;
  spray(calls as G, { ...car, roam: { ...car.roam!, contact: 0 } }, 2, 1, false);
  scrape(calls as G, car, 1, 2, true);
  assert.equal(shards, 0);
  scrape(calls as G, car, -1, 2, false);
  assert.equal(shards, 7);
  const layer = {
    dust: new Cards(16, 1024),
    shards: new Cards(16, 1024),
    view: { eye: [0, 65, -2740], ahead: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], pixel: 0.003 },
  } as unknown as StrikeLayer;
  const g = { strikes: layer } as FieldG;
  const chase: PursuitState = {
    road,
    ride: car.id,
    pace: car.speed,
    raiders: [],
    shells: [],
    hurtAt: -5,
    due: 0,
    boom: [0, 0, 2.52, 0],
    tilt: [-0.6, 0.6],
    close: 0,
    target: [0, 0, 0],
    marked: null,
  };
  const frame = (t: number) => {
    const z = -2720 - t * 18,
      x = roadX(road, z);
    const current = { ...car, x, y: roadGround(road, x, z), z };
    layer.dust.count = layer.shards.count = 0;
    roadTracks(g, chase, [current], current, t, false);
  };
  for (let n = 0; n < 22; n++) frame(n / 60);
  assert.ok(layer.dust.count > 0);
  frame(0);
  assert.equal(layer.dust.count, 0);
});

test('the battle falls quiet and the sky changes before the cut to the ring', () => {
  const count = (omen: number) => {
    let flashes = 0;
    const calls: Partial<G> = {
      model() {},
      rod() {},
      tri() {},
      quad() {},
      box() {},
      glow() {
        flashes++;
      },
    };
    horizon(calls as G, { x: 0, y: 82, z: -4000, yaw: 0, pitch: 0 }, 10, true, omen);
    return flashes;
  };
  assert.ok(count(0) > count(1));
  assert.ok(chaseAir(1).front > chaseAir(0).front);
  assert.notEqual(chaseAir(1).zenith, chaseAir(0).zenith);
});
