import assert from 'node:assert/strict';
import { test } from 'node:test';
import { middle } from './cityPlan.ts';
import { distance } from './land.ts';
import { landing } from './landings.ts';
import { structures } from './structures.ts';
import { planHold } from './holdPlan.ts';
import { highway } from './highways.ts';
import { provinces } from './provinces.ts';
import { packRegion, readRegion } from './regionCopy.ts';
import { generateRegion, type Region } from './regions.ts';

function sameGround(a: Region, b: Region) {
  assert.equal(a.province, b.province);
  for (let i = 0; i < 360; i++) {
    const x = Math.cos(i * 1.74) * (i % 6 === 0 ? 2.5 : 1.22) * a.radius;
    const z = Math.sin(i * 0.97) * (i % 5 === 0 ? 1.8 : 1.1) * a.radius;
    assert.equal(a.raw(x, z), b.raw(x, z));
    assert.equal(a.height(x, z), b.height(x, z));
    assert.equal(a.bed(x, z), b.bed(x, z));
    assert.equal(a.roadDistance(x, z), b.roadDistance(x, z));
    assert.equal(a.land.grain(x, z), b.land.grain(x, z));
    assert.equal(a.land.habitat!(x, z), b.land.habitat!(x, z));
  }
  for (const s of b.sites) assert.equal(b.nodes[s.id], s);
  for (const s of b.itinerary) assert.ok(b.sites.includes(s));
  const stations = new Set(b.roads.flatMap((road) => road.line));
  for (const h of b.landmarks) if (!h.city) assert.ok(stations.has(h.access));
  for (const pass of [b.tunnel, ...b.otherPasses]) for (const p of pass) assert.ok(stations.has(p));
  for (const { road } of highway(b).legs) assert.ok(b.roads.includes(road));
  assert.deepEqual(a.roads, b.roads);
  assert.deepEqual(a.trails, b.trails);
  assert.deepEqual(a.sites, b.sites);
}

test('a cloned mountain survey retains the graded mesh, station references and exterior terrain', () => {
  const world = provinces[1],
    seed = 7314;
  const region = readRegion(world, seed);
  const copy = structuredClone(packRegion(region));
  const result = readRegion(world, seed, undefined, 1024, undefined, copy);
  assert.notEqual(region.heights, result.heights);
  assert.ok(region.heights.byteLength > 0 && result.tunnel.length > 0);
  for (const field of [
    'roads',
    'nodes',
    'sites',
    'itinerary',
    'tunnel',
    'otherPasses',
    'trails',
    'heights',
    'lanes',
    'reserved',
    'detail',
    'outskirts',
  ] as const)
    assert.equal(result[field], copy.survey[field], field);
  assert.equal(result.land.runoff, copy.runoff);
  sameGround(region, result);
  // A survey missing sediment would render the ground without its native
  // shelters and grow a different canopy from the one the room sees.
  const incomplete = { ...copy.survey.detail };
  delete incomplete.deposit;
  const restored = readRegion(world, seed, undefined, 1024, undefined, {
    ...copy,
    survey: { ...copy.survey, detail: incomplete },
  });
  assert.equal(restored.land.runoff, copy.runoff);
  assert.notEqual(restored.heights, copy.survey.heights);
  assert.ok(restored.detail?.deposit?.some((depth) => depth > 0));
  assert.deepEqual(restored.detail?.deposit, region.detail?.deposit);
});

test('holds restore their exact reflected plan, while open country reuses only the watershed', () => {
  const world = provinces[5],
    seed = 3384;
  const region = generateRegion(world, seed, 'Fallen city', 1024, planHold);
  const copy = structuredClone(packRegion(region));
  const held = readRegion(world, seed, 'Fallen city', 1024, planHold, copy);
  assert.equal(held.roads, copy.survey.roads);
  const city = held.landmarks.find((h) => h.city)!.city!;
  assert.equal(city.plan, copy.city);
  assert.ok(city.plan.keep);
  sameGround(region, held);
  const previous = region.landmarks.find((h) => h.city)!.city!;
  assert.deepEqual(city.streets, previous.streets);
  for (const { x, z } of [...city.corners, ...city.plan.gates.map(city.world), city]) {
    assert.deepEqual(previous.local(x, z), city.local(x, z));
    assert.equal(previous.floor(x, z), city.floor(x, z));
    assert.equal(previous.bed(x, z), city.bed(x, z));
    assert.equal(held.height(x, z), region.height(x, z));
    assert.equal(held.bed(x, z), region.bed(x, z));
  }
  const open = readRegion(world, seed, 'Fallen city', 1024, undefined, copy);
  assert.notEqual(open.roads, held.roads);
  assert.equal(open.land.runoff, copy.runoff);
  assert.ok(!open.landmarks.find((h) => h.city)!.city!.plan.keep);
  const next = structuredClone(packRegion(open));
  const town = readRegion(world, seed, 'Fallen city', 1024, undefined, next);
  assert.equal(town.roads, next.survey.roads);
  sameGround(open, town);
  const freight = town.landmarks.find((h) => h.city)!.city!;
  assert.ok(freight.plan.cut.bridges.length);
  for (const bridge of freight.plan.cut.bridges) {
    const { x, z } = freight.world(middle(bridge));
    assert.equal(town.height(x, z), freight.y);
    assert.equal(town.bed(x, z), freight.y - freight.plan.cut.depth);
    assert.equal(town.bed(x, z), open.bed(x, z));
  }
});

test('separate ridges keep their own lining, solids and flight clearance across a worker transfer', () => {
  for (const id of ['thorn/glass-quarry', 'anvil/firing-step']) {
    const { province, seed, shape } = landing(id)!;
    const region = generateRegion(province, seed, shape);
    const copy = structuredClone(packRegion(region));
    const site = readRegion(province, seed, shape, 1024, undefined, copy);
    assert.equal(site.otherPasses, copy.survey.otherPasses);
    assert.ok(site.otherPasses.length && site.otherPasses.flat().length <= 64);
    const tunnels = structures(site).filter((s) => s.of.startsWith('tunnel'));
    const spans = [site.tunnel, ...site.otherPasses];
    assert.equal(tunnels.length, spans.length);
    const covered = new Set(spans.flat());
    for (const p of site.roads.flatMap((r) => r.line)) if (site.raw(p.x, p.z) - p.y > 30) assert.ok(covered.has(p), id);
    for (const [i, pass] of spans.entries()) {
      const { stands, tops, at, far } = tunnels[i]!;
      assert.equal(stands.filter((s) => s.ceiling).length, pass.length - 1);
      assert.ok(stands.every((s) => distance(s, at) <= far));
      assert.equal(tops.length, pass.length - 1);
      for (const [j, p] of pass.entries()) {
        assert.ok(!p.bridge && p.roof !== undefined);
        if (j > 0) assert.ok(tops[j - 1]!.high >= p.y + p.roof);
      }
    }
  }
});
