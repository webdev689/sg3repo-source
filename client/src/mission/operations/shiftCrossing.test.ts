import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planExpedition, deck, opening } from './expeditionPlan.ts';
import { elevation } from './shiftStrata.ts';
import { structure } from './expeditionGround.ts';
import { directions } from './expeditionPath.ts';
import { forms } from './shiftRooms.ts';

test('the hoist has a clear approach, a real surface at each marked height and a way around it', () => {
  const shapes = new Set<string>();
  for (let seed = 0; seed < 1024; seed++) {
    const plan = planExpedition(seed, seed % 5);
    const rooms = plan.rooms.filter((r) => r.crossing);
    assert.equal(rooms.length, 1);
    const r = rooms[0]!;
    const { side, pads } = r.crossing!;
    assert.ok(!r.opens.includes(side === 1 ? 'S' : 'N'));
    assert.ok(directions(plan)(plan.landing, r, { powered: false, recovered: false, shortcut: false }).length);
    const parts = structure(plan);
    const floor = deck + elevation(plan, r.z);
    assert.ok(pads.length >= 7 && pads.length <= 9);
    shapes.add(
      pads.map((p) => [Math.abs(p.x - pads[0]!.x), Math.round(Math.abs(p.z - r.z) * 100)].join('/')).join(';'),
    );
    for (const [i, pad] of pads.entries()) {
      const { x, z, w, d, h } = pad;
      assert.ok(Math.abs(x - r.x) + w / 2 < r.w / 2 - 2);
      assert.ok((z - r.z) * side - d / 2 > opening / 2 + 0.97);
      assert.ok(Math.abs(z - r.z) + d / 2 < r.d / 2 - 2);
      assert.ok(
        parts.some(
          (c) => c.x === x && c.z === z && c.w === w && c.d === d && Math.abs(c.y + c.h / 2 - floor - h) < 1e-6,
        ),
      );
      if (!i) {
        assert.equal(h, 0.85);
        continue;
      }
      const prior = pads[i - 1]!;
      assert.ok(Math.abs(h - prior.h - 0.55) < 1e-6);
      assert.ok(x === prior.x || z === prior.z);
      const gap = Math.hypot(x - prior.x, z - prior.z) - (w + prior.w) / 2;
      assert.ok(gap > 1.48 && gap < 1.81);
    }
  }
  assert.ok(shapes.size >= 30, String(shapes.size));
});

test('partitions fit their department, leave a passable flank and use the same outlines as the field', () => {
  const seen = new Set<string>();
  const landmarks = new Set<string>();
  for (let seed = 1; seed <= 512; seed++) {
    const plan = planExpedition(seed, seed % 5),
      parts = structure(plan);
    // A landmark can replace a standard partition in the loading circuit.
    // Check the actual fitted rooms, including the outer piers of a wide hall.
    const rooms = plan.rooms.filter((r) => r.form || r.landmark);
    assert.equal(new Set(rooms.map((r) => r.form ?? r.landmark)).size, rooms.length);
    assert.ok(rooms.length >= 4);
    for (const room of rooms) {
      if (room.landmark) {
        assert.equal(room.form, undefined);
        assert.ok(room.cover.length === 4 || room.cover.length === 8);
        assert.ok(room.cover.every((c) => c.pier));
        landmarks.add(room.landmark);
      } else seen.add(plan.district + '/' + room.form);
      assert.ok(room.cover.some((c) => c.pier));
      assert.ok(!room.crossing);
      assert.equal(
        new Set(room.cover.map((c) => Math.sign(c.x - room.x) + ':' + Math.sign(c.z - room.z))).size,
        room.landmark ? 4 : room.cover.length,
      );
      for (const [i, c] of room.cover.entries()) {
        assert.ok(c.h <= room.h && c.h > 0);
        assert.ok(parts.some((p) => p.x === c.x && p.z === c.z && p.w === c.w && p.d === c.d && p.h === c.h));
        if (!c.pier) continue;
        assert.ok(room.w / 2 - Math.abs(c.x - room.x) - c.w / 2 > 2.4);
        assert.ok(room.d / 2 - Math.abs(c.z - room.z) - c.d / 2 > 2.4);
        // An outer abutment must leave a real lane to the inner pier.
        for (const other of room.cover.slice(0, i)) {
          const gapX = Math.abs(c.x - other.x) - (c.w + other.w) / 2;
          const gapZ = Math.abs(c.z - other.z) - (c.d + other.d) / 2;
          assert.ok(Math.max(gapX, gapZ) > 2.4, seed + ' / ' + room.name);
        }
      }
    }
  }
  assert.equal(seen.size, 9 * forms.length);
  assert.equal(landmarks.size, 8);
});
