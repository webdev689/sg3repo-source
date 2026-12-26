import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FINISH, FLOATS } from '../render/geometry.ts';
import { cityParts } from './cityParts.ts';
import { inside, planCity, type Car, type CarKind } from './cityPlan.ts';
import { cityScene } from './cityScene.ts';
import { vehicle } from './cityStreets.ts';
import { colony } from './colony.ts';
import type { Level } from './facades.ts';
import { fieldParts, FieldWear } from './fieldDamage.ts';
import { provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';
import { siteFrame, siteKit } from './siteKit.ts';
import { capture } from './meshForTests.ts';

const kinds: CarKind[] = ['car', 'van', 'truck', 'bus'];
const city = planCity(7242);
const parts = cityParts(city);
const car = (kind: CarKind): Car => ({ kind, x: 12, z: -4, yaw: 0, paint: 0x658786, wreck: false });

function draw(v: Car, seed: number, level: Level) {
  let next = 0;
  const mesh = capture((g) => {
    const c = colony(siteKit(g, 0, 0, 0, 0, seed), 'storm');
    vehicle(c, v, level);
    next = c.rnd();
  });
  return { mesh, next };
}

test('each type of abandoned traffic varies with the street and keeps its fittings on repeat visits', () => {
  for (const kind of kinds) {
    const v = car(kind);
    const first = draw(v, 44, 0);
    assert.deepEqual(draw(v, 44, 0), first);
    const profiles = new Set<string>();
    for (let seed = 0; seed < 15; seed++) {
      const { mesh } = draw(v, seed, 0);
      const { mirror } = siteFrame(0, 0, 0, 0, seed);
      // Omit the road stain, reflection and paint from the comparison.
      const points = [];
      for (let i = 0; i < mesh.length; i += FLOATS)
        if (mesh[i + 1]! > 1.31) points.push(mesh[i]! * mirror, mesh[i + 1]!, mesh[i + 2]!);
      profiles.add(points.join());
    }
    assert.ok(profiles.size >= 2, kind);
  }
});

test('a hit kills the lamps and glazing without moving the cover or changing the next prop', () => {
  const has = (data: number[], finish: number) => data.some((v, i) => i % FLOATS === 6 && v === finish);
  for (const kind of kinds) {
    const v = car(kind);
    for (const seed of [1, 5, 9, 20]) {
      const whole = draw(v, seed, 0);
      assert.ok(has(whole.mesh, FINISH.light) && has(whole.mesh, FINISH.glass), kind);
      const shell = draw({ ...v, wreck: true }, seed, 0);
      assert.ok(!has(shell.mesh, FINISH.light) && !has(shell.mesh, FINISH.glass), kind);
      for (const wreck of [false, true]) {
        let last = Infinity;
        for (const level of [0, 1, 2] as const) {
          const { mesh, next } = draw({ ...v, wreck }, seed, level);
          assert.equal(next, whole.next);
          const triangles = mesh.length / (3 * FLOATS);
          assert.ok(triangles < last && triangles <= [500, 170, 72][level]!, kind);
          last = triangles;
        }
      }
    }
  }
});

test('parked hulls fit the planned solid at every distance and their stains turn with their wheels', () => {
  for (const kind of kinds) {
    const index = city.cars.findIndex((v) => v.kind === kind);
    const solid = parts.find((p) => p.id === 'car-' + index + '-0')!;
    for (const seed of [1, 553, 3387, 4218]) {
      const { mirror } = siteFrame(0, 0, 0, 0, seed);
      for (const wreck of [false, true])
        for (const level of [0, 1, 2] as const) {
          const v = { ...car(kind), wreck };
          const a = draw(v, seed, level).mesh;
          const b = draw({ ...v, yaw: Math.PI / 2 }, seed, level).mesh;
          assert.equal(a.length, b.length);
          let tip = 0,
            width = 0;
          for (let i = 0; i < a.length; i += FLOATS) {
            const x = a[i]! * mirror - v.x,
              z = a[i + 2]! - v.z,
              y = a[i + 1]!;
            const across = b[i]! * mirror - v.x,
              along = b[i + 2]! - v.z;
            assert.ok(Number.isFinite(y) && y >= -0.001, kind);
            assert.ok(Math.abs(across + z) < 1e-5 && Math.abs(along - x) < 1e-5, kind);
            if (y < 0.1) continue;
            tip = Math.max(tip, Math.abs(x));
            width = Math.max(width, Math.abs(z));
          }
          assert.ok(tip >= solid.w / 2 - 0.001 && tip <= solid.w / 2 + 0.15, kind);
          assert.ok(width >= solid.d / 2 - 0.001 && width <= solid.d / 2 + (wreck ? 0.62 : 0.1), kind);
        }
    }
  }
});

test('the field snapshot replaces the cached vehicle with its wreck and the shell still stops a round', () => {
  const region = generateRegion(provinces[5], 7242, 'Fallen city');
  const place = region.landmarks.find((h) => h.city)!.city!;
  const all = fieldParts(region);
  const wear = new FieldWear(region, all);
  const render = cityScene(place, 'crystal', wear);
  const index = place.plan.cars.findIndex((v) => !v.wreck);
  const v = place.plan.cars[index]!;
  const id = all.findIndex((p) => p.built?.of === 'car-' + index);
  const street = place.plan.streets.findIndex((s) => inside(s, v.x, v.z));
  const cam = { ...place.world(v), y: place.y + 1.7, yaw: 0, pitch: 0 };
  const look = () => {
    let version = '';
    const mesh = capture((g) => {
      g.cache = (key, paint, revision = '') => {
        if (key !== 'ops-city-street' + street) return;
        version = revision;
        paint();
      };
      render(g, cam, 'test', () => 'both');
    });
    const lit = mesh.filter((n, i) => i % FLOATS === 6 && n === FINISH.light).length;
    return { version, lit };
  };
  const whole = look();
  wear.take({ parts: [], craters: [], buildings: [{ id, stage: 1, at: 4, dx: 1, dz: 0 }] }, 4);
  const wreck = look();
  assert.notEqual(wreck.version, whole.version);
  assert.ok(wreck.lit < whole.lit);
  assert.ok(wear.stands(all[id]!));
  wear.reset();
  assert.deepEqual(look(), whole);
});
