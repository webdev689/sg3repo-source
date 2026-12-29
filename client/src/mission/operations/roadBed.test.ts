// An open road is drawn where the rules stand a soldier: at the ground they keep, or the deck of a bridge.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FieldG, Picture, Point } from '../render/g.ts';
import { deckOver, decks } from './decks.ts';
import { paving } from './lanes.ts';
import { provinces } from './provinces.ts';
import { generateRegion, type Region } from './regions.ts';
import { roadBed, surface } from './roadBed.ts';

/** How far over the rules' floor the paving is drawn, all along the roads, their junctions and their bridges. */
function overFloor(region: Region) {
  const deck = deckOver(decks(region)),
    found = { road: [] as number[], junction: [] as number[], bridge: [] as number[] };
  const face = (a: Point, b: Point, c: Point, join: boolean) => {
    for (let i = 0; i < 6; i++) {
      const [s, t] = [(i % 3) / 2, Math.floor(i / 3) / 2].map((n) => n * 0.9 + 0.03) as [number, number];
      if (s + t > 1) continue;
      const [x, y, z] = [0, 1, 2].map((k) => a[k]! + s * (b[k]! - a[k]!) + t * (c[k]! - a[k]!)) as [
          number,
          number,
          number,
        ],
        [land, over] = [region.height(x, z), deck(x, z) ?? -Infinity];
      found[join ? 'junction' : over > land ? 'bridge' : 'road'].push(y - Math.max(land, over));
    }
  };
  const g: Partial<FieldG> = {
    tile(_image, a, b, c, d, uv) {
      const join = uv?.[0] === 0.02 || uv?.[0] === 0.39;
      if (!join && !(uv?.[0] === 0 && uv[2] === 1)) return;
      face(a, b, c, join);
      face(a, c, d, join);
    },
  };
  const pen = new Proxy(g, { get: (of, key: keyof FieldG) => of[key] ?? (() => undefined) }) as FieldG;
  region.roads.forEach((road, i) => {
    if (!road.street) paving(pen, road, region.seed, i, region, () => ({}) as Picture);
  });
  for (const list of Object.values(found)) list.sort((a, b) => a - b);
  return found;
}

test('an open road is drawn underfoot where the rules stand a soldier, and no ground comes up through it', () => {
  // The shade a soldier lays on level ground is 0.018 m up: over more than that it does not show.
  const shade = 0.018;
  let bridges = 0;
  for (const [world, seed, shape] of [
    [0, 7],
    [3, 7314, 'Archipelago'],
    [14, 21],
  ] as const) {
    const region = generateRegion(provinces[world], seed, shape),
      { road, junction, bridge } = overFloor(region);
    const at = (list: number[], share: number) => list[Math.floor((list.length - 1) * share)]!;
    assert.ok(road.length > 5000 && junction.length > 1000);
    assert.ok(road[0]! >= 0 && junction[0]! > 0, `the ground is ${-Math.min(road[0]!, junction[0]!)} m over a road`);
    for (const list of [road, junction]) assert.ok(at(list, 0.8) < shade, `${region.province.id}: ${at(list, 0.8)} m`);
    assert.ok(at(road, 0.99) < 0.09, `${region.province.id}: ${at(road, 0.99)} m`);
    if (!bridge.length) continue;
    bridges += bridge.length;
    // The rules' deck is a level box between two stations, which the paving slopes across.
    assert.ok(Math.abs(at(bridge, 0.5)) < shade && at(bridge, 0.05) > -0.2 && at(bridge, 0.95) < 0.2);
  }
  assert.ok(bridges > 100);
});

test('the survey keeps its own line, which the rules read', () => {
  const region = generateRegion(provinces[0], 7),
    road = region.roads.find((r) => !r.street && r.line.length > 20)!,
    line = structuredClone(road.line),
    bed = roadBed(region, road);
  assert.deepEqual(road.line, line);
  assert.equal(bed, roadBed(region, road), 'laid once');
  for (const [i, p] of bed.entries()) {
    assert.deepEqual([p.x, p.z, p.bridge], [line[i]!.x, line[i]!.z, line[i]!.bridge]);
    if (!p.bridge) assert.ok(p.y + surface >= region.height(p.x, p.z));
  }
});
