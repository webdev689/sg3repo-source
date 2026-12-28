import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STYLE } from '../../client/src/mission/ordnance/kit.ts';
import { shatter } from '../../client/src/mission/vehicles/wreckFire.ts';
import type { FieldG, G } from '../../client/src/mission/render/g.ts';
import { roadAxes, canopy } from './substation.ts';
import { crossingWeather } from './juniperCrossing.ts';
import { afterFire } from './afterFire.ts';
import { surveyHands } from './fieldRifle.ts';
import { tileProfile, crewSheets, setSurfacePass } from '../../client/src/mission/render/roadFilm.ts';
import type { Skirmish } from './skirmish.ts';
import type { FieldDamage } from '../../client/src/mission/operations/fieldDamage.ts';

const origin = { x: 19, z: 71, y: 4, yaw: 1.2, pitch: 0 };
const grade = (x: number, z: number) => 0.02 * x + 0.04 * z;
const axes = roadAxes(origin, grade);

test('the shelter and the cabinet turn with the road and keep rain beyond the lintel', () => {
  const roof = canopy(axes);
  for (const [x, z, covered] of [
    [5, 25, true],
    [4, 25, false],
    [5, 20, false],
    [9, 26, true],
    [12.8, 26, false],
  ] as const) {
    const p = axes.point(x, z);
    assert.equal(roof(p[0], p[1] + 1.61, p[2]), covered);
    assert.equal(roof(p[0], p[1] + 7, p[2]), false);
    assert.ok(Math.abs(Math.hypot(p[0] - origin.x, p[2] - origin.z) - Math.hypot(x, z)) < 1e-9);
  }
});
test('front clears by field time across refresh rates', () => {
  assert.equal(crossingWeather(20), 0.84);
  assert.ok(crossingWeather(48) < 0.5 && crossingWeather(48) > 0.4);
  assert.ok(crossingWeather(65) < 0.01);
  let last = 1;
  for (let n = 0; n < 5400; n++) {
    const storm = crossingWeather(n / 60);
    assert.ok(storm <= last && storm > 0);
    last = storm;
  }
});
test('mark a wreck or cut once across repeated snapshots, clear the timeline on reset', () => {
  const names: string[] = [];
  const damage = { grade, traces: { boot() {}, mark: (kind: string) => names.push(kind) } } as unknown as FieldDamage;
  const marks = afterFire(axes, damage);
  const sim = {
    power: true,
    units: [],
    impacts: [{ id: 2, kind: 'wreck', x: 0, z: 10, age: 0 }],
  } as unknown as Skirmish;
  const p = { x: 1, z: 8, yaw: 0 };
  marks.advance(sim, p, 2);
  marks.advance(sim, p, 2.1);
  assert.deepEqual(names, ['scorch', 'rubble']);
  sim.power = false;
  marks.advance(sim, p, 4);
  marks.advance(sim, p, 4.5);
  assert.equal(marks.elapsed(5), 1);
  assert.equal(afterFire(axes, damage).elapsed(5), -Infinity);
});
test('crew lighting is limited to the eight-facing atlas and disabled in the matched baseline', () => {
  const tile = {} as OffscreenCanvas;
  assert.equal(tileProfile(tile), undefined);
  crewSheets.add(tile);
  try {
    assert.deepEqual(tileProfile(tile), [1, -21, 8]);
    setSurfacePass(false);
    assert.equal(tileProfile(tile), undefined);
  } finally {
    setSurfacePass(true);
  }
});
test('the Sentry inherits the magazine and reload phase from combat', () => {
  const hand = surveyHands(),
    a = { epoch: 2, fieldTime: 4, steady: false, walk: true, gun: true, aim: true };
  const reloading = hand({ ...a, magazine: { ammo: 0, reload: 1, age: 0.12 } }, origin)!.state;
  assert.equal(reloading.aim, 0);
  assert.equal(reloading.ammo, 0);
  assert.equal(reloading.action, 'reload');
  const ready = hand({ ...a, fieldTime: 5, magazine: { ammo: 24, reload: 0, age: 1.12 } }, origin)!.state;
  assert.equal(ready.ammo, 24);
  assert.equal(ready.aim, 1);
});

test('scene smoke replaces the old sprite stack and the wreck stops throwing fire after 45 s', () => {
  function sample(age: number) {
    let plate = 0,
      smoke = 0,
      flame = 0,
      glow = 0;
    const pen = {
      quad() {
        plate++;
      },
      sprite() {
        smoke++;
      },
      tri() {
        flame++;
      },
      glow() {
        glow++;
      },
    } as unknown as G;
    shatter(pen, [0, 0, 0], 7, age, age + 4, false, grade, true);
    return [plate, smoke, flame, glow];
  }
  assert.deepEqual(sample(6), [6, 0, 5, 5]);
  assert.deepEqual(sample(45), [6, 0, 0, 0]);
  assert.deepEqual(sample(75), [6, 0, 0, 0]);
});

test('an old fire uses the airborne smoke shader without hot surface decals', () => {
  const damage = { grade, traces: { boot() {}, mark() {} } } as unknown as FieldDamage;
  const fx = afterFire(axes, damage);
  const sim = {
    power: true,
    units: [],
    impacts: [{ id: 1, kind: 'wreck', x: 0, z: 10, age: 0 }],
  } as unknown as Skirmish;
  fx.advance(sim, { x: 0, z: 0, yaw: 0 }, 2);
  sim.impacts.length = 0;
  const data = new Float32Array(16 * 12);
  let count = 0;
  const g = {
    cam: { visualTier: 1 },
    strikes: {
      view: { eye: [-20, 1, 0], ahead: [1, 0, 0], right: [0, 0, 1], up: [0, 1, 0] },
      dust: { data, next: () => 16 * count++ },
    },
  } as unknown as FieldG;
  fx.draw(g, sim, 52, 0, true, true);
  assert.equal(count, 5);
  for (let i = 0; i < count; i++) {
    assert.equal(data[i * 16 + 13], STYLE.smoke);
    assert.equal(data[i * 16 + 15], 0);
  }
});
