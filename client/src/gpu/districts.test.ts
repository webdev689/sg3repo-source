import { relayColors } from '../platform/relay.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { memorialRing, terminals } from './courtMonument.ts';
import { courtAnnex } from './courtAnnex.ts';
import { DistrictMesh } from './districtMesh.ts';
import { cutDistrictPaths } from './districtCut.ts';
import { avenues, courtBoundary, expandCourt } from './districts.ts';
import type { City } from './raumData.ts';

function court(): City {
  return {
    parts: [],
    blocks: [],
    glows: [],
    lights: [],
    people: [],
    movers: [],
    flora: [],
    tex: { glyph0: [0, 0, 1, 1], glyph1: [0, 0, 1, 1], glyph2: [0, 0, 1, 1], glyph3: [0, 0, 1, 1] },
    cutData: { clips: [], periods: {}, aliases: {}, once: [], samples: '', poses: '' },
  };
}

test('the four avenues widen after the gates and the pier and Union Avenue cross the central gap', () => {
  assert.ok(courtBoundary(0, 20));
  assert.ok(courtBoundary(25.11, 25.11));
  assert.ok(!courtBoundary(25.12, 0));
  for (const side of [-1, 1]) {
    assert.equal(courtBoundary(0, side * 26), true);
    assert.equal(courtBoundary(0, side * 50), true);
    for (let depth = 25.5; depth < 74; depth += 0.25) {
      assert.ok(courtBoundary(side * 2.5, -depth));
      assert.ok(!courtBoundary(side * 2.51, -depth));
    }
    assert.ok(courtBoundary(side * 9.5, -74));
    assert.ok(courtBoundary(side * 9.5, -83));
    assert.ok(!courtBoundary(side * 9.51, -83));
    assert.ok(!courtBoundary(0, -83.01));
    for (const x of [-15.5, 15.5]) {
      for (let depth = 22; depth <= 71.5; depth += 0.25) assert.ok(courtBoundary(x, side * depth));
      assert.ok(!courtBoundary(x, side * 71.51));
      for (const direction of [-1, 1]) {
        assert.ok(courtBoundary(x + direction * 2.6, side * 31.9));
        assert.ok(!courtBoundary(x + direction * 2.7, side * 31.9));
        assert.ok(courtBoundary(x + direction * 10.5, side * 32));
        assert.ok(!courtBoundary(x + direction * 10.6, side * 32));
      }
    }
  }
});

test('each faction gets a distinct signed entrance and a continuous deck past the gate', () => {
  const city = court();
  const signs = new Set<string>();
  const vertices = expandCourt(city, new Float32Array(), (text) => {
    signs.add(text);
    return [0, 0, 1, 1];
  });
  assert.equal(city.parts.length, 4);
  assert.ok(signs.has('TRADE / RECRUITS'));
  assert.ok(vertices.every(Number.isFinite));
  const locations = [
    [-15.5, -1],
    [15.5, -1],
    [-15.5, 1],
    [15.5, 1],
  ] as const;
  for (const [index, [x, side]] of locations.entries()) {
    const part = city.parts[index]!;
    const avenue = avenues[index]!;
    assert.equal(part.id, avenue.name);
    assert.ok(signs.has(avenue.name.toUpperCase()));
    assert.ok(signs.has(avenue.faction.toUpperCase()));
    assert.equal(part.count % 3, 0);
    assert.ok(part.min[0] < x && part.max[0] > x);
    const deck = new Set<number>();
    for (let i = part.first * 12; i < (part.first + part.count) * 12; i += 36) {
      if (Math.abs(vertices[i + 1]!) > 0.02 || vertices[i + 4]! < 0.9) continue;
      const across = [vertices[i]!, vertices[i + 12]!, vertices[i + 24]!];
      if (Math.min(...across) > x || Math.max(...across) < x) continue;
      const along = [vertices[i + 2]! * side, vertices[i + 14]! * side, vertices[i + 26]! * side];
      for (let depth = Math.ceil(Math.min(...along)); depth <= Math.max(...along); depth++) deck.add(depth);
    }
    for (let depth = 24; depth <= 66; depth++) assert.ok(deck.has(depth), part.id + ' needs a deck at depth ' + depth);
  }
});

test('a crossing wall is trimmed even with no interior vertex, preserving the plaza floor and its neighbours', () => {
  const city = court();
  const vertex = (x: number, y: number, z: number) => [x, y, z, 0, 0, 1, 1, 1, 1, x, y, 6];
  const floor = [...vertex(12, 0, 24), ...vertex(19, 0, 24), ...vertex(12, 0, 26)];
  const wall = [...vertex(10, 1, 26), ...vertex(21, 1, 26), ...vertex(10, 6, 26)];
  const post = [...vertex(15, 1, 26), ...vertex(16, 1, 26), ...vertex(15, 6, 26)];
  const vertices = new Float32Array([...floor, ...wall, ...post, ...post, ...post, ...floor]);
  city.parts.push({ id: 'Perimeter', first: 0, count: 15, track: [], min: [10, 0, 24], max: [21, 6, 26] });
  cutDistrictPaths(city, vertices);
  assert.deepEqual(vertices.slice(0, 36), new Float32Array(floor));
  assert.deepEqual(vertices.slice(-36), new Float32Array(floor));
  assert.equal(city.parts[0]!.count, 12);
  const sides = new Set<number>();
  for (let i = 36; i < city.parts[0]!.count * 12; i += 36) {
    const x = [vertices[i]!, vertices[i + 12]!, vertices[i + 24]!];
    assert.ok(Math.max(...x) <= 12.401 || Math.min(...x) >= 18.599);
    sides.add(Math.sign(x[0]! - 15.5));
    for (let j = i; j < i + 36; j += 12) assert.equal(vertices[j], vertices[j + 9]);
  }
  assert.equal(sides.size, 2);
});

test('the plants leave with the planters that Union Avenue cuts away', () => {
  const city = court();
  const plant = (x: number, y: number, z: number): City['flora'][number] => [x, y, z, 1, 1, 'fern.0'];
  const kept = [plant(3, 7.7, 20), plant(30, 7.7, 46)];
  city.flora.push(kept[0]!, plant(3, 7.7, 46), kept[1]!);
  cutDistrictPaths(city, new Float32Array());
  assert.deepEqual(city.flora, kept);
});

test('the lift sign over the old Arrivals doors leaves with them, and the header behind it stays', () => {
  const city = court();
  const vertex = (x: number, y: number, z: number) => [x, y, z, 0, 0, -1, 1, 1, 1, x, y, 12];
  const face = (x: number, low: number, high: number, z: number) => [
    ...vertex(-x, low, z),
    ...vertex(x, low, z),
    ...vertex(x, high, z),
  ];
  const [header, hall] = [face(2.87, 4.02, 6.8, 24.805), face(5.3, 5.4, 6.7, 20.35)];
  const vertices = new Float32Array([...face(2.62, 4.24, 4.96, 24.77), ...header, ...hall]);
  const box = { track: [], min: [-9, 0, 20], max: [9, 7, 26] } satisfies Partial<City['parts'][number]>;
  city.parts.push({ id: 'Lookout', first: 0, count: 0, ...box }, { id: 'Arrivals', first: 0, count: 9, ...box });
  cutDistrictPaths(city, vertices);
  assert.equal(city.parts[1]!.count, 6);
  const depths = new Set([0, 1].map((n) => vertices[n * 36 + 2]));
  assert.deepEqual(depths, new Set([24.805, 20.35].map(Math.fround)));
});

test('train clears the north walking lanes and the courier keeps its plumes during relocation', () => {
  const city = court();
  const shape = (name: string, y: number, z: number): City['movers'][number] => ({
    name,
    lit: true,
    pts: [[1, y, z]],
    track: [[0, 0, 0]],
  });
  city.movers.push(shape('car0', -0.77, -44), shape('burn1', 1, -59), shape('ember0', 2, 10));
  city.parts.push({
    id: 'Perimeter / Courier ascent',
    first: 0,
    count: 0,
    min: [0, 0, 0],
    max: [1, 1, 1],
    track: [[0, 0, -58, 0]],
  });
  expandCourt(city, new Float32Array(), () => [0, 0, 1, 1]);
  assert.ok(city.movers[0]!.pts[0]![1] > 12);
  assert.equal(city.parts[0]!.track[0]![2] - city.movers[1]!.pts[0]![2], 1);
  assert.deepEqual(city.movers[2]!.pts, [[1, 2, 10]]);
});

test('all terminals share three live tribute rows, each with a solid plinth and no detached board', () => {
  const city = court();
  const signs: string[] = [];
  const mesh = new DistrictMesh(city, 'north', (text) => {
    signs.push(text);
    return [0, 0, 1, 1];
  });
  courtAnnex(mesh);
  memorialRing(mesh);
  const vertices = mesh.finish();
  assert.ok(vertices.every(Number.isFinite));
  assert.equal(terminals.length, 8);
  assert.equal(signs.includes('DEPARTURES'), false);
  for (let i = 0; i < 3; i++)
    assert.equal(signs.filter((sign) => sign === 'REMEMBRANCE 0' + i).length, terminals.length);
  for (const { x, z } of terminals) {
    const block = city.blocks.find((b) => Math.hypot(x - b.x, z - b.z) < 0.2)!;
    assert.ok(block);
    for (const side of [-1, 1]) {
      const edgeX = block.x + (side * block.w * block.c + block.d * block.s) / 2;
      const edgeZ = block.z + (-side * block.w * block.s + block.d * block.c) / 2;
      const heights: number[] = [];
      for (let i = 0; i < vertices.length; i += 12)
        if (Math.abs(vertices[i]! - edgeX) < 1e-5 && Math.abs(vertices[i + 2]! - edgeZ) < 1e-5)
          heights.push(vertices[i + 1]!);
      assert.equal(Math.min(...heights), 0, 'base reaches pavement on both sides');
      assert.ok(Math.max(...heights) >= 0.18, 'uprights meet the base');
    }
  }
});

test('four illuminated keys on every terminal match the quadrant order even on diagonal approaches', () => {
  const mesh = new DistrictMesh(court(), 'north', () => [0, 0, 1, 1]);
  memorialRing(mesh);
  const vertices = mesh.finish();
  for (const station of terminals) {
    const found = new Map<string, number>();
    for (let i = 0; i < vertices.length; i += 12) {
      if (vertices[i + 11] !== 11 || vertices[i + 4] !== 1 || Math.abs(vertices[i + 1]! - 1.1115) > 0.001) continue;
      const x = vertices[i]!,
        z = vertices[i + 2]!;
      const across = x * station.nz - z * station.nx,
        depth = x * station.nx + z * station.nz;
      if (across < 0.7 || across > 0.9 || depth < 4.9 || depth > 5.1) continue;
      const key = Number(across > 0.8) + Number(depth > 5) * 2;
      const color =
        '#' +
        [6, 7, 8]
          .map((index) =>
            Math.round(vertices[i + index]! * 255)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('');
      assert.equal(color, relayColors[key]);
      found.set(color, (found.get(color) ?? 0) + 1);
    }
    assert.equal(found.size, 4);
    assert.ok([...found.values()].every((count) => count === 6));
  }
});

test('all active districts, the Union counter and frigate signs fit the shared lettering atlas', () => {
  const city = court();
  for (const id of ['Lookout', 'Sol memorial', 'High market', ...avenues.map((item) => item.faction)])
    city.parts.push({ id, track: [], min: [0, 0, 0], max: [0, 0, 0], first: 0, count: 0 });
  const signs = new Set<string>();
  expandCourt(city, new Float32Array(), (label) => {
    signs.add(label);
    return [0, 0, 1, 1];
  });
  for (const name of ['UNION AVENUE', 'UNIONMASTER', 'AIRLOCK', 'FURNISH', 'GALACTIC MAP']) assert.ok(signs.has(name));
  assert.ok(signs.size <= 32, 'The reserved atlas area has eight rows of four signs.');
});
