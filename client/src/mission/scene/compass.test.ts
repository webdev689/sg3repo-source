import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Ctx } from './frame.ts';
import { compassPin, type PinLook } from './compassPin.ts';
import { edges, REF_SCREEN } from './screen.ts';
import type { Run } from '../run.ts';
import { drawCompass, heading, navigation, pins } from './compass.ts';

function yard() {
  return {
    step: 'pad',
    age: 10,
    host: [],
    p: { x: 0, z: -89, yaw: 0 },
    walls: [],
    cover: [],
    sites: [
      { x: -36, z: -114, linked: false, progress: 0, radius: 3 },
      { x: 34, z: -129, linked: false, progress: 0, radius: 3 },
    ],
  } as unknown as Run;
}

test('the two ground relays keep their wrist IDs through selection, reordering, linking and extraction', () => {
  const run = yard();
  const first = navigation(run);
  assert.deepEqual(
    first.waypoints.map((m) => [m.id, m.distance, Math.sign(m.bearing)]),
    [
      [1, 44, -1],
      [2, 53, 1],
    ],
  );
  const chosen = navigation(run, 1);
  assert.deepEqual(
    chosen.waypoints.map((m) => [m.id, m.focus]),
    [[2, true]],
  );
  run.p.x = 33;
  run.p.z = -129;
  assert.equal(navigation(run).current, run.sites[1]);
  assert.equal(navigation(run).waypoints[0]!.id, 2);
  run.sites = [run.sites[0]!, { ...run.sites[1]!, linked: true }];
  assert.deepEqual(
    navigation(run, 1).waypoints.map((m) => m.id),
    [1],
  );
  run.sites = run.sites.map((site) => ({ ...site, linked: true }));
  run.p.x = 0;
  run.p.z = -101;
  assert.equal(navigation(run).ready, true);
  assert.deepEqual(
    navigation(run).waypoints.map((m) => [m.id, m.distance]),
    [[0, 0]],
  );
  run.host = [
    { t: 1, hp: 10, x: 0, z: -125 },
    { t: 2, hp: 8, x: 5, z: -101 },
  ] as unknown as Run['host'];
  const contact = navigation(run);
  assert.equal(contact.ready, false);
  assert.deepEqual(
    contact.waypoints.map((w) => [w.threat, w.distance]),
    [['contact', 5]],
  );
});
test('the relay pin leads away from the bow before turning across its projecting machinery', () => {
  const run = yard();
  for (const sign of [-1, 1]) {
    for (const x of [13.05, 2.45]) {
      run.p.x = sign * x;
      run.p.z = -86.7;
      const target = (x > 13 ? -sign : sign) > 0 ? 1 : 0;
      const pin = () => navigation(run, target).waypoints[0]!;
      assert.equal(pin().bearing, 0);
      run.p.z = -87.7;
      const relay = run.sites[target]!;
      assert.equal(pin().bearing, Math.atan2(relay.x - run.p.x, run.p.z - relay.z));
    }
  }
});

test('compass wraps north and separates coincident targets while preserving their bearings', () => {
  const rad = Math.PI / 180;
  assert.deepEqual(
    [-1, 0, 359.75, 360, 361].map((a) => heading(a * rad)),
    [359, 0, 0, 0, 1],
  );
  const waypoints = navigation(yard()).waypoints.map((m) => ({ ...m, bearing: rad }));
  const marks = pins(359 * rad, waypoints);
  assert.equal(marks[0]!.stem, 3);
  assert.equal(marks[1]!.stem, 3);
  assert.deepEqual(
    marks.map((m) => m.x),
    [-6, 12],
  );
  for (const direction of [-1, 1]) {
    const behind = pins(-direction * 160 * rad, waypoints);
    assert.ok(behind.every((m) => m.turn === direction && Math.abs(m.x) <= 122));
    assert.equal(behind[1]!.x - behind[0]!.x, 18);
    assert.ok(behind.some((m) => m.x === direction * 122));
    // An in-view pin can round to the same edge pixel as an off-screen one.
    const edge = waypoints.map((m) => ({ ...m, bearing: direction * (m.id === 1 ? 120 : 93.9) * rad }));
    assert.ok(pins(0, edge).some((m) => m.turn === direction && m.x === direction * 122));
  }
});
test('three places behind one another each keep a readable pin, in order, wherever they lie', () => {
  const rad = Math.PI / 180,
    three = [3, 1, 2].map((id) => ({ id, bearing: (60 + id) * rad, distance: 9, focus: id === 1 }));
  for (const turn of [0, 60, 61.5, 160, 200, 300]) {
    const at = pins(turn * rad, three).map(({ x }) => x);
    assert.ok(
      at.every((x) => Math.abs(x) <= 122) && at[1]! - at[0]! >= 18 && at[2]! - at[1]! >= 18,
      `${turn}: ${at.join()}`,
    );
  }
  assert.deepEqual(
    pins(62 * rad, three).map(({ id, x }) => [id, x]),
    [
      [1, -18],
      [2, 0],
      [3, 18],
    ],
  );
});
test('an interior compass pin leads around a bulkhead, using the next traversable point', () => {
  const run = yard();
  run.step = 'breach';
  assert.equal(navigation(run).waypoints.length, 0, 'the vent ambush holds route guidance');
  run.age = 15;
  run.p.x = -13;
  run.p.z = 198;
  run.furthestZ = 196;
  run.sites = [{ ...run.sites[0]!, x: -26, z: 196 }];
  run.walls = [{ x: -21, z: 196, w: 1.45, d: 5.2, high: 4.83, kind: 'frag', broken: -1 }];
  const wp = navigation(run).waypoints[0]!;
  assert.equal(wp.bearing, Math.atan2(-3, 2));
  assert.equal(wp.distance, 14);
});

test('the boss pin follows the Bulwark and the air strike retains the wrist transmat destination', () => {
  const run = yard();
  run.step = 'boss';
  run.host = [{ kind: 'bulwark', x: 10, z: -89, t: 1, hp: 8 }] as unknown as Run['host'];
  const target = navigation(run).waypoints[0]!;
  assert.equal(target.threat, 'boss');
  assert.equal(target.bearing, Math.PI / 2);
  run.step = 'strafe';
  assert.equal(navigation(run).waypoints[0]?.distance, 12);
});

test('an unreachable station keeps its task ID without a straight-through bearing', () => {
  const run = yard();
  run.step = 'breach';
  run.age = 15;
  run.p.x = 6;
  run.p.z = run.furthestZ = 196;
  run.sites = run.sites.map((s, i) => ({ ...s, x: i ? 26 : -26, z: 196 }));
  run.walls = [{ x: -26, z: 196, w: 2, d: 2, high: 4.83, kind: 'hull', broken: -1 }];
  assert.deepEqual(
    navigation(run).waypoints.map((w) => w.id),
    [2],
  );
  assert.deepEqual(navigation(run, 0).waypoints, []);
  run.walls[0]!.broken = 0;
  assert.equal(navigation(run, 0).waypoints[0]?.id, 1);
});

test('a single slim compass band contains only direction letters and embedded waypoint IDs', () => {
  const labels: { text: string; x: number; y: number }[] = [];
  const ctx = {
    save() {},
    restore() {},
    scale() {},
    translate() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    fillRect(x: number, y: number, w: number, h: number) {
      assert.ok(x >= -136 && x + w <= 136 && y >= 12 && y + h <= 32);
    },
    fillText(text: string, x: number, y: number) {
      labels.push({ text, x, y });
    },
  } as unknown as Ctx;
  const screen = edges(REF_SCREEN);
  const points = navigation(yard()).waypoints;
  drawCompass(ctx, screen, 0, []);
  assert.deepEqual(
    labels.map((l) => l.text),
    ['W', 'NW', 'N', 'NE', 'E'],
  );
  for (let deg = 0; deg < 360; deg++) {
    labels.length = 0;
    drawCompass(ctx, screen, (deg * Math.PI) / 180, points);
    const ids = labels.filter((l) => l.text === '1' || l.text === '2');
    assert.equal(ids.length, 2);
    assert.ok(Math.abs(ids[0]!.x - ids[1]!.x) >= 18);
    for (const label of labels) {
      assert.ok(label.y >= 24 && label.y <= 27);
      if (ids.includes(label)) continue;
      assert.match(label.text, /^(N|NE|E|SE|S|SW|W|NW)$/);
      assert.ok(ids.every((id) => Math.abs(label.x - id.x) >= 13));
    }
  }
});

test('a waypoint shows by its shape whether it is the nearest, another, the tracked one or a threat', () => {
  const shape = (look?: PinLook) => {
    const rows: string[] = [];
    const ctx = {
      fillStyle: '',
      font: '',
      fillText: (text: string) => rows.push(text),
      fillRect: (x: number, y: number, w: number) => rows.push([x, y, w].join()),
    };
    compassPin(ctx as unknown as Ctx, 0, 22, '#fff', look);
    return rows.join(' ');
  };
  const looks: PinLook[] = [{}, { threat: true }, { id: 2 }, { id: 2, hollow: true }, { id: 2, framed: true }];
  assert.equal(new Set(looks.map(shape)).size, looks.length);
});

test('a staged relay guard holds back the transmat bearing without disclosing a hidden enemy', () => {
  const run = yard();
  run.sites = run.sites.map((site) => ({ ...site, linked: true }));
  run.p.z = -101;
  run.host = [{ t: -0.1, hp: 10, x: 5, z: -101 }] as unknown as Run['host'];
  assert.deepEqual(navigation(run).waypoints, []);
  assert.equal(navigation(run).ready, false);
  run.host[0]!.t = 0;
  assert.equal(navigation(run).waypoints[0]?.threat, 'contact');
  run.host[0]!.hp = 0;
  assert.equal(navigation(run).ready, true);
  run.p.x = 2.7;
  assert.equal(navigation(run).ready, true);
  run.step = 'strafe';
  assert.equal(navigation(run).ready, false);
  // In the yard the pin is on what the repair needs next: the ring's tool, and then the Panther it mends.
  run.step = 'repair';
  assert.equal(navigation(run).waypoints.length, 1);
});

test('the rescue map replaces the intake compass until the helper is free', () => {
  const run = yard();
  run.step = 'search';
  run.p.z = 430;
  run.rescue = { phase: 'carry', age: 0 };
  assert.deepEqual(navigation(run).waypoints, []);
  run.rescue = { phase: 'done', age: 4 };
  assert.equal(navigation(run).waypoints.length, 1);
});
