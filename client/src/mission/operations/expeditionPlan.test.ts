import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findsAt } from '../../../../shared/missionPay.ts';
import { planExpedition, opening, workplaces } from './expeditionPlan.ts';
import { directions } from './expeditionPath.ts';
import { structure } from './expeditionGround.ts';

const shut = { powered: false, recovered: false, shortcut: false };
const power = { ...shut, powered: true };
const roll = { ...power, recovered: true };
const home = { ...roll, shortcut: true };

test('interior plans repeat byte for byte and level changes leave the rooms in place', () => {
  for (const seed of [1, 2, 3, 20344, 0x7fffffff]) {
    const p = planExpedition(seed, 1);
    assert.deepEqual(planExpedition(seed, 1), p);
    assert.deepEqual(planExpedition(seed, 4).rooms, p.rooms);
  }
});

test('4,096 shifts keep working circuits, an isolated recorder, a real shortcut and clear firing lanes', () => {
  const shapes = new Set<string>();
  for (let seed = 0; seed < 4096; seed++) {
    const p = planExpedition(seed, seed % 5),
      route = directions(p);
    const { rooms, halls, doors, landing, relay, roll: desk, release, box, exit, finds } = p;
    shapes.add(JSON.stringify(halls.map(({ a, b, alongX }) => [a, b, alongX])));
    assert.equal(new Set(rooms.map((r) => r.name)).size, rooms.length);
    assert.equal(doors.length, 3);
    assert.ok(halls.length >= rooms.length + 1);
    assert.ok(route(landing, relay, shut).length);
    for (const goal of [desk, box, release]) assert.equal(route(landing, goal, shut).length, 0);
    assert.ok(route(relay, desk, power).length);
    assert.ok(route(desk, release, power).length);
    assert.equal(route(desk, box, power).length, 0);
    assert.ok(route(desk, box, roll).length);
    assert.ok(route(box, release, roll).length);
    assert.ok(route(desk, exit, roll).length);
    function metres(points: [number, number][]) {
      let at = desk;
      return points.reduce((sum, [x, z]) => {
        const step = Math.hypot(at.x - x, at.z - z);
        at = { x, z };
        return sum + step;
      }, 0);
    }
    const difference =
      metres(route(desk, exit, roll)) - metres([...route(desk, release, roll), ...route(release, exit, home)]);
    assert.ok(difference >= 72 && difference <= 84);
    assert.ok(route(release, exit, roll).length > 2);
    assert.deepEqual(route(release, exit, home), [[exit.x, exit.z]]);
    assert.equal(rooms.filter((r) => !route(r, exit, home).length).length, 0);
    for (const r of rooms) {
      for (const c of r.cover) {
        const dx = Math.abs(c.x - r.x),
          dz = Math.abs(c.z - r.z);
        assert.ok(dx + c.w / 2 < r.w / 2 && dz + c.d / 2 < r.d / 2);
        assert.ok(dx - c.w / 2 > opening / 2 && dz - c.d / 2 > opening / 2);
      }
      if (r.opens.length === 1 && r.role !== 'box') assert.ok(finds.some((f) => Math.hypot(f.x - r.x, f.z - r.z) <= 5));
    }
    for (const h of halls) {
      assert.equal(h.alongX ? h.d : h.w, opening);
      assert.ok((h.alongX ? h.w : h.d) > 0);
    }
    const spaces = [...rooms, ...halls];
    for (const [i, a] of spaces.entries())
      for (let j = i + 1; j < spaces.length; j++) {
        const b = spaces[j]!;
        assert.ok(Math.abs(a.x - b.x) * 2 >= a.w + b.w || Math.abs(a.z - b.z) * 2 >= a.d + b.d);
      }
    for (const kind of ['shards', 'alloy'] as const)
      assert.equal(finds.filter((f) => f.kind === kind).length, findsAt(seed % 5)[kind]);
    assert.equal(finds.filter((f) => f.kind === 'weapon').length, 1);
    assert.equal(finds.at(-1)!.x, box.x + 4);
  }
  assert.ok(shapes.size >= 40, String(shapes.size));
});

test('the solid hull leaves both halves of every corridor physically open to its gate', () => {
  for (let seed = 0; seed < 96; seed++) {
    const plan = planExpedition(seed, 1);
    const walls = structure(plan);
    for (const h of plan.halls) {
      const a = plan.rooms[h.a]!,
        b = plan.rooms[h.b]!;
      for (const wall of walls) {
        const dx = Math.max(0, Math.abs(wall.x - (a.x + b.x) / 2) - Math.abs(b.x - a.x) / 2);
        const dz = Math.max(0, Math.abs(wall.z - (a.z + b.z) / 2) - Math.abs(b.z - a.z) / 2);
        assert.ok(dx >= wall.w / 2 + 2.9 || dz >= wall.d / 2 + 2.9);
      }
    }
  }
});

test('each workplace adds a usable service loop without bypassing isolation or increasing loot', () => {
  for (let seed = 1; seed <= 180; seed++) {
    const plan = planExpedition(seed, 0);
    const room = plan.rooms.find((r) => r.name === workplaces[plan.site]);
    assert.equal(!!room, (seed - 1) % 9 >= 3);
    assert.ok(plan.rooms.length <= 24);
    if (!room) continue;
    const path = directions(plan);
    assert.ok(room.opens.length > 1);
    assert.equal(new Set(room.opens).size, room.opens.length);
    assert.equal(!!path(plan.landing, room, shut).length, plan.site !== 'derelict');
    assert.ok(path(plan.landing, room, power).length);
    assert.ok(plan.finds.some((f) => f.kind === 'alloy' && f.x === room.x + 5 && f.z === room.z));
    assert.equal(plan.finds.filter((f) => f.kind === 'alloy').length, findsAt(0).alloy);
    assert.deepEqual(path(room, plan.box, { ...power, shortcut: true }), []);
  }
});

test('a crosscut fits a shallow mine without moving the work stations or the way home', () => {
  for (const [seed, x, rollX, bx, bz] of [
    [53, 40, -42, -118, -116],
    [122, 84, -38, -116, -118],
  ] as const) {
    const { relay, roll, release, box, rooms, rises } = planExpedition(seed, 1);
    const extra = (rises.length / 2) * 12;
    assert.ok(rooms.some((r) => r.name === workplaces.cave));
    assert.deepEqual(relay, { x, z: -80 - extra });
    assert.deepEqual(roll, { x: rollX, z: -80 - extra });
    assert.deepEqual(release, { x: rollX, z: 0 });
    assert.deepEqual(box, { x: bx, z: bz - extra });
  }
});

test('the outer mine route reaches the tally even if the change room is blocked', () => {
  const plan = planExpedition(17, 1);
  const change = plan.rooms.find((room) => room.name === 'Changing room')!;
  const fan = plan.rooms.find((room) => room.name === 'Fan house')!;
  const halls = plan.halls.filter((h) => h.a !== change.id && h.b !== change.id);
  const path = directions({ ...plan, halls });
  assert.deepEqual(path(plan.relay, plan.roll, shut), []);
  assert.ok(path(plan.relay, plan.roll, power).some(([x, z]) => x === fan.x && z === fan.z));
  assert.deepEqual(path(fan, plan.box, power), []);
  assert.ok(path(fan, plan.box, roll).length);
});
