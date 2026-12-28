import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import type { G, Point } from '../render/g.ts';
import { box, FLOATS, rod, roundly } from '../render/geometry.ts';
import { directions } from './expeditionPath.ts';
import { deck, opening, planExpedition, wall, type Room } from './expeditionPlan.ts';
import { contractOf } from './shiftContract.ts';
import { wallKit } from './shiftKit.ts';
import { wells } from './shiftLookthrough.ts';
import { floors, elevation } from './shiftStrata.ts';
import { streetFront } from './shiftStreet.ts';
import { sightlines } from './shiftView.ts';
import { movingWorks, worksHall } from './shiftWorksHall.ts';

const sealed = { powered: false, recovered: false, shortcut: false };
const fresh: ExpeditionState = {
  ...sealed,
  t: 0,
  opened: false,
  charge: null,
  warning: null,
  finds: [],
  use: null,
  outcome: null,
  exit: { x: 0, z: 0, phase: 'locked', clock: 0, span: 0, radius: 6 },
};
const halls = ['hold', 'sluice', 'grove', 'ring', 'street', 'array', 'theatre', 'shaft'];
const examples = [109, 112, 110, 111, 115, 117, 120, 119];

test('all eight halls stand on the loading circuit with a clear four-way approach', () => {
  const sizes = new Set<number>();
  let extended = 0,
    descents = 0,
    streets = 0,
    served = 0;
  for (let seed = 1; seed <= 540; seed++) {
    const plan = planExpedition(seed, seed % 5);
    const job = contractOf(seed);
    const rooms = plan.rooms.filter((r) => !!r.landmark);
    if (!job) {
      assert.deepEqual(rooms, []);
      continue;
    }
    if (job === 8) {
      assert.equal(floors(plan), 4);
      descents++;
    }
    if (plan.rooms.some((r) => r.x * plan.release.x < 0 && r.z > 0)) streets++;
    if (plan.rooms.some((r) => r.x * plan.release.x < 0 && Math.abs(r.x) > 154)) extended++;
    assert.equal(rooms.length, 1, 'survey ' + seed);
    const r = rooms[0]!;
    served++;
    assert.equal(r.landmark, halls[job - 1]);
    assert.ok(!r.crossing && !r.form);
    assert.ok(directions(plan)(plan.landing, r, sealed).length);
    sizes.add(r.w);
    for (const pier of r.cover) {
      const x = Math.abs(pier.x - r.x),
        z = Math.abs(pier.z - r.z);
      assert.ok(pier.pier && pier.h <= r.h);
      assert.ok(x - pier.w / 2 > opening / 2 + 1 && z - pier.d / 2 > opening / 2 + 1);
      assert.ok(x + pier.w / 2 + wall < r.w / 2 && z + pier.d / 2 + wall < r.d / 2);
    }
  }
  assert.ok(descents > 30 && extended > 20 && streets > 20 && served > 300);
  assert.ok(sizes.has(48) && sizes.has(56) && sizes.has(64));
});

test('inspection shafts never cross or share a wall and keep the view open from either sill', () => {
  let multi = 0,
    sloped = 0;
  for (let seed = 109; seed <= 352; seed++) {
    const plan = planExpedition(seed, 1);
    const views = wells(plan);
    const ends = views.flatMap((w) => [w.a, w.b]);
    assert.ok(views.length <= 3);
    assert.equal(ends.length, new Set(ends).size);
    if (views.length > 1) multi++;
    for (const w of views) {
      for (const h of [...views, ...plan.halls]) {
        if (w === h) continue;
        assert.ok(Math.abs(w.x - h.x) * 2 >= w.w + h.w || Math.abs(w.z - h.z) * 2 >= w.d + h.d);
      }
      if (w.rise !== 0) sloped++;
      for (const id of [w.a, w.b]) {
        const r = plan.rooms[id]!;
        const next = id === w.a ? w.b : w.a;
        const sign = id === w.a ? 1 : -1;
        const cam = {
          x: r.x + (w.alongX ? sign * (r.w / 2 - 1) : 0),
          y: deck + elevation(plan, r.z) + 1.6,
          z: r.z + (w.alongX ? 0 : sign * (r.d / 2 - 1)),
          yaw: 0,
          pitch: 0,
        };
        assert.ok(sightlines(cam, plan, fresh).rooms.has(next));
        assert.ok(!r.opens.includes(id === w.a ? w.near : w.far));
      }
    }
  }
  assert.ok(multi > 0 && sloped > 0);
});

globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({ fillRect() {} });
} as unknown as typeof OffscreenCanvas;

// Use the renderer's packed corners, so a tip that overhangs a ramp can't
// pass simply because its origin is still inside the hall.
function bounds(r: Room) {
  const scratch: number[] = [];
  let count = 0;
  let sum = 0;
  let low = Infinity,
    high = -Infinity;
  function point(x: number, y: number, z: number) {
    assert.ok(Number.isFinite(x + y + z));
    assert.ok(Math.abs(x - r.x) <= r.w / 2 + 0.02 && Math.abs(z - r.z) <= r.d / 2 + 0.02);
    low = Math.min(low, y - deck);
    high = Math.max(high, y - deck);
    sum += x * 5 + y * 7 + z * 11;
    count++;
  }
  function face(...corners: Point[]) {
    for (const a of corners) point(...a);
  }
  function packed() {
    for (let i = 0; i < scratch.length; i += FLOATS) point(scratch[i]!, scratch[i + 1]!, scratch[i + 2]!);
    scratch.length = 0;
  }
  const calls: Pick<G, 'box' | 'tri' | 'quad' | 'rod' | 'tile'> = {
    box(...args) {
      box(scratch, ...args);
      packed();
    },
    tri(a, b, c) {
      face(a, b, c);
    },
    quad(a, b, c, d) {
      face(a, b, c, d);
    },
    rod(a, b, r, col, sides) {
      assert.notDeepEqual(a, b);
      rod(scratch, a, b, r, col, roundly(r, sides));
      packed();
    },
    tile(_, a, b, c, d) {
      face(a, b, c, d);
    },
  };
  const g = calls as G;
  return { g, k: wallKit(g, r.x, r.z), result: () => ({ count, sum, low, high }) };
}

test('each mechanism has a repeatable pose without a moving solid across the approach', () => {
  for (const [i, seed] of examples.entries()) {
    const plan = planExpedition(seed, 2);
    const room = plan.rooms.find((r) => r.landmark)!;
    assert.equal(room.landmark, halls[i]);
    const fixed = bounds(room);
    worksHall(fixed.k, room, plan);
    if (room.landmark === 'street') for (const [index, c] of room.cover.entries()) streetFront(fixed.g, c, index, seed);
    const measured = fixed.result();
    assert.ok(
      measured.low >= -0.02 && measured.high < room.h + 0.06 && measured.count > 100,
      JSON.stringify({ seed, measured }),
    );
    const pose = (t: number) => {
      const moving = bounds(room);
      movingWorks(moving.k, room, plan, t);
      const result = moving.result();
      assert.ok(result.high < room.h && result.low >= -0.02);
      if (room.landmark !== 'sluice' && room.landmark !== 'grove') assert.ok(result.low > 5.8);
      return result;
    };
    assert.deepEqual(pose(0), pose(0));
    assert.notDeepEqual(pose(1), pose(0));
    for (const t of [4.1, 9.2, 14.4, 28.1]) pose(t);
  }
});
