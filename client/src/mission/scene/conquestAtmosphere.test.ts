import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Theater } from '../../rules/operation.ts';
import { pressureOf } from '../operations/battleAir.ts';
import { provinces } from '../operations/provinces.ts';
import { forecast } from '../operations/weather.ts';
import type { Camera, G } from '../render/g.ts';
import { battlefieldAir } from './conquestAtmosphere.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  });
} as unknown as typeof OffscreenCanvas;

const camera: Camera = { x: 0, y: 1.7, z: 0, pitch: 0, yaw: 0 };
const post = { x: 0, z: -35, near: [2, 0], holder: 'ours', changed: null, radius: 12, hold: 1 } as const;
function battle(t: number, fields: Partial<Theater> = {}) {
  const theater = { phase: 2, damaged: 0, event: 5, started: 0, ends: 20, x: 0, z: -35, ...fields } as Theater;
  return { posts: [post], theater, t, won: null };
}

type Field = Parameters<typeof battlefieldAir>[1];
function draw(state: Field, steady = false, visible = true, wind = 1, rain = 0) {
  const calls: unknown[][] = [];
  const mark =
    (kind: string) =>
    (...args: unknown[]) =>
      void calls.push([kind, ...args]);
  const pen: Partial<G> = {
    cam: {
      ...camera,
      atmosphere: {
        front: rain,
        moons: [],
        water: 0,
        visibility: 350,
        haze: 0,
        zenith: 0,
        weather: { wave: [wind, 0, 0], climate: 1, fixed: true, lightning: 0 },
      },
    },
    tri: mark('tri'),
    quad: mark('quad'),
    rod: mark('rod'),
    glow: mark('glow'),
    light: mark('light'),
    sprite: mark('sprite'),
  };
  battlefieldAir(
    pen as G,
    state,
    steady,
    () => visible,
    () => 0,
  );
  return calls;
}

test('smoke warms the real horizon without clipping or changing weather on any planet', () => {
  const quiet = battle(5, { event: 0, phase: 0 });
  const damaged = battle(5, { damaged: 1 });
  assert.equal(pressureOf(quiet), 0);
  assert.ok(pressureOf(damaged) > pressureOf(battle(5)));
  assert.ok(pressureOf({ ...damaged, posts: [{ ...post, near: [2, 1] }] }) > pressureOf(damaged));
  assert.ok(pressureOf({ ...damaged, won: 2, t: 22 }) < pressureOf(damaged));
  for (const province of provinces) {
    const land = { seed: 103, province };
    const clear = forecast(land, camera, 5);
    const battleSky = forecast(land, { ...camera, soot: pressureOf(damaged) }, 5);
    assert.notEqual(clear.haze, battleSky.haze);
    assert.notEqual(clear.zenith, battleSky.zenith);
    assert.equal(clear.visibility, battleSky.visibility);
    assert.deepEqual(clear.weather, battleSky.weather);
    assert.deepEqual(clear, forecast(land, { ...camera, soot: pressureOf(quiet) }, 5));
  }
});

test('the emergency flare opens at altitude and descends on the wind at the incident site', () => {
  const early = draw(battle(0.52));
  const high = draw(battle(2)),
    late = draw(battle(9));
  assert.deepEqual(draw(battle(9)), late);
  assert.equal(early.filter(([kind]) => kind === 'quad').length, 0);
  assert.equal(high.filter(([kind]) => kind === 'quad').length, 16);
  const core = (calls: unknown[][]) => calls.find(([kind]) => kind === 'glow')!.slice(1, 4) as number[];
  assert.ok(core(high)[1]! > core(early)[1]! && core(high)[1]! > core(late)[1]!);
  assert.equal(core(late)[2], -35);
  assert.ok(core(late)[0]! > 0 && core(draw(battle(9), false, true, -1))[0]! < 0);
  assert.deepEqual(draw(battle(17.5)), []);
  assert.deepEqual(draw(battle(9, { event: 2 })), []);
  const captured = { ...battle(9, { event: 0 }), posts: [{ ...post, changed: 6 }] };
  assert.ok(draw(captured).length > 0);
  assert.deepEqual(draw({ ...captured, won: 8 }), []);
});

test('windblown cinders cool in rain and respect the view, comfort and fire budgets', () => {
  const ruined = {
    ...battle(5, { event: 0, damaged: 255 }),
    posts: Array.from({ length: 8 }, (_, i) => ({ ...post, x: i * 4 })),
  };
  const dry = draw(ruined),
    wet = draw(ruined, false, true, 1, 1);
  const sparks = (calls: unknown[][]) => calls.filter(([kind]) => kind === 'glow').length;
  assert.ok(sparks(dry) > sparks(wet));
  assert.equal(dry.filter(([kind]) => kind === 'tri').length, 32);
  const worst = { ...ruined, theater: { ...ruined.theater, event: 3 } };
  assert.deepEqual(draw(worst, true), []);
  assert.deepEqual(draw(worst, false, false), []);
  for (let age = 0; age < 19; age += 0.73) {
    const frame = draw({ ...worst, t: age });
    assert.ok(frame.length <= 100);
    assert.ok(frame.flat(2).every((value) => typeof value !== 'number' || Number.isFinite(value)));
  }
});
