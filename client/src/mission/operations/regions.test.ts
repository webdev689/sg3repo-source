import assert from 'node:assert/strict';
import { test } from 'node:test';
import { missionTypes, deploy } from './deployments.ts';
import { belts, zones } from './districts.ts';
import { formations } from './geography.ts';
import { gridOf, step } from './land.ts';
import { firsts, provinces } from './provinces.ts';
import { generateRegion } from './regions.ts';
import { roadStyle } from './roadWear.ts';
import { planRoute } from './route.ts';

test('changing the formation changes the terrain and network, retaining four metre samples at both sizes', () => {
  const seen = new Set<string>();
  let bored = 0;
  for (const [i, shape] of formations.entries()) {
    const radius = i % 2 ? 1472 : 1024;
    const r = generateRegion(provinces[0], 7314, shape, radius);
    const dim = gridOf(r);
    assert.equal(dim.extent, radius);
    assert.equal((dim.count - 1) * step, 2 * radius);
    assert.equal(r.heights.length, dim.count ** 2);
    assert.ok(r.high - r.low > 40);
    seen.add(JSON.stringify(r.nodes.slice(0, 3)));
    assert.equal(r.sites.length, 6);
    assert.ok(r.landmarks.length >= 8);
    const surfaces = new Set(r.roads.map((road, j) => roadStyle(r, road, j)));
    for (const kind of ['Broken asphalt', 'Gravel', 'Twin track'] as const)
      assert.ok(surfaces.has(kind), shape + ' ' + kind);
    if (['Timberline', 'Switchbacks', 'Impact basin', 'Fallen city'].includes(shape))
      assert.equal(surfaces.has('Causeway'), false);
    if (shape === 'Archipelago' || shape === 'Sea cliffs') assert.ok(r.landmarks.some((h) => h.kind === 'platform'));
    if (shape === 'Archipelago') assert.ok(surfaces.has('Causeway'));
    if (shape === 'Fallen city') assert.ok(r.landmarks.some((h) => h.kind === 'city'));
    // Switchbacks always gets a shelter. The other formations earn one
    // only if the existing natural ridge actually covers the whole bore.
    if (shape === 'Switchbacks') assert.ok(r.tunnel.length);
    if (shape === 'Archipelago') assert.equal(r.tunnel.length, 0);
    if (shape !== 'Switchbacks' && r.tunnel.length) {
      assert.ok(r.tunnel.length >= 13);
      assert.ok(r.tunnel.every((p) => !p.bridge && p.roof !== undefined && r.raw(p.x, p.z) - p.y > 9.8));
      assert.ok(r.tunnel.some((p) => r.raw(p.x, p.z) - p.y >= 16));
      bored++;
    }
    for (const [j, road] of r.roads.entries()) {
      if (!road.minor) assert.equal(planRoute(r, 'drive', j).legs.length, 3, shape + ' road ' + j);
    }
  }
  assert.equal(seen.size, formations.length);
  assert.ok(bored > 0);
});
test('returning to Briar reproduces the actual ground, parcels, weather-independent surfaces and trail network', () => {
  const first = generateRegion(provinces[0], 7314);
  const again = generateRegion(provinces[0], 7314);
  assert.deepEqual(first.heights, again.heights);
  assert.deepEqual(first.landmarks, again.landmarks);
  assert.deepEqual(first.roads, again.roads);
  assert.deepEqual(first.trails, again.trails);
  const codes = new Set(zones(first));
  for (const kind of ['Colony yard', 'Field strips', 'Lattice scar', 'Old growth'] as const)
    assert.ok(codes.has(belts.indexOf(kind)), kind);
  const other = generateRegion(provinces[0], 7315);
  assert.notDeepEqual(first.nodes, other.nodes);
});
test('mission orders reuse the survey and isolate the changing sites, roadblocks and targets', () => {
  const r = generateRegion(provinces[0], 7314);
  const sites = structuredClone(r.sites),
    heights = r.heights.slice();
  for (const mode of missionTypes) {
    const op = deploy(r, mode, 2);
    assert.deepEqual(op.brief, deploy(r, mode, 2).brief);
    assert.equal(op.heights, r.heights);
    assert.equal(op.roads, r.roads);
    assert.equal(op.trails, r.trails);
    assert.equal(op.landmarks, r.landmarks);
    assert.equal(op.sites.filter((s) => s.priority === 'Primary').length, 2);
    assert.ok(!op.roads[op.brief.closed]!.minor);
    assert.equal(planRoute(op, 'drive', op.brief.closed).legs.length, 3);
    if (mode === 'Linear')
      assert.equal(
        op.brief.centre,
        r.landmarks.find((h) => h.kind === 'mine'),
      );
    if (mode === 'Boss hunt') {
      const { x, z } = op.brief.centre;
      assert.ok(op.height(x, z) > 0 && op.roadDistance(x, z) >= 48);
    }
  }
  assert.equal(deploy(r, 'Defense', 1).brief.centre.kind, 'works');
  assert.equal(deploy(r, 'Defense', 2).brief.centre.kind, 'relay');
  assert.equal(deploy(r, 'Operations', 1).brief.closed, -1);
  assert.deepEqual(r.sites, sites);
  assert.deepEqual(r.heights, heights);
});

test('a city keeps working yards on its gate roads, each level, dry, and clear of the road and its neighbours', () => {
  for (const [i, radius] of ([1024, 1472] as const).entries())
    for (const world of [provinces[5], provinces[0], provinces[1]]) {
      const r = generateRegion(world, 7242 + i, 'Fallen city', radius);
      const note = world.id + ' ' + radius;
      assert.ok(r.outskirts.length >= 4, note + ' has ' + r.outskirts.length);
      assert.ok(new Set(r.outskirts.map((h) => h.kind)).size >= 4, note);
      for (const h of r.outskirts) {
        for (let k = 0; k < 24; k++) {
          const x = h.x + (h.radius - 1) * Math.cos((k * Math.PI) / 12),
            z = h.z + (h.radius - 1) * Math.sin((k * Math.PI) / 12);
          assert.ok(Math.abs(r.height(x, z) - h.y) < 0.6, note + ' ' + h.kind);
          assert.ok(r.roadDistance(x, z) > 5, note + ' ' + h.kind + ' on the road');
        }
        for (const other of [...r.outskirts, ...r.landmarks.filter((p) => !p.city)])
          assert.ok(other === h || Math.hypot(other.x - h.x, other.z - h.z) > h.radius + other.radius, note);
      }
    }
  assert.equal(generateRegion(provinces[0], 7314).outskirts.length, 0);
});

test('every world finds its towns ground wide enough for a street of homes', () => {
  for (const world of firsts) {
    const r = generateRegion(world, 7314 + world.id.length);
    for (const kind of ['village', 'overrun'] as const)
      assert.ok(r.landmarks.find((h) => h.kind === kind)!.radius >= 56, world.id + ' ' + kind);
  }
});
