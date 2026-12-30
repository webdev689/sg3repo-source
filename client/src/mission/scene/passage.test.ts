import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Run } from '../run.ts';
import { wallInView } from '../wreck/bulkhead.ts';
import { passage, passageHint, routeLength, transitTurn } from './passage.ts';

import { runs, section } from '../passages.ts';
import { pin, view } from './shipPlan.ts';
import { launchZ, rifleZ, sector, transit, unbriefed } from './guidance.ts';

type Wall = Run['walls'][number];
type Panel = ReturnType<typeof panel>;
function scene(x: number, z: number, ...walls: Wall[]): Pick<Run, 'p' | 'walls'> & { cover: Panel[] } {
  const motion = { kind: 'ground', height: 0, ledge: 0 };
  return { p: { x, z, yaw: (Math.sign(x) * Math.PI) / 2, motion } as Run['p'], walls, cover: [] };
}

const seal: Wall = { x: -21, z: 196, w: 1.45, d: 5.2, high: 4.83, kind: 'frag', broken: -1 };
const well: Wall = { ...seal, kind: 'hull', turbine: true, x: 0, z: 196.5, w: 10, d: 5, high: 2.4 };
const panel = (x: number, z: number, high: number) => ({
  x,
  z,
  high,
  side: true,
  hp: 4,
  at: -1,
  dx: 0,
  dz: 0,
  scar: 0,
});
const grounded = (height: number) =>
  ({
    kind: 'ground',
    height,
    tick: 0,
    low: false,
    crouch: 0,
    ledge: 0,
    impact: 0,
    armed: true,
    charge: 1,
  }) as const;

test('the opening marker leads to the yellow line and then the seam until the frag goes off', () => {
  const run = scene(-13, 198, { ...seal });
  assert.deepEqual(passage(run, -26, 196), [
    [-14, 196],
    [-21, 196],
    [-26, 196],
  ]);
  run.p.x = -14;
  run.p.z = 196;
  assert.deepEqual(passage(run, -26, 196), [
    [-21, 196],
    [-26, 196],
  ]);
  assert.equal(passageHint(run, false, false), '');
  assert.equal(passageHint(run, false, true), '');
  assert.equal(passageHint(run, true, false), '');
  run.p.x = -14.36;
  assert.deepEqual(passage(run, -26, 196)[0], [-14, 196], 'even a short step past the safe stance must update the pin');
  run.p.x = -18;
  assert.equal(passageHint(run, false, false), '');
  assert.deepEqual(passage(run, -26, 196)[0], [-14, 196]);
  assert.ok(wallInView(run.walls, [-26, 1, 196], [-16, 1, 196]));
  run.walls[0]!.broken = 0;
  assert.deepEqual(passage(run, -26, 196), [[-26, 196]]);
  assert.equal(passageHint(run, false, false), '');
  assert.ok(!wallInView(run.walls, [-26, 1, 196], [-16, 1, 196]));
});

test('leaving either height of cover still routes around the closed turbine and the opposite rail', () => {
  const run = scene(9.9, 196.45, well, seal);
  for (const x of [-10, 10])
    run.cover.push(panel(x, 194.56, 1.8), panel(x, 195.52, 1.2), panel(x, 196.48, 1.2), panel(x, 197.44, 1.8));
  const blocked = [
    { ...well, w: well.w + 0.46, d: well.d + 0.46 },
    { ...well, x: -10, z: 196, w: 0.68, d: 3.84 },
  ];
  for (const [z, height] of [
    [196.45, 1.2],
    [197.44, 1.8],
    [196, 1.2],
    [196.93, 1.8],
  ] as const) {
    run.p.z = z;
    run.p.motion = grounded(height);
    const way = passage(run, -26, 196);
    assert.deepEqual(way.slice(-3), [
      [-14, 196],
      [-21, 196],
      [-26, 196],
    ]);
    let start: [number, number, number] = [run.p.x, 1, z];
    for (const [x, next] of way) {
      assert.ok(!wallInView(blocked, start, [x, 1, next]));
      start = [x, 1, next];
    }
  }
});

test('a distant visible corner cannot force a detour away from the west breaker', () => {
  const run = scene(9.9, 196.45, well, seal, {
    ...well,
    x: 16.14,
    z: 199,
    w: 2.92,
    d: 0.76,
    turbine: false,
  });
  run.cover.push(panel(10, 194.56, 1.8), panel(10, 195.52, 1.2), panel(10, 196.48, 1.2), panel(10, 197.44, 1.8));
  run.p.motion = grounded(1.2);
  const way = passage(run, -26, 196);
  assert.deepEqual(way.at(-1), [-26, 196]);
  assert.ok(way[0]![0] < run.p.x, 'step off the west face');
  assert.ok(routeLength({ p: run.p, ramps: [] }, way) < 39);
});

test('the first leg can leave cover sideways through a narrow gap beside the archive wall', () => {
  const wall: Wall = { ...seal, kind: 'hull', x: -8.5, z: 70, w: 3, d: 0.76 };
  const run = scene(-9.75, 70.69, wall, { ...wall, x: -7, z: 69.925, w: 0.82, d: 5.65 });
  run.cover.push(panel(-10, 70.48, 1.2), panel(-10, 71.44, 1.8));
  run.p.motion = grounded(1.2);
  const way = passage(run, 26, 70);
  assert.deepEqual(way.at(-1), [26, 70]);
  const [x, z] = way[0]!;
  assert.ok(x < -10.57);
  assert.ok(z > 70.61 && z < 70.73);
  assert.equal(transitTurn(run, way), way[0], 'the compass must keep a short step that clears the wall');
});

test('only the current support is exempt, including on a cache hit after a tiny step', () => {
  const run = scene(9.45, 196);
  run.cover.push(panel(10, 196, 1.2));
  run.p.motion = grounded(1.2);
  const route = passage(run, 15, 196);
  assert.deepEqual(route, [[15, 196]]);
  run.p.x = 9.46;
  assert.equal(passage(run, 15, 196), route);
  run.p.x = 9.42;
  assert.ok(passage(run, 15, 196).length > 1);
  run.p.x = 9.45;
  run.p.motion = { ...grounded(1.2), kind: 'fall' };
  assert.deepEqual(passage(run, 15, 196), []);
  run.p.motion = grounded(1.2);
  assert.deepEqual(passage(run, 15, 196), [[15, 196]]);
  run.cover[0]!.high = 1.8;
  assert.deepEqual(passage(run, 15, 196), []);
});

test('a blocked destination or throwing stance never fabricates the remaining steps', () => {
  const obstacle = { ...well, x: -14, z: 196, w: 1, d: 1 };
  const run = scene(-12, 196, obstacle, seal);
  assert.deepEqual(passage(run, -14, 196), []);
  assert.deepEqual(passage(run, -26, 196), []);
  obstacle.x = -26;
  assert.deepEqual(passage(run, -26, 196), []);
  obstacle.broken = 0;
  assert.deepEqual(passage(run, -26, 196)[0], [-14, 196]);
});

test('bearing across the two bays returns through the gallery and avoids the blocking wall', () => {
  const run = scene(-26, 196, { ...seal, x: -9, d: 6, w: 0.82, kind: 'hull' });
  const path = passage(run, 26, 70);
  assert.deepEqual(path.at(-1), [26, 70]);
  assert.ok(path.some(([x]) => Math.abs(x) < 2.7));
  let start: [number, number, number] = [-26, 1, 196];
  for (const [x, z] of path) {
    assert.ok(!wallInView(run.walls, start, [x, 1, z]));
    start = [x, 1, z];
  }
  assert.deepEqual(passage(run, 0, -101), [[0, -101]]);
});

test('shooting out the last guardrail clears the route in the very next frame', () => {
  const run = scene(4, 196, seal);
  run.cover.push({ x: 10, z: 196, high: 1.8, side: true, hp: 4, at: -1, dx: 0, dz: 0, scar: 0 });
  assert.ok(passage(run, 15, 196).length > 1);
  run.cover[0]!.hp = 0;
  assert.deepEqual(passage(run, 15, 196), [[15, 196]]);
});

test('a marker keeps its route while the player moves under a quarter metre, and not once the steel changes', () => {
  const run = scene(4, 196, seal);
  run.cover.push({ x: 10, z: 196, high: 1.8, side: true, hp: 4, at: -1, dx: 0, dz: 0, scar: 0 });
  const route = passage(run, 15, 196);
  run.p.x = 4.2;
  assert.equal(passage(run, 15, 196), route);
  run.p.x = 4.3;
  const moved = passage(run, 15, 196);
  assert.notEqual(moved, route);
  run.cover[0]!.hp = 0;
  assert.notEqual(passage(run, 15, 196), moved);
});

test('the ledge invites a mantle or climb from either side, and blocks threats only below its lip', () => {
  const run = scene(18, 196, { ...seal, x: 21, kind: 'mantle', high: 1.27 });
  assert.equal(passageHint(run, false, false), 'Approach the yellow ledge');
  assert.ok(!wallInView(run.walls, [18, 1.6, 196], [23, 1.6, 196]));
  assert.ok(wallInView(run.walls, [18, 1, 196], [23, 1, 196]));
  run.p.x = 24;
  assert.equal(passageHint(run, false, false), '');
  run.p.yaw = -Math.PI / 2;
  run.walls[0]!.kind = 'climb';
  run.walls[0]!.high = 1.84;
  assert.equal(passageHint(run, false, true), 'Approach the yellow ledge');
  assert.ok(wallInView(run.walls, [18, 1.6, 196], [23, 1.6, 196]));
});

test('the return bearing clears the corner when the player brushes the west switchgear', () => {
  const wall: Wall = { ...seal, x: -15.6, z: 198.6, w: 4.1, d: 0.76, kind: 'hull' };
  const run = scene(-18.002, 198.899, wall);
  const way = passage(run, -12.31, 199.43);
  assert.ok(way.length > 1);
  const [x, z] = way[0]!;
  assert.ok(x < run.p.x && z > wall.z + wall.d / 2);
  assert.deepEqual(way.at(-1), [-12.31, 199.43]);
});

test('the intake is beyond the bends and its rifle is hidden from the task list until the player sees the scouts', () => {
  const start = scene(0, 430);
  const route = passage(start, 0, rifleZ);
  assert.ok(route.length > 15);
  assert.ok(routeLength({ ...start, ramps: [] }, route) > 150);
  assert.equal(transit('search', 430, false, true)?.destination, 'Intake');
  assert.equal(transit('search', 303, false, true), undefined);
  assert.equal(transit('search', 320, false, true, 300)?.destination, 'Intake');
  assert.equal(unbriefed('breach', 270), true);
  assert.equal(unbriefed('breach', 217), false);
  assert.equal(unbriefed('survivors', 190), true);
  assert.equal(unbriefed('survivors', 90), false);
  assert.equal(transit('survivors', 61, true, true)?.z, launchZ);
  assert.equal(transit('survivors', 61, true, false), undefined);
  assert.equal(transit('survivors', 61, false, true), undefined);
});

test('deck names distinguish each corridor, destination and the isolated throw drill', () => {
  assert.deepEqual(
    [430, 294, 238, 196, 144, 70, 9, -50, -60, -84].map((z) => sector(z, false)),
    ['TRIAGE', 'INTAKE', 'PUMPS', 'POWER', 'QUARANTINE', 'ARCHIVE', 'OSSUARY', 'DROP ZONE', 'VAULT', 'AIRLOCK'],
  );
  assert.equal(sector(0, true), 'THROW DRILL');
});

test('north-up map follows every bend and climb in both directions without centring outside the view', () => {
  for (const run of runs) {
    for (let i = 0; i < run.length - 1; i++) {
      const point = section((run[i]!.z + run[i + 1]!.z) / 2)!;
      for (const sign of [-1, 1]) {
        const x = point.x + sign * 0.7 * point.r;
        const target = sign === -1 ? run.at(-1)! : run[0]!;
        const route = passage(scene(x, point.z), target.x, target.z);
        let u = x,
          v = point.z;
        for (const [a, b] of route) {
          const mid = section((v + b) / 2)!;
          assert.ok(Math.abs((u + a) / 2 - mid.x) < mid.r);
          u = a;
          v = b;
        }
        assert.equal(u, target.x);
        assert.equal(v, target.z);
        for (const zoom of [false, true]) {
          const map = view(x, point.z, zoom, false, false);
          const waypoint = pin(map, [x, point.z], route);
          for (const [xx, yy] of [
            [map.across(x), map.down(point.z)],
            [waypoint.x, waypoint.y],
          ] as const) {
            assert.ok(xx >= map.gutter + 60 && xx <= 466);
            assert.ok(yy >= 74 && yy <= 296);
          }
        }
      }
    }
  }
});

test('the continuation arrow lands on the route at the edge of the map instead of the final station bearing', () => {
  const map = view(0, 430, false, false, false);
  const route = passage(scene(0, 430), 0, rifleZ);
  const waypoint = pin(map, [0, 430], route);
  assert.ok(waypoint.angle !== undefined);
  assert.ok(waypoint.x < map.across(0) - 30);
  assert.ok(Math.abs(waypoint.y - 89) < 0.01);
});

test('the connectors are the room’s own, stop for stop', () => {
  const rust = readFileSync(new URL('../../../../crates/mission/src/passages.rs', import.meta.url), 'utf8');
  const table = rust.slice(rust.indexOf('pub const RUNS'));
  const inner = table.slice(table.indexOf('= &[') + 4, table.indexOf('\n];'));
  const theirs = [...inner.matchAll(/&\[([^\]]*)\]/g)].map(([, run]) =>
    [...run!.matchAll(/slice_at\(([^)]*)\)/g)].map(([, args]) => {
      const [z, x, r, y] = args!.split(',').map(Number);
      return { x, z, r, y };
    }),
  );
  assert.deepEqual(theirs, runs);
});

test('a bearing out of a side aisle clears the end of each island before returning to the centre', () => {
  const rust = readFileSync(new URL('../../../../crates/mission/src/maze.rs', import.meta.url), 'utf8');
  for (const [name, side] of [
    ['WARD', -1],
    ['GLASS', -1],
    ['CARGO', 1],
  ] as const) {
    const island = rust.match(
      new RegExp(`const ${name}: Wall = Wall \\{ x: ([^,]+), z: ([^,]+), w: ([^,]+), depth: ([^,]+),`),
    );
    const [x, z, w, d] = island!.slice(1).map(Number) as [number, number, number, number];
    assert.ok([x, z, w, d].every(Number.isFinite), name);
    const wall: Wall = { ...seal, kind: 'hull', x, z, w, d, high: 8 };
    for (const direction of [-1, 1]) {
      const start = x + side * (w / 2 + 0.73);
      for (const offset of [-4.95, -4.62, -4.28, -3.68, -1.2, 0, 1.6, 3.5, 4.2]) {
        const origin = z + direction * offset;
        const state = scene(start, origin, wall);
        const goal = z + direction * 10;
        const path = passage(state, section(goal)!.x, goal);
        let previous: [number, number, number] = [start, 4, origin];
        for (const [u, v] of path) {
          assert.ok(!wallInView([wall], previous, [u, 4, v]));
          previous = [u, 4, v];
        }
      }
    }
  }
});

test('a pilot facing the end of a cabinet sees a turn around its inside corner', () => {
  for (const [x, z, w, d] of [
    [-19.75, 384, 1.65, 7],
    [6, 143, 2.1, 6.6],
    [-11.65, 9, 3, 6.4],
  ] as const) {
    const wall: Wall = { ...seal, kind: 'hull', x, z, w, d, high: 8 };
    for (const dir of [-1, 1])
      for (const clearance of [0.37, 0.54, 0.88, 1.29]) {
        const start = z - dir * (d / 2 + clearance);
        const state = scene(x, start, wall);
        const dest = z + dir * 9;
        let previous: [number, number, number] = [x, 4, start];
        for (const [u, v] of passage(state, section(dest)!.x, dest)) {
          assert.ok(!wallInView([wall], previous, [u, 4, v]));
          previous = [u, 4, v];
        }
      }
  }
});

test('diagonal guides out of the end-cap margin clear the full walking radius in both directions', () => {
  const rust = readFileSync(new URL('../../../../crates/mission/src/maze.rs', import.meta.url), 'utf8');
  for (const [name, side] of [
    ['WARD', -1],
    ['GLASS', -1],
    ['CARGO', 1],
  ] as const) {
    const island = rust.match(
      new RegExp(`const ${name}: Wall = Wall \\{ x: ([^,]+), z: ([^,]+), w: ([^,]+), depth: ([^,]+),`),
    );
    const [x, z, w, d] = island!.slice(1).map(Number) as [number, number, number, number];
    assert.ok([x, z, w, d].every(Number.isFinite), name);
    const wall: Wall = { ...seal, kind: 'hull', x, z, w, d, high: 8 };
    const body = { ...wall, w: w + 0.46, d: d + 0.46 };
    for (const dir of [-1, 1]) {
      const end = z + dir * 10;
      for (const [offset, clearance] of [
        [d / 2 + 0.15, 0.34],
        [d / 2 - 0.1, 0.235],
        [-d / 2 - 0.25, 0.08],
      ] as const) {
        const sx = x + side * (w / 2 + clearance),
          sz = z + dir * offset;
        let a: [number, number, number] = [sx, 4, sz];
        for (const [u, v] of passage(scene(sx, sz, wall), section(end)!.x, end)) {
          assert.ok(!wallInView([body], a, [u, 4, v]), 'guide clips the pilot at ' + [sx, sz].join(','));
          a = [u, 4, v];
        }
      }
    }
  }
});

test('live feet decide the action on an unmarked edge even from higher ground', () => {
  const run = scene(9, 196);
  run.p.motion = { kind: 'ground', height: 0.4, ledge: 1.35 } as NonNullable<Run['p']['motion']>;
  assert.match(passageHint(run, false, false), /Space.*Climb/);
  run.p.motion = { ...run.p.motion, ledge: 1.36 };
  assert.match(passageHint(run, false, true), /LB.*Climb/);
  assert.equal(passageHint(run, true, false), 'Climb');
  run.p.motion = { ...run.p.motion, ledge: 0 };
  assert.equal(passageHint(run, false, false), '');
});

test('the live compass never cuts a cabinet corner short on either side of the ward or scanners', () => {
  for (const [x, z, w, d] of [
    [-19.75, 384, 1.65, 7],
    [-10.75, 364.5, 1.85, 4.3],
    [5.15, 335, 1.85, 4.3],
  ] as const) {
    const wall: Wall = { ...seal, kind: 'hull', x, z, w, d, high: 8 };
    const body = { ...wall, w: w + 0.46, d: d + 0.46 };
    for (const dir of [-1, 1]) {
      const end = z + dir * 10;
      for (const offset of [-0.4, -0.075, 0, 0.075, 0.4]) {
        // At the end of the island the required turn can be less than
        // 1.6 m away. Checking the underlying route alone missed this.
        const start = z - dir * (d / 2 + 0.85);
        const state = scene(x + offset, start, wall);
        const path = passage(state, section(end)!.x, end);
        const [u, v] = transitTurn(state, path)!;
        assert.ok(!wallInView([body], [state.p.x, 4, start], [u, 4, v]));
      }
    }
  }
});
