import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deck, opening, planExpedition } from './expeditionPlan.ts';
import { expeditionGround, interior } from './expeditionGround.ts';
import { chartPixels } from './groundChart.ts';
import { elevation, floors, lift, tier } from './shiftStrata.ts';
import { provinces } from './provinces.ts';

test('changing difficulty keeps the same decks, doors, environment and path through the site', () => {
  const climates = new Set<string>(),
    counts = new Set<number>();
  for (let seed = 1; seed <= 270; seed++) {
    const plan = planExpedition(seed, 0);
    climates.add(plan.district);
    counts.add(floors(plan));
    const reached = new Set(plan.rooms.map((r) => tier(plan, r.z)));
    assert.equal(reached.size, floors(plan));
    for (const level of [1, 2, 3, 4]) {
      const other = planExpedition(seed, level);
      assert.equal(other.district, plan.district);
      assert.deepEqual(other.rises, plan.rises);
      assert.deepEqual(other.doors, plan.doors);
      assert.deepEqual(other.halls, plan.halls);
    }
    for (const d of plan.doors) assert.equal(elevation(plan, d.z - 2), elevation(plan, d.z + 2));
    for (const room of plan.rooms) {
      const e = elevation(plan, room.z);
      assert.equal(elevation(plan, room.z - room.d / 2), e);
      assert.equal(elevation(plan, room.z + room.d / 2), e);
      assert.equal(e % lift, 0);
    }
  }
  assert.equal(climates.size, 9);
  assert.deepEqual(counts, new Set([2, 3, 4]));
});

test('height bytes, closed void, stable ground and legal gradients agree at every landing', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 53, 122, 2147483647]) {
    const { land, region, samples, shift } = expeditionGround(provinces[0], seed, 1);
    const bytes = new DataView(land.buffer, land.byteOffset, land.byteLength);
    for (let i = 0; i < samples.heights.length; i++) {
      const { x, z } = samples.place(i);
      const y = deck + elevation(shift, z);
      assert.equal(region.height(x, z), y);
      assert.ok(Math.abs(bytes.getInt16(24 + i * 2, true) / 100 - y) <= 0.0051);
      assert.equal(land[24 + samples.heights.length * 2 + i], 2 + samples.shut[i]!);
    }
    for (const h of shift.halls) {
      const a = shift.rooms[h.a]!,
        b = shift.rooms[h.b]!;
      const steps = Math.hypot(b.x - a.x, b.z - a.z) / 2;
      let prior = region.height(a.x, a.z);
      for (let i = 0; i <= steps; i++) {
        const x = a.x + ((b.x - a.x) * i) / steps;
        const z = a.z + ((b.z - a.z) * i) / steps;
        const at = samples.near({ x, z });
        assert.equal(samples.shut[at], 0);
        assert.ok(Math.abs(samples.heights[at]! - prior) <= 0.63);
        prior = samples.heights[at]!;
      }
    }
  }
});

test('the survey draws the hull rim beside each open doorway and leaves its centre clear', () => {
  for (let seed = 1; seed <= 9; seed++) {
    const { shift, samples } = expeditionGround(provinces[0], seed, 1);
    const within = interior(shift);
    const { pixels, side } = chartPixels(samples, within);
    const color = (x: number, z: number) => {
      const at = ((z - samples.north) * side + x - samples.west) * 4;
      return Array.from(pixels.slice(at, at + 3));
    };
    const arrival = shift.rooms.find((room) => room.role === 'arrival')!;
    const rim = color(arrival.x, arrival.z + arrival.d / 2);
    for (const h of shift.halls) {
      for (const sign of [-1, 1]) {
        const x = h.x + (h.alongX ? (sign * h.w) / 2 : 0);
        const z = h.z + (h.alongX ? 0 : (sign * h.d) / 2);
        assert.notDeepEqual(color(x, z), rim);
        assert.equal(within(x, z), opening / 2);
        assert.deepEqual(color(x + (h.alongX ? 0 : opening / 2), z + (h.alongX ? opening / 2 : 0)), rim);
      }
    }
  }
});
