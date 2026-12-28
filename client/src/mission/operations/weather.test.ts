import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Camera, G, Point } from '../render/g.ts';
import { basis } from '../render/geometry.ts';
import { provinces } from './provinces.ts';
import { boltAt, flash, galeRate, sheetLight, stormWave, weatherAt } from './front.ts';
import type { FieldPart } from './fieldDamage.ts';
import { shelterAt } from './shelter.ts';
import { drift, filmAtEye, forecast, surfaceWeather } from './weather.ts';

const view: Camera = { x: 0, y: 32, z: 0, pitch: 0, yaw: 0 };
const region = { seed: 7314, province: provinces[0] };

test('a single weather field crosses the map while observers turn independently', () => {
  const t = 15;
  const wind = stormWave(region.seed, t);
  assert.ok(Math.abs(Math.hypot(wind[0], wind[1]) - 1) < 1e-10);
  const samples = Array.from({ length: 51 }, (_, i) => {
    const x = (i - 25) * 36 * wind[0],
      z = (i - 25) * 36 * wind[1];
    const observer = forecast(region, { ...view, x, z, yaw: i * 0.5 }, t);
    assert.equal(observer.front, weatherAt(wind, x, z));
    assert.deepEqual(observer.weather.wave, wind);
    return observer.front;
  });
  assert.ok(Math.max(...samples) > 0.98 && Math.min(...samples) < 0.02);
  assert.ok(samples.slice(1).every((amount, i) => Math.abs(amount - samples[i]!) < 0.2));
  assert.notEqual(forecast(region, view, t).front, forecast(region, view, t + 33).front);
});

test('changing the mission shifts weather without replacing the world or overriding a survey hold', () => {
  const left = { ...region, missionSeed: 1041 },
    right = { ...region, missionSeed: 9054 };
  const a = forecast(left, view, 17),
    b = forecast(right, view, 17);
  assert.notDeepEqual(a.weather.wave, b.weather.wave);
  assert.equal(a.moons, b.moons);
  assert.equal(a.water, b.water);
  for (const location of [view, { ...view, x: 984, z: -462 }]) {
    for (const op of [left, right]) {
      const air = forecast(op, location, 97, 0.58);
      assert.equal(air.front, 0.58);
      assert.equal(air.weather.fixed, true);
    }
  }
});

test('sheet lightning is a soft envelope confined to the rain worlds', () => {
  const light = Array.from({ length: 2400 }, (_, i) => sheetLight(region.seed, i / 60));
  const peak = light.indexOf(Math.max(...light));
  assert.ok(light[peak]! > 0.99);
  assert.ok(light.slice(1).every((value, i) => value >= 0 && value <= 1 && Math.abs(value - light[i]!) < 0.042));
  const bursts = light.flatMap((q, i) => (i > 0 && q > 0 && light[i - 1] === 0 ? [i] : []));
  assert.ok(bursts.length > 0 && bursts.length < 4);
  for (const province of provinces) {
    const air = forecast({ ...region, province }, view, peak / 60);
    if (province.climate !== 'gale') assert.equal(air.weather.lightning, province.climate === 'rain' ? light[peak] : 0);
  }
});

test('a storm planet’s lightning strikes every few seconds, never fast enough to strobe', () => {
  const op = { ...region, province: provinces.find(({ terrain }) => terrain === 'storm')! };
  const strokes = (time: number) => {
    let made = 0;
    const g: Pick<G, 'cam' | 'tri' | 'quad'> = { cam: view, tri() {}, quad: () => void made++ };
    drift(g as G, op, time, forecast(op, view, time, 1));
    return made;
  };
  const lit = Array.from({ length: 60 * 60 }, (_, i) => strokes(i / 60) > 0);
  const starts = lit.flatMap((on, i) => (on && !lit[i - 1] ? [i / 60] : []));
  assert.ok(starts.length >= 5 && starts.length <= 9, `${starts.length} in a minute`);
  assert.ok(starts.slice(1).every((at, i) => at - starts[i]! > 6));
});

test('more particles arrive without moving the existing ones as intensity changes late in a mission', () => {
  for (const province of provinces) {
    const op = { ...region, province };
    const points = (amount: number) => {
      const vertices: Point[] = [];
      const g: Pick<G, 'cam' | 'tri'> = {
        cam: view,
        tri(a) {
          vertices.push(a);
        },
      };
      drift(g as G, op, 1800, forecast(op, view, 1800, amount));
      return vertices;
    };
    const light = points(0.45),
      heavy = points(0.97);
    assert.ok(light.length > 20 && heavy.length > light.length);
    assert.deepEqual(light, heavy.slice(0, light.length));
  }
});

test('held rain dries on the mission clock without extending precipitation or following the camera', () => {
  const dry = (steps: number) => {
    const here = surfaceWeather();
    assert.equal(here(region, view, 20, 0.9).weather.residue, 0.9);
    const after = here(region, view, 21, 0);
    assert.equal(after.front, 0);
    assert.equal(after.visibility, forecast(region, view, 21, 0).visibility);
    assert.ok(after.weather.residue > 0.8 && after.weather.residue < 0.9);
    assert.equal(filmAtEye(after, view), after.weather.residue);
    const other = { ...view, x: 210, z: -400, yaw: 1.9 };
    assert.equal(here(region, other, 21, 0).weather.residue, after.weather.residue);
    for (let i = 1; i < steps; i++) here(region, other, 21 + (i * 17) / steps, 0);
    const middle = here(region, view, 38, 0).weather.residue;
    assert.ok(middle > 0 && middle < after.weather.residue);
    assert.equal(here(region, view, 78, 0).weather.residue, 0);
    return middle;
  };
  assert.ok(Math.abs(dry(1) - dry(1020)) < 1e-10);
});

test('film does not cross mission boundaries, a rewind, a change of world or an independent scene', () => {
  const here = surfaceWeather();
  here(region, view, 2048, 1);
  assert.equal(here(region, view, 0, 0).weather.residue, 0);
  here(region, view, 7, 1);
  assert.equal(surfaceWeather()(region, view, 8, 0).weather.residue, 0);
  assert.equal(here({ ...region, missionSeed: 8121 }, view, 8, 0).weather.residue, 0);
  here(region, view, 10, 1);
  assert.equal(here({ ...region, province: provinces.find((p) => p.id === 'mire')! }, view, 11, 0).weather.residue, 0);
  for (const province of provinces) {
    const op = { ...region, province };
    const wet = province.climate === 'rain' || province.climate === 'gale';
    assert.equal(filmAtEye(here(op, view, 12, 1), view), wet ? 1 : 0);
    assert.equal(here(op, view, 13).weather.residue, 0);
  }
  assert.equal(filmAtEye({ front: 0.8 }, view), 0);
});

test('a moving shower leaves water at the location it crossed, even on the first rendered frame', () => {
  const here = surfaceWeather();
  const now = 129;
  const [u, v] = stormWave(region.seed, now);
  const values = [];
  for (let i = -50; i <= 50; i++) {
    const eye = { ...view, x: 21 * i * u, z: 21 * i * v };
    const air = here(region, eye, now);
    const tail = forecast(region, eye, now - 9).front - 0.19;
    const wake = forecast(region, eye, now - 22).front - 0.47;
    const film = filmAtEye(air, eye);
    assert.ok(Math.abs(film - Math.max(air.front, tail, wake)) < 1e-10);
    assert.ok(Math.abs(filmAtEye(air, { ...eye, visualTier: 1 }) - Math.max(air.front, tail)) < 1e-10);
    assert.equal(filmAtEye(air, { ...eye, visualTier: 0 }), air.front);
    values.push(film - air.front);
  }
  assert.ok(Math.max(...values) > 0.36 && Math.min(...values) === 0);
});

test('cheaper atmospheric tiers keep the surviving grains in place and the same weather budget', () => {
  const points = (visualTier: 0 | 1 | 2) => {
    const seen = new Set<string>();
    const cam = { ...view, y: 2, visualTier };
    const g: Pick<G, 'cam' | 'tri'> = { cam, tri: (a) => void seen.add(a.join()) };
    drift(g as G, region, 73, forecast(region, cam, 73, 1));
    return seen;
  };
  const low = points(0),
    medium = points(1),
    high = points(2);
  assert.ok(low.size > 0 && low.size < medium.size && medium.size < high.size && high.size <= 650);
  for (const point of low) assert.ok(medium.has(point));
  for (const point of medium) assert.ok(high.has(point));
});

test('the lit cloud, visible bolt and thunder share the same mission seed and patch of land', () => {
  const eye = { ...view, x: 570, z: -415 };
  for (const climate of ['rain', 'gale']) {
    const province = provinces.find((p) => p.climate === climate)!;
    const op = { ...region, province, missionSeed: 911 };
    const speed = climate === 'gale' ? galeRate : 1;
    let peaks = 0,
      quiet = 0;
    for (let time = 0; time < 70; time += 0.1) {
      const { weather } = forecast(op, eye, time, 1);
      const { light, count } = flash(op.missionSeed, time * speed);
      if (light > 0) {
        const { x, z } = boltAt(op.missionSeed, count, eye);
        assert.deepEqual(weather.bolt, [x, z]);
        peaks++;
      } else {
        assert.equal(weather.bolt, undefined);
        quiet++;
      }
    }
    assert.ok(peaks > 0 && quiet > peaks);
  }
});

const roof: FieldPart = {
  id: 'roof',
  kind: 'shell',
  ceiling: true,
  paint: 0x777777,
  x: -17,
  y: 5,
  z: 3,
  w: 10,
  h: 0.3,
  d: 3,
  yaw: Math.PI / 2,
};
test('only intact roof slabs and bridge decks block rain, including after collapse and repair', () => {
  const lower: FieldPart = { ...roof, id: 'lower', y: 2 };
  const bridge: FieldPart = { ...roof, id: 'bridge', x: 4, kind: 'deck', ceiling: false };
  const wall: FieldPart = { ...roof, id: 'wall', x: 25, ceiling: false };
  const destroyed = new Set<string>();
  const covered = shelterAt({ parts: [lower, wall, bridge, roof], stands: (p) => !destroyed.has(p.id) })!;
  assert.equal(covered(-17, 4, 7), true);
  assert.equal(covered(-15, 4, 3), false);
  assert.equal(covered(-17, 6, 7), false);
  assert.equal(covered(4, 4, 7), true);
  assert.equal(covered(25, 4, 3), false);
  destroyed.add('roof');
  assert.equal(covered(-17, 4, 7), false);
  assert.equal(covered(-17, 1, 7), true);
  destroyed.add('lower');
  assert.equal(covered(-17, 1, 7), false);
  destroyed.clear();
  assert.equal(covered(-17, 4, 7), true);
  assert.equal(shelterAt(), undefined);
});

test('particles still fall outside an opening when the viewer is under cover', () => {
  const eye = { ...view, y: 2, sheltered: true };
  const awning = { ...roof, x: 0, y: 12, z: 0, w: 19, d: 13 };
  const covered = shelterAt({ parts: [awning], stands: () => true })!;
  const points = (sheltered: boolean) => {
    const seen: Point[] = [];
    const g: Pick<G, 'cam' | 'tri'> = { cam: eye, tri: (a) => void seen.push(a) };
    drift(g as G, region, 76, forecast(region, eye, 76, 1), sheltered ? covered : undefined);
    return seen;
  };
  const all = points(false);
  const outside = points(true);
  assert.ok(outside.length > 20 && outside.length < all.length);
  assert.deepEqual(
    outside,
    all.filter(([x, y, z]) => !covered(x, y, z)),
  );
});

test('forest and shore rain remain fine but readable at the 432p player projection', () => {
  const cam = { ...view, y: 4 };
  const focal = basis(cam).scale * 216;
  for (const id of ['juniper', 'nacre']) {
    const widths: number[] = [];
    const g: Pick<G, 'cam' | 'tri'> = {
      cam,
      tri(a, b, c) {
        // Long strokes in the centre of the view exclude nearby pollen and spray.
        const depth = -a[2];
        if (c[1] - a[1] < 0.3 || depth < 5 || depth > 15 || Math.abs(a[0]) > depth * 0.6) return;
        widths.push(((b[0] - a[0]) * focal) / depth);
      },
    };
    const op = { ...region, province: provinces.find((p) => p.id === id)! };
    drift(g as G, op, 20, forecast(op, cam, 20, 0.78));
    widths.sort((a, b) => a - b);
    assert.ok(widths.length > 10);
    const median = widths[Math.floor(widths.length / 2)]!;
    assert.ok(median >= 0.65 && median <= 1.4, `${id}: ${median} pixels`);
  }
});
