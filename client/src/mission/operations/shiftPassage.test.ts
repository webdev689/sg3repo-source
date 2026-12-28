import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Point } from '../render/g.ts';
import { deck, opening, planExpedition, type ExpeditionPlan, type Hall } from './expeditionPlan.ts';
import { incline, onDeck } from './shiftGrades.ts';
import { wallKit } from './shiftKit.ts';
import { dressPassage, passage } from './shiftPassage.ts';
import { glazing } from './shiftReveal.ts';
import { elevation } from './shiftStrata.ts';
import { horizon } from './shiftVistas.ts';

const gradient = () => ({ addColorStop() {} });
globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    fillRect() {},
    drawImage() {},
    createLinearGradient: gradient,
    createRadialGradient: gradient,
  });
} as unknown as typeof OffscreenCanvas;

test('a corridor sight glass faces open air, matches its local horizon and never cuts into a seal or ramp', () => {
  const views = new Set<string>();
  for (let seed = 1; seed <= 18; seed++) {
    const plan = planExpedition(seed, 1);
    const glass = glazing(plan);
    for (const [id, hall] of plan.halls.entries()) {
      const { alongX, x, z } = hall;
      const across = (p: Point) => (alongX ? p[2] - z : p[0] - x);
      const along = (p: Point) => (alongX ? p[0] - x : p[2] - z);
      const ramp = elevation(plan, plan.rooms[hall.a]!.z) !== elevation(plan, plan.rooms[hall.b]!.z);
      const backs: number[] = [],
        panes: number[] = [];
      const view: Pick<G, 'tri' | 'quad' | 'rod' | 'box' | 'tile'> = {
        tri() {},
        quad() {},
        rod() {},
        box() {},
        tile(texture, a, b, c, _d, _uv, beyond) {
          if (texture === glass) panes.push(across(a));
          if (beyond === undefined) return;
          const facing = alongX ? (across(a) > 0 ? 'S' : 'N') : across(a) > 0 ? 'E' : 'W';
          assert.equal(texture, horizon(plan, facing));
          assert.equal(a[1], b[1]);
          assert.equal(across(a), across(c));
          assert.ok(Math.max(Math.abs(along(a)), Math.abs(along(b))) < (alongX ? hall.w : hall.d) / 2);
          backs.push(across(a));
        },
      };
      (ramp ? incline : passage)(onDeck(view as G, plan), hall, plan, id);
      assert.equal(backs.length, panes.length);
      if (!backs.length) continue;
      views.add(plan.district);
      assert.equal(backs.length, 1);
      assert.ok(!ramp && !plan.doors.some((d) => d.x === x && d.z === z));
      const front = panes[0]!,
        back = backs[0]!;
      assert.ok(front * back > 0 && Math.abs(front) > opening / 2 && Math.abs(back) > Math.abs(front) + 1);
      for (const other of [...plan.rooms, ...plan.halls]) {
        if (front * (alongX ? other.z - z : other.x - x) <= 0) continue;
        const gap = alongX
          ? Math.abs(other.x - x) - (other.w + hall.w) / 2
          : Math.abs(other.z - z) - (other.d + hall.d) / 2;
        assert.ok(gap > 0);
      }
    }
  }
  assert.equal(views.size, 9);
});

// Inspect the live fittings in their own local frame, before the grade is applied. The soldier
// capsule can stand 0.23 m from a wall. Keep a further 6 cm free at the camera and both door guides.
function fittings(plan: ExpeditionPlan, hall: Hall, id: number, service = false) {
  const seal = plan.doors.some((d) => d.x === hall.x && d.z === hall.z);
  const half = (hall.alongX ? hall.w : hall.d) / 2;
  const profile: number[] = [];
  const check = (a: Point, b: Point, r = 0) => {
    const x = Math.min(Math.abs(a[0]), Math.abs(b[0])) - r;
    const low = Math.min(a[1], b[1]) - deck - r,
      high = Math.max(a[1], b[1]) - deck + r;
    assert.ok(high < 0.06 || low > 4.39 || (x >= opening / 2 - 0.17 && a[0] * b[0] > 0));
    if (seal) assert.ok(Math.min(a[2], b[2]) - r > 0.92 || Math.max(a[2], b[2]) + r < -0.92);
    if (low > 4.39) profile.push(Math.round(x * 100), Math.round(low * 100));
  };
  const g: Pick<G, 'tri' | 'quad' | 'rod' | 'box' | 'tile'> = {
    tile(_art, a, _b, c) {
      check(a, c);
    },
    tri(a, b, c) {
      check(a, b);
      check(c, a);
    },
    quad(a, b, c, d) {
      check(a, c);
      check(b, d);
    },
    rod(a, b, r) {
      // A lengthwise cylinder ends at its own cap, including at the running gear of a door.
      if (a[0] === b[0] && a[1] === b[1]) {
        assert.ok(Math.abs(a[2]) <= half && Math.abs(b[2]) <= half);
        check([a[0], a[1] - r, a[2]], [b[0], b[1] + r, b[2]]);
      } else check(a, b, r);
    },
    box(x, y, z, w, h, d) {
      check([x - w / 2, y - h / 2, z - d / 2], [x + w / 2, y + h / 2, z + d / 2]);
    },
  };
  dressPassage(wallKit(g as G, 0, 0), hall, plan, id, undefined, service);
  return profile;
}

test('seeded overhead frames leave a clear lane through the full stroke of either door face', () => {
  const profiles = new Set<string>();
  for (let seed = 1; seed <= 21; seed++) {
    const plan = planExpedition(seed, 1);
    for (const [id, hall] of plan.halls.entries()) fittings(plan, hall, id);
    // Compare the silhouettes at identical dimensions and with no gate or floor change.
    const sample = { ...plan.halls[0]!, x: 0, z: 0, alongX: false, d: 13 };
    fittings({ ...plan, doors: [] }, sample, 0, true);
    for (let i = 0; i < 5; i++) {
      const a = fittings({ ...plan, doors: [] }, sample, i);
      assert.deepEqual(a, fittings({ ...plan, doors: [] }, sample, i));
      profiles.add(a.slice(0, 8).join('/'));
    }
  }
  assert.ok(profiles.size >= 6);
});

test('ramp tracks follow the floor even when both breaks coincide with doorways', () => {
  const shapes = new Set<number>();
  for (let seed = 1; seed <= 12; seed++) {
    const plan = planExpedition(seed, 1);
    for (const [id, h] of plan.halls.entries()) {
      if (h.alongX || elevation(plan, h.z - h.d / 2) === elevation(plan, h.z + h.d / 2)) continue;
      const breaks = plan.rises.filter((z) => Math.abs(z - h.z) < h.d / 2);
      shapes.add(breaks.length);
      const height = ([, y, z]: Point) => y - deck - elevation(plan, z);
      let tracks = 0;
      const view: Pick<G, 'box' | 'quad' | 'tile' | 'tri' | 'rod'> = {
        box(x, y, z, w, _, d) {
          if (height([x, y, z]) < 0.06) assert.ok(d < 1 || w >= 1, 'flat strip over a changing grade');
        },
        quad(a, b, c, d) {
          if (Math.abs(height(a) - 0.016) > 1e-6) return;
          for (const point of [b, c, d]) assert.ok(Math.abs(height(point) - 0.016) < 1e-6);
          assert.ok(!breaks.some((z) => z > Math.min(a[2], c[2]) && z < Math.max(a[2], c[2])));
          tracks++;
        },
        tile(_skin, a, _b, _c, d) {
          assert.ok(Math.abs(height(a) - height(d)) < 3.2, 'wall tile stretched over more than one course');
        },
        tri() {},
        rod() {},
      };
      incline(onDeck(view as G, plan), h, plan, id);
      assert.ok(tracks > 0);
    }
  }
  assert.deepEqual(shapes, new Set([0, 1, 2]));
});

test('doorway branches match the real exits at either end of each passage', () => {
  for (const seed of [1, 2, 3, 8]) {
    const plan = planExpedition(seed, 1);
    for (const [id, h] of plan.halls.entries()) {
      const marks = new Set<string>();
      const view: Pick<G, 'box' | 'quad' | 'tile' | 'tri' | 'rod'> = {
        box() {},
        tri() {},
        tile() {},
        rod() {},
        quad(a, _b, c) {
          if (a[1] > deck + 0.06) return;
          const dx = Math.abs(c[0] - a[0]),
            dz = Math.abs(c[2] - a[2]);
          if (Math.min(dx, dz) < 0.4 || Math.max(dx, dz) > 0.9) return;
          const end = h.alongX ? a[0] - h.x : a[2] - h.z;
          const side = h.alongX ? (a[2] < h.z ? 'N' : 'S') : a[0] < h.x ? 'W' : 'E';
          marks.add(Math.sign(end) + side);
        },
      };
      dressPassage(wallKit(view as G, h.x, h.z, h.alongX ? 'E' : 'N'), h, plan, id);
      const real = new Set<string>();
      for (const index of [h.a, h.b]) {
        const room = plan.rooms[index]!;
        const end = Math.sign(h.alongX ? room.x - h.x : room.z - h.z);
        for (const side of room.opens) if ((h.alongX ? 'NS' : 'EW').includes(side)) real.add(end + side);
      }
      assert.deepEqual(marks, real);
    }
  }
});
