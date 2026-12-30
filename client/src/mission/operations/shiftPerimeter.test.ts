import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Point } from '../render/g.ts';
import { deck, planExpedition } from './expeditionPlan.ts';
import { elevation } from './shiftStrata.ts';
import { gallery, galleryParts } from './shiftGalleries.ts';
import { exposed } from './shiftPerimeter.ts';
import { passageFace } from './shiftPassage.ts';
import { perimeter } from './shiftSpan.ts';
import { projectLight } from './shiftDaylight.ts';
import { reflection, reach } from './shiftLake.ts';
import { amber, wallKit } from './shiftKit.ts';

test('the perimeter takes one unblocked, level wall and never occupies a door or a landing', () => {
  const sides = new Set<string>();
  for (let seed = 0; seed < 2048; seed++) {
    const plan = planExpedition(seed, seed % 5);
    const walks = plan.halls.filter((hall) => hall.exterior);
    assert.equal(walks.length, 1, 'survey ' + seed);
    const hall = walks[0]!;
    assert.ok(exposed(hall, plan, hall.exterior!));
    const face = passageFace(hall, plan, plan.halls.indexOf(hall));
    assert.equal(face.side, 0);
    assert.equal(face.chase, 0);
    assert.equal(elevation(plan, plan.rooms[hall.a]!.z), elevation(plan, plan.rooms[hall.b]!.z));
    assert.ok(!plan.doors.some((door) => door.x === hall.x && door.z === hall.z));
    const k = perimeter({} as G, hall, plan);
    sides.add(plan.site + k.side);
    const source = projectLight(plan, -1 - plan.halls.indexOf(hall), k, (hall.alongX ? hall.w : hall.d) / 2);
    assert.equal(source.at(-1), 0);
    const rooms = plan.rooms.filter((room) => room.form === 'court');
    assert.equal(rooms.length, 1);
    const room = rooms[0]!;
    assert.ok(!room.crossing);
    const floor = deck + elevation(plan, room.z);
    const parts = galleryParts(plan);
    assert.equal(parts.filter((part) => part.hoist).length, 1);
    assert.equal(parts.filter((part) => part.stair).length, 4);
    for (const part of parts) {
      const u = Math.abs(part.x - room.x),
        v = Math.abs(part.z - room.z);
      assert.ok(u + part.w / 2 < room.w / 2 && v + part.d / 2 < room.d / 2);
      if (part.y - part.h / 2 < floor + 1.85) {
        assert.ok(u - part.w / 2 > 2.9 && v - part.d / 2 > 2.9);
      }
    }
    const { locker } = gallery(room, plan);
    assert.ok(parts.some((part) => part.x === room.x + locker.u && part.z === room.z + locker.v));
    if (seed < 128) {
      const other = planExpedition(seed, (seed + 2) % 5);
      assert.deepEqual(galleryParts(other), parts);
      assert.deepEqual(
        other.halls.find((h) => h.exterior),
        hall,
      );
    }
  }
  assert.equal(sides.size, 12);
});

test('mine reflections follow the eye, stay on the flood and change with the district and time', () => {
  const hues = new Set<unknown>();
  for (const seed of [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35, 38, 41, 44]) {
    const plan = planExpedition(seed, 0);
    const hall = plan.halls.find((h) => h.exterior)!;
    const half = (hall.alongX ? hall.w : hall.d) / 2;
    const draw = (x: number, t: number) => {
      const points: Point[] = [];
      const frame: Pick<G, 'cam' | 'quad'> = {
        cam: { x, y: deck + 1.61, z: 0.64, yaw: 0, pitch: 0 },
        quad(a, b, c, d, col) {
          points.push(a, b, c, d);
          hues.add(col);
        },
      };
      reflection(wallKit(frame as G, 0, 0), plan, half, t);
      return points;
    };
    const near = draw(0, 0);
    assert.ok(near.length > 120);
    for (const [x, y, z] of near) {
      assert.ok(Math.abs(x) < half && z < 0 && z > -reach);
      assert.ok(Math.abs(y - (deck - 1.84 + 0.014)) < 0.0001);
    }
    assert.deepEqual(draw(0, 0), near);
    assert.notDeepEqual(draw(0, 1), near);
    assert.notDeepEqual(draw(1, 0), near);
    assert.deepEqual(draw(30, 0), []);
  }
  assert.equal(hues.size, 12);
});

test('the paired hoist lamps travel on the water at the mirror projection of the moving car', () => {
  const plan = planExpedition(2, 0);
  const sample = (car: number, eye: number) => {
    const points: number[] = [];
    const frame: Pick<G, 'cam' | 'quad'> = {
      cam: { x: eye, y: deck + 1.61, z: 0.64, yaw: 0, pitch: 0 },
      quad(a, b, c, d, colour) {
        if (colour !== amber) return;
        for (const [x, y, z] of [a, b, c, d]) {
          assert.ok(z < 0 && z > -reach && Math.abs(x) < 6 && y < deck);
          points.push(x);
        }
      },
    };
    reflection(wallKit(frame as G, 0, 0), plan, 6, 0, car);
    assert.ok(points.length > 0);
    return points.reduce((a, b) => a + b) / points.length;
  };
  const ratio = (1.61 + 1.84) / (1.61 + 1.84 + 2.94 + 1.84);
  assert.ok(Math.abs(sample(1, 0) - sample(-1, 0) - 2 * ratio) < 1e-6);
  assert.ok(Math.abs(sample(0, 1) - sample(0, 0) - (1 - ratio)) < 1e-6);
});
