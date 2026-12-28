import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignment, crosses, directions } from './expeditionPath.ts';
import { shiftStores } from './shiftStorage.ts';
import { footprint } from './shiftClearance.ts';
import { structure } from './expeditionGround.ts';
import { deck, opening, planExpedition } from './expeditionPlan.ts';
import { gallery, galleryParts } from './shiftGalleries.ts';
import { elevation } from './shiftStrata.ts';
import type { XZ } from './land.ts';
const locked = { powered: false, recovered: false, shortcut: false };
const open = { powered: true, recovered: true, shortcut: true };

test('a soldier in a gate corridor must stay on the accessible side of the door', () => {
  for (let n = 0; n < 100; n++) {
    const plan = planExpedition(n, 1),
      path = directions(plan);
    for (const door of plan.doors) {
      const h = plan.halls.find((h) => h.x === door.x && h.z === door.z)!;
      const a = plan.rooms[h.a]!,
        b = plan.rooms[h.b]!;
      const axis = h.alongX ? 'x' : 'z';
      const near = { ...door, [axis]: door[axis] + Math.sign(a[axis] - door[axis]) * 1.5 };
      const far = { ...door, [axis]: door[axis] - Math.sign(a[axis] - door[axis]) * 1.5 };
      // The return has a long way round once power is up. Here all doors are shut.
      assert.deepEqual(path(near, b, locked), [], n + ' / ' + door.kind);
      assert.deepEqual(path(far, a, locked), []);
      assert.ok(path(near, a, locked).length);
      assert.ok(path(far, b, locked).length);
      assert.ok(path(near, b, open).length);
    }
  }
});

test('directions from the far side of cover never ask a soldier to walk through it', () => {
  for (let seed = 0; seed < 48; seed++) {
    const p = planExpedition(seed, 1),
      route = directions(p);
    for (const room of p.rooms)
      for (const c of room.cover) {
        const x = c.x + Math.sign(c.x - room.x) * (c.w / 2 + 0.55);
        const z = c.z + Math.sign(c.z - room.z) * (c.d / 2 + 0.55);
        for (const start of [
          { x, z: c.z },
          { x: c.x, z },
          { x, z },
        ]) {
          const path = route(start, room, open);
          assert.ok(path.length);
          let from = start;
          for (const [tx, tz] of path) {
            for (let j = 0; j <= 16; j++) {
              const u = j / 16;
              const dx = Math.abs(from.x * (1 - u) + tx * u - c.x);
              const dz = Math.abs(from.z * (1 - u) + tz * u - c.z);
              assert.ok(dx >= c.w / 2 + 0.36 || dz >= c.d / 2 + 0.36, seed + ' / ' + room.name + ' / ' + c.kind);
            }
            from = { x: tx, z: tz };
          }
        }
      }
  }
});

test('the route stays outside cover when the soldier is closer than the preferred cushion', () => {
  for (let seed = 1; seed <= 96; seed++) {
    const plan = planExpedition(seed, 1);
    const route = directions(plan);
    for (const room of plan.rooms)
      for (const c of room.cover) {
        const x = c.x + Math.sign(c.x - room.x) * (c.w / 2 + 0.39);
        const z = c.z + Math.sign(c.z - room.z) * (c.d / 2 + 0.39);
        const part = shiftStores(plan).find((s) => s.room === room)?.part;
        const fitted = part && footprint(part);
        for (const [start, via] of [
          [
            { x: c.x, z },
            { x: room.x, z },
          ],
          [
            { x, z: c.z },
            { x, z: room.z },
          ],
        ] as const) {
          const path = route(start, room, open);
          if (!fitted || !crosses(fitted, start, via, 0.23)) {
            assert.deepEqual(path[0], [via.x, via.z]);
          } else if (!crosses(fitted, start, start, 0.23)) {
            // A fixture on this axis makes the nominal turn impossible.
            let from: XZ = start;
            assert.deepEqual(path.at(-1), [room.x, room.z]);
            for (const [u, v] of path) {
              const to = { x: u, z: v };
              assert.ok(!crosses(c, from, to, 0.23) && !crosses(fitted, from, to, 0.23));
              from = to;
            }
          }
        }
      }
  }
});

test('a missed jump leaves a walkable route out between the platforms, including to nearby loot', () => {
  for (let seed = 1; seed <= 72; seed++) {
    const plan = planExpedition(seed, 1);
    const route = directions(plan);
    const room = plan.rooms.find((room) => room.crossing)!;
    const { pads } = room.crossing!;
    const goals = [room, plan.exit, ...plan.finds.filter((f) => f.z === room.z && Math.abs(f.x - room.x) <= 5)];
    for (const pad of pads) {
      function check(start: XZ, clearance: number) {
        for (const goal of goals) {
          const path = route(start, goal, locked);
          assert.deepEqual(path.at(-1), [goal.x, goal.z]);
          let from = start;
          for (const [x, z] of path) {
            for (const obstacle of pads) {
              // On top, the first step can leave the platform underfoot.
              if (from === pad && obstacle === pad) continue;
              assert.ok(!crosses(obstacle, from, { x, z }, clearance), seed + ' / ' + room.name);
            }
            from = { x, z };
          }
        }
      }
      check(pad, 0.36);
      for (const side of [-1, 1]) {
        for (const gap of [0.25, 0.55]) {
          const x = pad.x + side * (pad.w / 2 + gap);
          const z = pad.z + side * (pad.d / 2 + gap);
          const clearance = Math.min(gap - 0.01, 0.36);
          check({ x, z: pad.z }, clearance);
          check({ x: pad.x, z }, clearance);
          check({ x, z }, clearance);
        }
      }
    }
    assert.deepEqual(route(pads.at(-1)!, plan.box, locked), []);
  }
});

test('on reaching a case from either side, do not send the soldier back through the room', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 2147483647]) {
    const plan = planExpedition(seed, 1);
    const route = directions(plan);
    const target = plan.finds.find((f) => f.kind === 'weapon')!;
    for (const dz of [-3.1, 3.1])
      assert.deepEqual(route({ x: target.x, z: target.z + dz }, target, open), [[target.x, target.z]]);
  }
});

test('turning toward loot at a threshold clears the jamb on both sides of the hall', () => {
  for (let seed = 0; seed < 12; seed++) {
    const plan = planExpedition(seed, 1);
    const route = directions(plan);
    const solids = structure(plan);
    for (const find of plan.finds) {
      const room = plan.rooms.find((r) => r.z === find.z && Math.abs(find.x - r.x) < r.w / 2)!;
      for (const side of room.opens) {
        if (side !== 'N' && side !== 'S') continue;
        for (const sign of [-1, 1]) {
          let from = {
            x: room.x + sign * (opening / 2 - 0.25),
            z: room.z + (side === 'N' ? -1 : 1) * (room.d / 2 - 0.01),
          };
          const path = route(from, find, open);
          assert.deepEqual(path.at(-1), [find.x, find.z]);
          for (const [x, z] of path) {
            assert.ok(!solids.some((c) => crosses(c, from, { x, z }, 0.23)), seed + ' / ' + room.name);
            from = { x, z };
          }
        }
      }
    }
  }
});

test('approaching either branch of the relay circuit keeps the compass ahead across the threshold', () => {
  for (let seed = 1; seed <= 90; seed++) {
    const plan = planExpedition(seed, 1);
    const route = directions(plan);
    const fork = plan.rooms[1]!;
    const branches = plan.halls.filter((h) => h.a === fork.id && h.b !== 0);
    assert.equal(branches.length, 2);
    for (const h of branches) {
      const next = plan.rooms[h.b]!;
      const dx = Math.sign(next.x - fork.x);
      const dz = Math.sign(next.z - fork.z);
      for (const step of [-1, 0, 1]) {
        const x = fork.x + dx * (fork.w / 2 + step);
        const z = fork.z + dz * (fork.d / 2 + step);
        const path = route({ x, z }, plan.relay, locked);
        assert.deepEqual(path[0], [next.x, next.z], seed + ' / ' + next.name + ' / ' + step);
      }
    }
  }
});

test('the nearest way home only wins after the inside latch is opened', () => {
  for (let seed = 1; seed <= 90; seed++) {
    const plan = planExpedition(seed, 1);
    const route = directions(plan);
    const latch = plan.rooms.find((r) => r.role === 'release')!;
    const x = latch.x + Math.sign(plan.exit.x - latch.x) * (latch.w / 2 - 1);
    const from = { x, z: latch.z };
    const detour = route(from, plan.exit, { ...open, shortcut: false });
    assert.ok(detour.length > 1);
    assert.deepEqual(detour.at(-1), [plan.exit.x, plan.exit.z]);
    assert.deepEqual(route(from, plan.exit, open), [[plan.exit.x, plan.exit.z]]);
  }
});

test('the way under a court clears the lift skirt, its projecting pier and the outer stair tread', () => {
  let checked = 0;
  for (let seed = 1; seed <= 36; seed++) {
    const plan = planExpedition(seed, 1),
      path = directions(plan);
    const room = plan.rooms.find((r) => r.form === 'court')!;
    const { side, approach } = gallery(room, plan);
    const height = deck + elevation(plan, room.z);
    const solids = [...room.cover, ...galleryParts(plan).filter((part) => part.y - part.h / 2 < height + 1.85)];
    for (const u of [8.292, 9.5, 10.08, 11.88, 12.22, 13.28]) {
      for (const v of [-7.7, -7.97, -8.12, 8.4, 8.59]) {
        const x = room.x + u * side,
          z = room.z + v * approach;
        if (
          solids.some((part) => Math.abs(x - part.x) < part.w / 2 + 0.237 && Math.abs(z - part.z) < part.d / 2 + 0.237)
        )
          continue;
        const start = { x, z, motion: { height } };
        let from: XZ = start;
        for (const [tx, tz] of path(start, room, open)) {
          const to = { x: tx, z: tz };
          assert.ok(!solids.some((part) => crosses(part, from, to, 0.23)), [seed, u, v].join(' / '));
          from = to;
        }
        assert.deepEqual(from, { x: room.x, z: room.z });
        checked++;
      }
    }
  }
  assert.ok(checked > 400);
});

test('split feed starts at the breaker and lets a second soldier take the closer reachable relay', () => {
  for (let seed = 19; seed <= 27; seed++) {
    const plan = planExpedition(seed, 1),
      path = directions(plan);
    const incident = { job: 2 as const, isolated: false, panel: plan.rooms[1]!, intake: false, spent: false };
    const state = {
      ...locked,
      incident,
      exit: { ...plan.exit, phase: 'locked' as const, radius: 8, span: 45, clock: 0 },
    };
    const route = (a: XZ, b: XZ) => path(a, b, state);
    assert.equal(assignment(plan, state, plan.landing, route).goal, 'panel');
    assert.equal(assignment(plan, state, plan.relay, route).goal, 'relay');
    assert.equal(
      assignment(plan, state, plan.landing, (a, b) => (b === incident.panel ? [] : route(a, b))).goal,
      'relay',
    );
    assert.equal(assignment(plan, { ...state, powered: true }, plan.relay, route).goal, 'panel');
    assert.equal(
      assignment(plan, { ...state, incident: { ...incident, isolated: true } }, plan.landing, route).goal,
      'relay',
    );
  }
});

test('a wall fitting can block the nominal exit while a corner crate blocks a detour to the room centre', () => {
  for (const [seed, id, x, z] of [
    [60, 21, -47.24, 11.06],
    [1, 15, -51.36, -8.94],
    [44, 12, 31.74, -204.29],
  ] as const) {
    const plan = planExpedition(seed, 0);
    const route = directions(plan);
    const { room, part, find } = shiftStores(plan).find((s) => s.room.id === id)!;
    assert.ok(part);
    // Project the actual local collider into world axes independently of
    // the route planner. This includes a locker mounted on a west wall.
    const c = Math.abs(Math.cos(part.yaw));
    const s = Math.abs(Math.sin(part.yaw));
    const body = { x: part.x, z: part.z, w: part.w * c + part.d * s, d: part.w * s + part.d * c };
    const obstacles = [...room.cover, body];
    for (const destination of [plan.landing, find]) {
      let from: XZ = { x, z };
      const path = route(from, destination, open);
      assert.deepEqual(path.at(-1), [destination.x, destination.z]);
      for (const [u, v] of path) {
        const to = { x: u, z: v };
        assert.ok(!obstacles.some((o) => crosses(o, from, to, 0.23)), seed + ' / ' + room.name);
        from = to;
      }
    }
  }
});
