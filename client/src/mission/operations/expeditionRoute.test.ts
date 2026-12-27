import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directions } from './expeditionPath.ts';
import { planExpedition } from './expeditionPlan.ts';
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
        assert.deepEqual(route({ x: c.x, z }, room, open)[0], [room.x, z]);
        assert.deepEqual(route({ x, z: c.z }, room, open)[0], [x, room.z]);
      }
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
