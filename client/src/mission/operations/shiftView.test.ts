import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ExpeditionState } from '../../rules/operation.ts';
import type { Camera } from '../render/g.ts';
import { structure } from './expeditionGround.ts';
import { crosses } from './expeditionPath.ts';
import { deck, planExpedition, wall, type ExpeditionPlan } from './expeditionPlan.ts';
import { elevation } from './shiftStrata.ts';
import { sightlines } from './shiftView.ts';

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
