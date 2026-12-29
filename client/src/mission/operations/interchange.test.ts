import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coveredPasses, nearPass } from './pass.ts';
import { decks, deckOver } from './decks.ts';
import { drawInterchange, drivingLine, interchange } from './interchange.ts';
import { highway } from './highways.ts';
import type { Road } from './layout.ts';
import type { Region } from './regions.ts';
import { distance } from './land.ts';
import { roadside } from './roadside.ts';
import type { G, Point } from '../render/g.ts';

function arm(to: number, x: number, z: number, metres = 300): Road {
  const n = metres / 4;
  return {
    from: 0,
    to,
    minor: false,
    length: metres,
    line: Array.from({ length: n + 1 }, (_, i) => ({ x: 4 * i * x, z: 4 * i * z, y: 10, bridge: false })),
  };
}
function junction(sweep: number) {
  return {
    roads: [arm(1, -1, 0), arm(2, 1, 0), arm(3, Math.sin(sweep), Math.cos(sweep), 180), arm(4, 0, -1, 180)],
    seed: 24,
    height: () => 9.78,
    landmarks: [],
    tunnel: [],
  } as unknown as Region;
}

test('a viaduct carries each damaged guardrail across the next joint and up to the abutment', () => {
  const line = arm(1, 1, 0).line;
  line.forEach((p, i) => {
    p.bridge = i > 0 && i < line.length - 1;
  });
  let bent = 0;
  for (let seed = 0; seed < 12; seed++) {
    const ends = new Map<number, Point>();
    const quad: G['quad'] = (a, b, c, d, colour) => {
      if (colour !== '#8d918b' && colour !== '#796d5c') return;
      if (Math.abs(b[1] - a[1] - 0.33) > 1e-8) return;
      const sign = Math.sign(a[2]),
        previous = ends.get(sign);
      if (previous) assert.deepEqual(a, previous);
      else assert.ok(Math.abs(a[0]) < 1e-8);
      assert.ok(Math.abs(c[1] - d[1] - 0.33) < 1e-8);
      if (d[1] < 10.56) bent++;
      ends.set(sign, d);
    };
    const g = new Proxy({} as G, { get: (_, name) => (name === 'quad' ? quad : () => {}) });
    roadside(g, line, seed, false, 'Causeway', () => 0);
    assert.equal(ends.size, 2);
    for (const p of ends.values()) {
      assert.equal(p[0], 300);
      assert.equal(p[1], 10.57);
    }
  }
  assert.ok(bent > 10);
});

test('no roadside markers, utility poles or wires span the clear approach to a tunnel or a loading yard', () => {
  const line = arm(1, 1, 0).line;
  const excluded = new Uint8Array(line.length);
  excluded.fill(1, 21, 29);
  excluded.fill(1, 43, 52);
  let furniture = 0;
  const check = (x: number) => {
    assert.ok(x < 84 || x > 112);
    assert.ok(x < 172 || x > 204);
    furniture++;
  };
  const quad: G['quad'] = (a, b, c, d) => {
    for (const p of [a, b, c, d]) check(p[0]);
  };
  const box: G['box'] = (x) => check(x);
  for (let seed = 0; seed < 16; seed++)
    roadside({ box, quad } as G, line, seed, false, 'Highway', () => 0, 6, excluded);
  assert.ok(furniture > 150);
});

test('a freight lane takes the highway above both exits, including its shoulders and ramp transitions', () => {
  const land = junction(0),
    route = highway(land),
    plan = interchange(land)!;
  assert.ok(plan);
  assert.equal(plan, interchange(land));
  assert.equal(route.legs.length, 2);
  assert.equal(plan.node, 0);
  assert.equal(plan.piers.length, 6);
  const drive = drivingLine(land);
  assert.equal(drive.length, route.line.length);
  for (let i = 1; i < drive.length; i++) {
    const a = drive[i - 1]!,
      b = drive[i]!;
    assert.ok(distance(a, b) < 4.1);
    assert.ok(Math.abs(b.y - a.y) < 0.58);
  }
  assert.ok(drive.some((p) => p.y > 16));
  // Whatever is on the ground passes beneath all of it that has room for a hull.
  const [over, low] = [true, undefined].map((overhead) => plan.deck.filter((p) => p.overhead === overhead));
  assert.ok(over!.length > 60 && over!.every((p) => p.y - p.h / 2 - land.height(p.x, p.z) > 3.2));
  assert.ok(low!.length > 20 && low!.every((p) => p.y - p.h / 2 - land.height(p.x, p.z) <= 3.2));
  const floor = deckOver(decks(land));
  for (const out of [-1.8, 0, 1.8]) {
    let last = 9.78;
    for (let i = 1; i < plan.line.length; i++) {
      const a = plan.line[i - 1]!,
        b = plan.line[i]!;
      for (let t = 0; t <= 1; t += 0.05) {
        const x = a.x + (b.x - a.x) * t + out * a.nx,
          z = a.z + (b.z - a.z) * t + out * a.nz;
        const y = floor(x, z);
        assert.ok(y !== undefined);
        assert.ok(Math.abs(y - last) < 0.17);
        assert.ok(Math.abs(y + 0.28 - (a.y + (b.y - a.y) * t)) < 0.13);
        last = y;
      }
    }
    assert.ok(Math.abs(last - 9.78) < 0.12);
  }
  for (const road of land.roads.slice(2))
    for (const p of road.line) {
      const height = floor(p.x, p.z);
      if (height !== undefined) assert.ok(height - 0.42 - land.height(p.x, p.z) > 5.3);
      assert.ok(plan.piers.every((post) => distance(p, post) > 12));
    }
  assert.equal(floor(0, 0), undefined);
});
test('an oblique side road has priority over an overpass pier, as does the entrance to a mine', () => {
  assert.equal(interchange(junction(1.45)), undefined);
  const land = junction(0);
  land.landmarks.push({ access: { x: 84, z: 0 } } as Region['landmarks'][number]);
  assert.equal(interchange(land), undefined);
});

test('the painted overpass closes every joint across and along the raised lane', () => {
  const land = junction(0);
  const faces: [Point, Point, Point, Point][] = [];
  drawInterchange(
    {
      box() {},
      rod() {},
      tri() {},
      quad(a, b, c, d) {
        // The upper strips run from one station to the next along X.
        if (Math.abs(a[0] - b[0]) > 3 && a[0] === d[0] && a[1] === d[1]) faces.push([a, b, c, d]);
      },
    },
    land,
  );
  assert.equal(faces.length, 5 * (interchange(land)!.line.length - 1));
  const deck = deckOver(decks(land));
  for (const [i, [a, b, c, d]] of faces.entries()) {
    for (const vertex of [a, b, c, d]) assert.ok(vertex.every(Number.isFinite));
    // The rules' deck rises in steps of under 9 cm. What is painted runs through the middle of each.
    const over = (a[1] + c[1]) / 2 - deck((a[0] + c[0]) / 2, (a[2] + c[2]) / 2)!;
    assert.ok(Math.abs(over) < 0.05, `the ramp is drawn ${over} m over its deck`);
    if (i % 5 !== 0) {
      const prior = faces[i - 1]!;
      assert.deepEqual([prior[3], prior[2]], [a, b]);
    }
    if (i >= 5) {
      const prior = faces[i - 5]!;
      assert.deepEqual([prior[1], prior[2]], [a, d]);
    }
  }
});
test('a buried road retains a measured crown above its vault, never over a bridge or an entrance', () => {
  const road = arm(1, 1, 0);
  const raw = (x: number) => 10 + Math.max(0, 31 - Math.abs(144 - x) * 0.3);
  const bore = coveredPasses([road], [], raw, false)[0]!;
  assert.ok(bore.length > 30);
  assert.ok(bore.some((p) => (p.roof ?? 0) > 18));
  assert.ok(bore.every((p) => road.line.includes(p) && !p.bridge && p.roof! >= 10));
  const trimmed = coveredPasses([arm(1, 1, 0)], [{ x: 96, z: 64, access: { x: 90, z: 0 } }], raw, false)[0]!;
  assert.ok(trimmed.length >= 13 && trimmed.length < bore.length);
  assert.ok(trimmed.every((p) => p.x > 126));
  assert.equal(coveredPasses([arm(1, 1, 0)], [{ x: 144, z: 64, access: { x: 144, z: 0 } }], raw, false).length, 0);
  for (const p of road.line) p.bridge = true;
  assert.equal(coveredPasses([road], [], raw, false).length, 0);
});

test('a narrower second ridge retains its peak without roofing the open valley between bores', () => {
  const road = arm(1, 1, 0, 800);
  const raw = (x: number) => 10 + Math.max(0, 28 - Math.abs(220 - x) * 0.11, 56 - Math.abs(580 - x) * 1.7);
  const [tunnel, ...otherPasses] = coveredPasses([road], [], raw, false);
  assert.ok(tunnel && tunnel.includes(road.line[55]!));
  assert.equal(otherPasses.length, 1);
  const narrow = otherPasses[0]!;
  assert.ok(narrow.includes(road.line[145]!));
  assert.equal(road.line[145]!.roof, 55);
  assert.equal(narrow[0]!.roof, 10);
  assert.equal(narrow.at(-1)!.roof, 10);
  assert.ok(nearPass({ tunnel, otherPasses }, { x: 580, z: 20 }, 31));
  assert.ok(!nearPass({ tunnel, otherPasses }, { x: 450, z: 0 }, 31));
  assert.equal(road.line[115]!.roof, undefined);
});
