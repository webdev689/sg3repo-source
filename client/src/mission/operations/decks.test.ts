// The decks of the landing places' road bridges: the road goes over the gorge on them, and meets them level at both
// ends.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deckOver, decks } from './decks.ts';
import { distance } from './land.ts';
import { landing } from './landings.ts';
import { generateRegion } from './surveyRegion.ts';
import { OpenGround, openGround, radius } from './sortiePlan.ts';

/** The most a walker steps up or down, metres (`crates/mission/src/land.rs`). */
const step = 0.35;

/** A canyon, islands, a lava field, and two more of lava where a road crosses two flows far apart. */
const lands = ['kestrel/cloud-mill', 'nacre/breakwater', 'spar/brimstone', 'rusk/last-bore', 'ember/ash-house'];
/** Their roads' bridges, each the stations from its first to its last. */
const places = lands.map((place) => {
  const { province, seed, shape } = landing(place)!,
    region = generateRegion(province, seed, shape),
    bridges = region.roads
      .map(({ line }) => line.filter(({ bridge }) => bridge))
      .filter((line) => line.length > 1)
      .map((line) => ({ line, first: line[0]!, last: line.at(-1)! }));
  return { place, region, bridges, over: deckOver(decks(region)) };
});

test('a road goes over every gap on a deck as wide as itself', () => {
  for (const { place, bridges, over } of places) {
    assert.ok(bridges.length, `${place} has no bridge`);
    for (const { line } of bridges)
      for (const [i, a] of line.entries()) {
        const b = line[i + 1];
        if (!b || i === 0 || i === line.length - 2) continue;
        const long = Math.hypot(b.x - a.x, b.z - a.z),
          [dx, dz] = [(b.x - a.x) / long, (b.z - a.z) / long];
        for (const t of [0, 0.5, 1])
          for (const aside of [-4.8, 0, 4.8]) {
            const top = over(a.x + (b.x - a.x) * t - dz * aside, a.z + (b.z - a.z) * t + dx * aside);
            assert.ok(top !== undefined, `${place}: a hole ${aside} m aside, ${i} stations along`);
            assert.ok(Math.abs(top - a.y) < 0.5, `${place}: the deck is ${top - a.y} m off its road`);
          }
      }
  }
});

test('a bridge stands over water or lava, never over dry ground alone', () => {
  for (const { place, region, bridges } of places)
    for (const { line } of bridges) {
      const low = Math.min(...line.map(({ x, z }) => region.height(x, z)));
      assert.ok(low < 0, `${place}: a bridge of ${line.length} stations with nothing lower under it than ${low} m`);
    }
});

test('nobody trips where a deck begins', () => {
  for (const { place, region, bridges, over } of places)
    for (const { line, first, last } of bridges)
      for (const [end, next] of [
        [first, line[1]!],
        [last, line.at(-2)!],
      ] as const) {
        const long = Math.hypot(next.x - end.x, next.z - end.z),
          at = (metres: number) => {
            const [x, z] = [end.x + ((next.x - end.x) * metres) / long, end.z + ((next.z - end.z) * metres) / long];
            return Math.max(over(x, z) ?? -Infinity, region.height(x, z));
          };
        for (let metres = 0; metres < 4; metres += 0.25)
          assert.ok(Math.abs(at(metres + 0.25) - at(metres)) < step, `${place}: a lip ${metres} m along`);
      }
});

test('a mission is planned over its bridges, and never up their sides', () => {
  let [on, sides] = [0, 0];
  for (const { place, region, bridges } of places) {
    const { line } = bridges[0]!,
      middle = line[line.length >> 1]!,
      open = openGround(region, { x: Math.round(middle.x / 2) * 2, z: Math.round(middle.z / 2) * 2 });
    if (!open) continue;
    const { ground } = open;
    let beside: OpenGround | undefined;
    for (const [id, floor] of ground.floors.entries()) {
      if (floor - ground.heights[id]! < 3) continue;
      on++;
      const at = ground.place(id);
      // A second bridge can cross the mission boundary. OpenGround reserves the outer eight metres even
      // on a deck. Verify that margin, then put the same solids inside a smaller circle to test their footing.
      if (distance(ground.centre, at) >= radius - 8) {
        assert.equal(ground.room[id], 0, `${place}: a route outside the mission`);
        if (!beside || distance(beside.centre, at) >= 56) beside = new OpenGround(region, at, open.parts, 64);
        const there = beside.near(at);
        assert.equal(beside.floors[there], floor, `${place}: missing deck across the boundary`);
        assert.ok(beside.room[there], `${place}: a deck nobody can stand on`);
      } else assert.ok(ground.room[id], `${place}: a deck nobody can stand on`);
      for (const [east, south] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ] as const) {
        const next = ground.step(id, east, south);
        if (next >= 0 && Math.abs(ground.floors[next]! - floor) > 1) {
          sides++;
          assert.ok(!ground.clear(id, east, south), `${place}: a way over a deck's side`);
        }
      }
    }
  }
  assert.ok(on > 100 && sides > 50, `only ${on} samples on decks, ${sides} at their sides`);
});
