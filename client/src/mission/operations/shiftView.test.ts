import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import type { Camera } from '../render/g.ts';
import { structure } from './expeditionGround.ts';
import { crosses, unsealed } from './expeditionPath.ts';
import { deck, opening, planExpedition, wall, type ExpeditionPlan, type Room } from './expeditionPlan.ts';
import { elevation } from './shiftStrata.ts';
import { sightlines } from './shiftView.ts';
import { lookout } from './shiftVistas.ts';

const sealed: ExpeditionState = {
  t: 2,
  powered: false,
  recovered: false,
  shortcut: false,
  opened: false,
  charge: null,
  warning: null,
  exit: { x: 0, z: 0, phase: 'locked', clock: 0, span: 0, radius: 6 },
  finds: [],
  use: null,
  outcome: null,
};
const unlocked = { ...sealed, powered: true, recovered: true, shortcut: true };
function eye(plan: ExpeditionPlan, x: number, z: number): Camera {
  return { x, z, y: deck + elevation(plan, z) + 1.62, yaw: 0, pitch: 0 };
}

test('crossing the first ramp lip keeps both landings visible without loading the blind exit around the corner', () => {
  const plan = planExpedition(1, 2);
  const ramp = plan.halls[0]!;
  const lip = ramp.z - ramp.d / 2;
  const release = plan.halls.findIndex((h) => h.alongX && h.z === plan.exit.z);
  assert.ok(release >= 0);
  for (const dz of [-0.6, -0.401, -0.399, 0, 0.399, 0.401, 0.6]) {
    const view = sightlines(eye(plan, ramp.x, lip + dz), plan, unlocked);
    assert.ok(view.rooms.has(ramp.a) && view.rooms.has(ramp.b));
    assert.ok(view.halls.has(0));
    assert.ok(!view.halls.has(release));
  }
});

test('a nearby seal prepares just the chamber it will reveal, without drawing it or following its exits', () => {
  for (const seed of [1, 5, 9, 14, 17]) {
    const plan = planExpedition(seed, 3);
    for (const door of plan.doors) {
      const h = plan.halls.find((hall) => hall.x === door.x && hall.z === door.z)!;
      for (const [from, to] of [
        [h.a, h.b],
        [h.b, h.a],
      ] as const) {
        const room = plan.rooms[from]!;
        const cam = eye(plan, door.x + Math.sign(room.x - door.x), door.z + Math.sign(room.z - door.z));
        const before = sightlines(cam, plan, sealed);
        assert.ok(before.rooms.has(from) && !before.rooms.has(to));
        assert.deepEqual(before.warmRooms, new Set([to]));
        for (const [id, hall] of plan.halls.entries()) {
          if (hall !== h && (hall.a === to || hall.b === to)) assert.ok(!before.halls.has(id));
        }
        const after = sightlines(cam, plan, unlocked);
        assert.ok(after.rooms.has(to));
        assert.equal(after.warmRooms.size, 0);
      }
    }
    for (const room of plan.rooms) {
      const cam = eye(plan, room.x, room.z);
      if (plan.doors.every((d) => Math.hypot(cam.x - d.x, cam.z - d.z) > 24))
        assert.equal(sightlines(cam, plan, sealed).warmRooms.size, 0);
    }
  }
});

test('open passages never cull a view through the collision plan, even beside a rail or at a change of grade', () => {
  for (const seed of [1, 14, 17]) {
    const plan = planExpedition(seed, 2);
    // Ignore furniture and elevation. Every clear plan ray must reach a submitted batch, even if
    // a crate or a rise will later hide it in the depth buffer.
    const walls = structure(plan).filter((piece) => piece.w === wall || piece.d === wall);
    for (const h of plan.halls) {
      for (const side of [-1, 0, 1]) {
        const cam = eye(
          plan,
          h.x + side * (h.alongX ? h.w / 2 - 0.5 : 2.48),
          h.z + side * (h.alongX ? 2.48 : h.d / 2 - 0.5),
        );
        const visible = sightlines(cam, plan, unlocked);
        for (const key of ['rooms', 'halls'] as const) {
          for (const [id, target] of plan[key].entries()) {
            if (visible[key].has(id)) continue;
            for (const t of [-0.46, 0, 0.46]) {
              const point = { x: target.x + t * target.w, z: target.z - t * target.d };
              if (Math.hypot(point.x - cam.x, point.z - cam.z) >= 52) continue;
              assert.ok(
                walls.some((w) => crosses(w, cam, point)),
                `seed ${seed}, hidden ${key} ${id}`,
              );
            }
          }
        }
      }
    }
  }
});

test('a window needs a clear face past offset wings and the passages between them', () => {
  const plan = planExpedition(2, 1);
  const room: Room = { id: 0, role: 'store', name: 'Stores', x: 0, z: 0, w: 24, d: 24, h: 10, opens: ['S'], cover: [] };
  // The northern wall carries the evidence. A neighbour blocks the west, leaving only the east.
  const west = { ...room, id: 1, x: -40 };
  const annex = { ...room, id: 2, x: 40, z: 34, d: 54 };
  const floor = { ...plan, rooms: [room, west, annex], halls: [] };
  assert.equal(lookout(room, floor), undefined);
  // Move the centre nearer but narrow the wing until its full footprint clears the bay.
  const small = { ...annex, z: 23, d: 12 };
  assert.equal(lookout(room, { ...floor, rooms: [room, west, small] }), 'E');
  const rooms = [room, west, { ...annex, z: -42, d: 24 }, { ...annex, id: 3, z: 42, d: 24 }];
  assert.equal(lookout(room, { ...floor, rooms }), 'E');
  const link = { a: 2, b: 3, x: 40, z: 0, w: opening, d: 60, h: 7.5, alongX: false };
  assert.equal(lookout(room, { ...floor, rooms, halls: [link] }), undefined);
});

test('clear rays to the ends of a window stay drawn while the eye crosses a jamb', () => {
  for (const seed of [1, 5, 9]) {
    const plan = planExpedition(seed, 2);
    const walls = structure(plan).filter((w) => w.w === wall || w.d === wall);
    const targets = plan.rooms.flatMap((r) => {
      const face = lookout(r, plan);
      if (!face) return [];
      const across = face === 'E' || face === 'W';
      const sign = face === 'E' || face === 'S' ? 1 : -1;
      const edge = sign * (((across ? r.w : r.d) - wall) / 2 - 0.05);
      const half = Math.min(6.8, (across ? r.d : r.w) / 2 - 3.5) - 0.35;
      return [-half, half].map((u) => ({ id: r.id, x: r.x + (across ? edge : u), z: r.z + (across ? u : edge) }));
    });
    assert.ok(targets.length > 0);
    const collar = wall / 2 + 0.1;
    for (const h of plan.halls) {
      for (const end of [-1, 1]) {
        for (const step of [-0.001, 0.001]) {
          const offset = end * ((h.alongX ? h.w : h.d) / 2 - collar + step);
          for (const edge of [-2.76, 2.76]) {
            const cam = eye(plan, h.x + (h.alongX ? offset : edge), h.z + (h.alongX ? edge : offset));
            const visible = sightlines(cam, plan, unlocked);
            for (const t of targets) {
              if (visible.rooms.has(t.id) || Math.hypot(cam.x - t.x, cam.z - t.z) >= 52) continue;
              assert.ok(
                walls.some((w) => crosses(w, cam, t)),
                `seed ${seed}, missing bay ${t.id}`,
              );
            }
          }
        }
      }
    }
  }
});

test('camera rejection retains forward doors at wide, tall and rolled aspects and skips hidden branches', () => {
  let saved = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const plan = planExpedition(seed, 2);
    for (const [i, h] of plan.halls.entries()) {
      for (const id of [h.a, h.b]) {
        const r = plan.rooms[id]!;
        const forward = Math.atan2(h.x - r.x, r.z - h.z);
        const cam = eye(plan, r.x, r.z);
        const all = sightlines(cam, plan, unlocked);
        for (const size of [
          [1920, 800],
          [360, 840],
          [768, 432],
        ] as const) {
          const visible = sightlines({ ...cam, yaw: forward, roll: 0.26, pitch: 0.09 }, plan, unlocked, size);
          assert.ok(visible.halls.has(i));
          assert.ok(visible.rooms.has(id === h.a ? h.b : h.a));
          const rear = sightlines({ ...cam, yaw: forward + Math.PI }, plan, unlocked, size);
          if (!rear.halls.has(i)) saved++;
          assert.ok(rear.rooms.size <= all.rooms.size);
        }
      }
    }
  }
  assert.ok(saved > 500);
});

test('the opposite chamber remains visible through a closing shutter without reopening the route', () => {
  for (let seed = 1; seed < 31; seed++) {
    const plan = planExpedition(seed, 0);
    const door = plan.doors.find((d) => d.kind === 'relay')!;
    const hall = plan.halls.find((h) => h.x === door.x && h.z === door.z)!;
    const closed = {
      ...unlocked,
      incident: { job: 0 as const, spent: true, isolated: false, intake: false, age: 12.2 },
    };
    for (const sign of [-1, 1]) {
      const camera = eye(plan, door.x + (hall.alongX ? 2 * sign : 0), door.z + (hall.alongX ? 0 : 2 * sign));
      const moving = sightlines(camera, plan, closed, undefined, door);
      assert.ok(moving.rooms.has(hall.a) && moving.rooms.has(hall.b));
      assert.equal(unsealed(door, closed), false);
      const locked = sightlines(camera, plan, closed);
      assert.notEqual(locked.rooms.has(hall.a), locked.rooms.has(hall.b));
    }
  }
});
