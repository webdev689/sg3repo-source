import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Camera, G, Point } from '../render/g.ts';
import { provinces } from './provinces.ts';
import { sheetLight, stormWave, weatherAt } from './front.ts';
import { drift, forecast } from './weather.ts';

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
