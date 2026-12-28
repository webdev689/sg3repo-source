import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { G, FieldG, Point } from '../render/g.ts';
import { AT } from '../render/frameUniform.ts';
import { made, CAM } from '../render/rendererForTests.ts';
import { deck, planExpedition } from './expeditionPlan.ts';
import { observation } from './shiftHull.ts';
import { elevation } from './shiftStrata.ts';
import { onDeck } from './shiftGrades.ts';
import { aperture, admit, lighting } from './shiftDaylight.ts';
import { sunlight } from './shiftBrush.ts';
import { life } from './shiftLife.ts';
import { running } from './shiftFrames.ts';
import { wallKit } from './shiftKit.ts';
import { provinces } from './provinces.ts';

test('each projection starts at its own sill, faces inside the room and casts the two actual mullions', () => {
  const sites = new Set(),
    angles = new Set();
  for (let seed = 1; seed <= 36; seed++) {
    const plan = planExpedition(seed, seed % 5);
    for (const room of plan.rooms) {
      const bay = observation({} as G, room, plan);
      if (!bay) continue;
      const { k, side, half } = bay;
      const a = aperture(plan, room, k, half);
      assert.equal(a, aperture(plan, room, k, half));
      assert.equal(a.length, 12);
      assert.ok(a.every(Number.isFinite));
      assert.ok(Math.abs(a[1]! - deck - elevation(plan, room.z)) < 0.001);
      const dist = (room.z - a[2]!) * a[4]! - (room.x - a[0]!) * a[5]!;
      assert.ok(dist > 8);
      assert.ok(
        Math.abs(a[11]! / half - (plan.site === 'cave' ? 0.58 : plan.site === 'derelict' ? -0.44 : 0.44)) < 0.0001,
      );
      assert.ok(a[7]! > 0 && a.slice(8, 11).every((n) => n > 0 && n < 0.5));
      sites.add(plan.district);
      angles.add(side);
    }
  }
  assert.equal(sites.size, 9);
  assert.equal(angles.size, 4);
});

test('changing landing on Tern attenuates the daylight without changing the aperture', () => {
  const exposure = (at: string) => {
    const plan = planExpedition(
      1,
      4,
      provinces.find((p) => p.id === 'tern'),
      at,
    );
    const room = plan.rooms[18]!,
      bay = observation({} as G, room, plan)!;
    return aperture(plan, room, bay.k, bay.half);
  };
  const day = exposure(''),
    night = exposure('tern/south-cut');
  assert.deepEqual(day.slice(0, 6), night.slice(0, 6));
  assert.ok(day[8]! > night[8]! * 2);
});

test('visible windows select the two nearest sources and do not leak into a later frame', async () => {
  const { g: draw, frame } = await made();
  const g = draw as FieldG;
  const lights = [34, 17, 9, 4].map((x) => new Float32Array([x, 0, 0, 6, 1, 0, 0, 0.8, 1, 1, 1, 2]));
  g.begin({ ...CAM, gallery: true }, false);
  admit(g, CAM, lights);
  g.end();
  assert.equal(frame()[AT.bayA], 4);
  assert.equal(frame()[AT.bayB], 9);
  g.begin({ ...CAM, gallery: true }, false);
  admit(g, CAM, lights.slice(0, 1));
  g.end();
  assert.ok(
    frame()
      .slice(AT.bayA)
      .every((v) => v === 0),
  );
  g.begin(CAM, true);
  g.end();
  assert.ok(
    frame()
      .slice(AT.bayA)
      .every((v) => v === 0),
  );
});

test('a powered rotor changes blade positions, steady mode and loss of power hold it still', () => {
  const plan = planExpedition(3, 1);
  const room = plan.rooms.find((r) => r.role === 'box')!;
  function sample(t: number, powered: boolean, steady: boolean) {
    const points: Point[] = [];
    const g = {
      glow() {},
      tri() {},
      quad(a: Point, b: Point, c: Point, d: Point) {
        points.push(a, b, c, d);
      },
    } as unknown as G;
    life(g, room, plan.site, t, steady, powered);
    return points;
  }
  const rest = sample(0, false, false);
  assert.equal(rest.length, 96);
  assert.deepEqual(rest, sample(11, false, false));
  assert.deepEqual(rest, sample(11, true, true));
  assert.notDeepEqual(rest, sample(11, true, false));
});

test('the two suspended work lamps swing on cables of constant length', () => {
  const plan = planExpedition(2, 3);
  for (const t of [0, 0.2, 1, 4, 7, 12, 31]) {
    const cables: number[] = [];
    const g = {
      glow() {},
      box() {},
      rod(a: Point, b: Point, r: number) {
        if (r === 0.026) cables.push(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
      },
    } as unknown as G;
    running(wallKit(g, 0, 0), plan, 6.8, 2, t, true, '#ffffff');
    assert.deepEqual(
      cables.map((n) => Math.round(n * 100)),
      [86, 119],
    );
  }
});

test('at a three-way light handoff neither candidate can jump into the second slot at full strength', async () => {
  const { g, frame } = await made();
  const lights = [2, -20, 20].map((x) => new Float32Array([x, 0, 0, 6, 1, 0, 0, 0.8, 1, 1, 1, 2]));
  for (const x of [-1, -0.01, 0, 0.01, 1]) {
    const cam = { ...CAM, x, y: 0, z: 0, gallery: true };
    g.begin(cam, false);
    admit(g as FieldG, cam, lights);
    g.end();
    assert.equal(frame()[AT.tintA], 1);
    const strength = frame()[AT.tintB]!;
    if (Math.abs(x) < 0.02) assert.ok(strength < 0.001);
    else assert.equal(strength, 1);
    assert.ok(lights.every((source) => source[8] === 1));
  }
});

test('the shadow on a sunlit floor traces back to the sun above the Tern ridge', () => {
  const p = planExpedition(
    1,
    4,
    provinces.find((q) => q.id === 'tern'),
    'tern/cold-harbor',
  );
  const room = p.rooms[18]!,
    bay = observation({} as G, room, p)!;
  assert.equal(bay.side, 'N');
  const light = aperture(p, room, bay.k, bay.half);
  const [east, up, south] = sunlight(p).sky.sun;
  assert.ok(Math.abs(light[6]! + east / south) < 1e-6);
  assert.ok(Math.abs(light[7]! + up / south) < 1e-6);
});

test('room lights reach the correct deck and hand back to the fill when the observer moves away', () => {
  const plan = planExpedition(4, 1),
    { x, z } = plan.roll;
  const level = deck + elevation(plan, z);
  const fixture = '#ffc365',
    fill = '#a6d8e2';
  const sample = (distance: number) => {
    const cam = { ...CAM, x: x + distance, y: level + 1.62, z };
    const events: Parameters<G['light']>[] = [];
    const view: Pick<G, 'light'> = {
      light(...args) {
        events.push(args);
      },
    };
    const lamps = lighting(view as G, cam, fill);
    const g = onDeck(view as G, plan, lamps.collect);
    g.light(x, deck + 0.62, z, fixture, 0.38, 3.4);
    g.light(x + 100, deck + 1, z, fill, 1, 8);
    lamps.apply();
    assert.equal(events.length, 1);
    return events[0]!;
  };
  const near = sample(0),
    mid = sample(3),
    far = sample(7);
  assert.equal(near[3], fixture);
  assert.ok(Math.abs(near[1] - level - 0.62) < 1e-5);
  assert.ok(mid[4] < near[4] && mid[4] > far[4]);
  assert.equal(far[3], fill);
  assert.equal(far[4], 0.19);
  assert.deepEqual(sample(3), mid);
});
