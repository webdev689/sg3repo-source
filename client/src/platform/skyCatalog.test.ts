import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chartLabel, minimumDisc, RAUM_LOCATION, RAUM_MOON, SKY_WORLDS, skyAt, skyWorld } from './skyCatalog.ts';

function rows(table: 'board' | 'regions') {
  const path = new URL('../../../tools/stargrim/conquest-' + table + '.tsv', import.meta.url);
  return readFileSync(path, 'utf8')
    .trimEnd()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split('\t'));
}

function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-10, actual + ' differs from ' + expected);
}

test('the sky catalog uses every chart world once, with its chart system and unique moon IDs', () => {
  const board = rows('board');
  const hosts = board.filter(([, record]) => record === 'world' || record === 'hub');
  const systems = board.filter(([, record]) => record === 'system').map((row) => row[2]);
  assert.equal(systems.length, 9);
  assert.equal(SKY_WORLDS.length, 36);
  assert.equal(hosts.length, 36);
  assert.deepEqual(
    SKY_WORLDS.map((world) => world.id),
    hosts.map((row) => row[2]),
    'Frigate chart must follow the Conquest texture tile order',
  );
  assert.deepEqual(new Set(SKY_WORLDS.map((world) => world.system)), new Set(systems));
  const ids = new Set<string>();
  for (const [, , id, parent, name] of hosts) {
    const world = skyWorld(name!);
    assert.ok(world);
    assert.equal(world.id, id);
    assert.equal(world.system, parent);
    assert.ok(world.size > 0 && world.orbit > world.size);
    for (const moon of world.moons) {
      assert.ok(moon.id.startsWith(world.id + '/'));
      assert.ok(!ids.has(moon.id));
      ids.add(moon.id);
      assert.ok(moon.radius > 0 && moon.radius < Math.PI / 2);
    }
  }
});

test('only sibling planets project, at reciprocal distances and in far-to-near order', () => {
  for (const world of SKY_WORLDS) {
    const { planets } = skyAt(world.id)!;
    const siblings = SKY_WORLDS.filter((other) => other.system === world.system && other.id !== world.id);
    assert.deepEqual(planets.map((other) => other.id).sort(), siblings.map((other) => other.id).sort());
    let previous = Infinity;
    for (const planet of planets) {
      const other = skyWorld(planet.id)!;
      const reverse = skyAt(other.id)!.planets.find((item) => item.id === world.id)!;
      close(planet.distance, reverse.distance);
      assert.ok(planet.distance <= previous && planet.distance > world.size + other.size);
      previous = planet.distance;
      close(Math.sin(planet.radius) * planet.distance, other.size);
      assert.equal(planet.resolved, planet.radius >= minimumDisc);
    }
  }
});

test('the horizon at all 184 Conquest sites rotates the sky with longitude and positive-south latitude', () => {
  const sites = rows('regions');
  assert.equal(sites.length, 184);
  for (const [, site, host, , longitude, latitude] of sites) {
    const lon = Number(longitude),
      south = Number(latitude);
    const sky = skyAt(host!, lon, south);
    assert.ok(sky, site);
    const reference = skyAt(host!)!;
    const rays = [
      sky.sun,
      ...sky.moons.map((moon) => moon.direction),
      ...sky.planets.map((planet) => planet.direction),
    ];
    const baseline = [
      reference.sun,
      ...reference.moons.map((moon) => moon.direction),
      ...reference.planets.map((planet) => planet.direction),
    ];
    for (const [i, ray] of rays.entries()) {
      const [x, y, z] = baseline[i]!;
      close(Math.hypot(...ray), 1);
      close(ray[1], Math.cos(south) * (x * Math.sin(lon) + y * Math.cos(lon)) + z * Math.sin(south));
    }
    for (const body of [...sky.moons, ...sky.planets]) {
      const resolved = !('resolved' in body) || body.resolved;
      assert.equal(body.visible, resolved && Math.asin(body.direction[1]) + body.radius > 0, site);
    }
  }
});

test('Raum has one moon, no resolved planets, and no seam at the dateline or poles', () => {
  assert.equal(RAUM_LOCATION, 'KEEL / RAUM');
  const { moons } = skyAt('  Raum ')!;
  assert.equal(moons.length, 1);
  assert.equal(moons[0]!.id, RAUM_MOON.id);
  assert.ok(moons[0]!.visible);
  for (const south of [-Math.PI / 2, -Math.PI / 2 + 1e-8, 0, Math.PI / 2 - 1e-8, Math.PI / 2]) {
    const first = skyAt('raum', -Math.PI, south)!;
    const last = skyAt('raum', Math.PI, south)!;
    for (const sky of [first, last, skyAt('raum', 0, south)!]) {
      assert.equal(sky.moons.length, 1);
      assert.ok(sky.planets.every((planet) => !planet.resolved && !planet.visible));
    }
    for (const [i, component] of first.moons[0]!.direction.entries()) close(component, last.moons[0]!.direction[i]!);
  }
});

test('a partly risen moon is still visible when its center is below the horizon', () => {
  const [east, up] = RAUM_MOON.direction;
  const crossing = -Math.atan2(up, east);
  const partial = skyAt('raum', crossing - RAUM_MOON.radius / 2)!.moons[0]!;
  assert.ok(partial.direction[1] < 0 && partial.visible);
  assert.ok(!skyAt('raum', crossing - Math.PI / 2)!.moons[0]!.visible);
});

test('the proposed Nacre view resolves two moons and distant Kestrel at the reference site', () => {
  const { moons, planets } = skyAt('nacre')!;
  assert.equal(moons.length, 2);
  assert.ok(moons.every((moon) => moon.visible));
  assert.deepEqual(
    planets.filter((planet) => planet.visible).map((planet) => planet.id),
    ['kestrel'],
  );
});

test('unknown saves and invalid coordinates never borrow another sky', () => {
  for (const name of ['', 'unknown', 'keel', 'constructor']) {
    assert.equal(skyAt(name), null);
    assert.equal(chartLabel(name), name.toUpperCase());
  }
  for (const value of [Infinity, -Infinity, NaN]) assert.equal(skyAt('raum', value, 0), null);
  for (const value of [Infinity, -Infinity, NaN, Math.PI, -Math.PI]) assert.equal(skyAt('raum', 0, value), null);
});
