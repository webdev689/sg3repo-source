import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directions } from './expeditionPath.ts';
import { planExpedition, type ExpeditionPlan } from './expeditionPlan.ts';
import type { XZ } from './land.ts';

// Rank the rows and columns from the landing. Treat a mirrored ship, changed
// spacing, different room sizes and a different construction order as the same walk.
function grid(plan: ExpeditionPlan) {
  const reflect = Math.sign(plan.release.x);
  const order = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
  const east = order(plan.rooms.map((r) => reflect * r.x));
  const south = order(plan.rooms.map((r) => r.z));
  return ({ x, z }: XZ) => [east.indexOf(reflect * x) - east.indexOf(0), south.indexOf(z) - south.indexOf(0)].join(',');
}

const closed = { powered: true, recovered: false, shortcut: true };
const open = { ...closed, recovered: true };

test('the circuits vary the actual walk, respecting the room packet and the map boundary', () => {
  const layouts = new Set<string>(),
    approaches = new Set<string>(),
    breakers = new Set<string>();
  for (let seed = 0; seed < 1024; seed++) {
    const plan = planExpedition(seed, seed % 5);
    const positions = grid(plan);
    const rooms = plan.rooms.map(positions);
    assert.equal(new Set(rooms).size, rooms.length);
    assert.ok(rooms.length >= 9 && rooms.length <= 24);
    for (const room of plan.rooms) {
      assert.equal(new Set(room.opens).size, room.opens.length);
      assert.ok(Math.abs(room.x) + room.w / 2 < 288 && Math.abs(room.z) + room.d / 2 < 288);
    }
    const edges = plan.halls.map(({ a, b }) => [rooms[a]!, rooms[b]!].sort().join('/'));
    layouts.add(edges.sort().join(';'));
    const path = directions(plan)(plan.roll, plan.box, open);
    approaches.add(path.map(([x, z]) => positions({ x, z })).join(';'));
    breakers.add(positions(plan.relay));
  }
  assert.ok(layouts.size >= 800, String(layouts.size));
  assert.ok(approaches.size >= 45, String(approaches.size));
  assert.ok(breakers.size >= 8, String(breakers.size));
});

test('both sides of a divided archive reconnect before the final room without leaking into the freight lane', () => {
  const sites = new Set<string>();
  for (let seed = 1; seed <= 512; seed++) {
    const plan = planExpedition(seed, 1);
    const chapel = plan.rooms.find((r) => r.role === 'chapel')!;
    const box = plan.rooms.find((r) => r.role === 'box')!;
    assert.equal(box.opens.length, 1);
    if (chapel.opens.length < 3) continue;
    sites.add(plan.site);
    const path = directions(plan);
    assert.deepEqual(path(chapel, plan.release, closed), []);
    assert.deepEqual(path(plan.roll, box, closed), []);
    const branches = plan.halls.filter((h) => h.a === chapel.id);
    assert.equal(branches.length, 2);
    for (const branch of branches) {
      const halls = plan.halls.filter((h) => h !== branch);
      const alternate = directions({ ...plan, halls })(plan.roll, box, open);
      assert.deepEqual(alternate.at(-1), [box.x, box.z]);
    }
  }
  assert.equal(sites.size, 3);
});
