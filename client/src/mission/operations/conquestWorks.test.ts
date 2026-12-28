import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FACTIONS } from '../../../../shared/war/war.ts';
import type { G, Point } from '../render/g.ts';
import { FLOATS } from '../render/geometry.ts';
import { standsAt, type Stage } from './breakable.ts';
import { colours, fortify, foundations, type Outpost } from './conquestWorks.ts';
import { FieldWear } from './fieldDamage.ts';
import { distance, random } from './land.ts';
import { drawOutposts, drawWork } from './outpostArt.ts';
import type { Region } from './regions.ts';
import { siteFrame } from './siteKit.ts';
import { OpenGround } from './sortiePlan.ts';
import { capture } from './meshForTests.ts';

// A clear patch for the full kit. The tests in conquestPlan deploy on real terrain through the mission door.
const flat = {
  height: () => 2,
  bed: () => 2,
  roads: [],
  trails: [],
  roadDistance: () => 70,
  radius: 768,
} as unknown as Region;
const ground = new OpenGround(flat, { x: 0, z: 0 }, []);
ground.flood(ground.near({ x: 0, z: 0 }), 1, 2);
const flags = [-222, -111, 0, 111, 222].map((x) => ({ x, z: 0 }));
const sides = { ours: 'Crimson', theirs: 'Jovian', attacks: true, garrison: null } as const;
const { parts, outposts } = fortify(ground, flags, sides, () => true, 4096, random(42))!;
const one = (kind: Outpost['kind']) => outposts.find((p) => p.kind === kind)!;

test('both armies field buildings in their own livery and all the works have collision through demolition', () => {
  assert.deepEqual(new Set(outposts.map((p) => p.army)), new Set([sides.ours, sides.theirs]));
  assert.equal(new Set(parts.map((p) => p.id)).size, parts.length);
  const paved = foundations(ground, outposts);
  for (const site of outposts) {
    const start = parts.indexOf(site.parts[0]!);
    assert.deepEqual(parts.slice(start, start + site.parts.length), site.parts);
    assert.equal(paved[ground.near(site)], 1);
    assert.ok(site.parts.every((p) => p.built?.of === site.id && p.paint === colours(site.army).paint));
    const box = (stage: Stage) => site.parts.filter((p) => standsAt(p.built!.stages, stage));
    const tops = ([0, 1, 2] as const).map((stage) => Math.max(...box(stage).map((p) => p.y + p.h / 2)));
    assert.ok(tops[0]! >= tops[1]! && tops[1]! >= tops[2]! && tops[2]! > site.y, site.id);
    const volume = (stage: Stage) => box(stage).reduce((sum, p) => sum + p.w * p.h * p.d, 0);
    assert.ok(volume(2) < volume(1) && volume(1) < volume(0), site.id);
  }
  for (const f of flags) assert.ok(parts.some((p) => p.kind === 'rail' && distance(f, p) < 16));
  assert.equal(
    fortify(ground, flags, sides, () => true, 3, random(42)),
    undefined,
    'a field with no room for cover was accepted',
  );
});

test('panels fit a narrow bend only when they have clearance along their full length', () => {
  const tight = fortify(ground, flags, sides, (_, radius) => radius < 1, 4096, random(42))!;
  assert.equal(tight.outposts.length, 0);
  for (const flag of flags) {
    const close = tight.parts.filter((p) => distance(p, flag) < 16);
    assert.equal(close.length, 4);
    assert.ok(close.every((p) => p.kind === 'rail'));
  }
  // Enough room at the midpoint alone is no good.
  assert.equal(
    fortify(
      ground,
      [flags[2]!],
      sides,
      (p, radius) => radius < 1 && Math.abs(p.x) < 0.6 && Math.abs(p.z - 7) < 0.6,
      4096,
      random(42),
    ),
    undefined,
  );
});

/** Whether nothing solid of a whole work is at a point of its own frame. */
function open(work: Outpost, u: number, v: number, w: number) {
  const { p } = siteFrame(work.x, work.y, work.z, work.angle, work.seed);
  const [x, y, z] = p(u, v, w);
  return !work.parts.some((part) => {
    const dx = x - part.x,
      dz = z - part.z,
      c = Math.cos(part.yaw),
      s = Math.sin(part.yaw);
    return (
      standsAt(part.built!.stages, 0) &&
      Math.abs(dx * c - dz * s) <= part.w / 2 &&
      Math.abs(dx * s + dz * c) <= part.d / 2 &&
      Math.abs(y - part.y) <= part.h / 2
    );
  });
}

test('the shelter has an open entry and firing slit, and the motor works has a clear passage for a vehicle', () => {
  const shelter = one('bunker'),
    bay = one('hangar');
  for (let z = -4; z <= 4; z += 0.15) {
    for (const x of [-2.8, 0, 2.8]) for (const y of [0.3, 2, 3.7]) assert.ok(open(bay, x, y, z));
    if (z <= 1.8) for (const x of [-0.9, 0, 0.9]) assert.ok(open(shelter, x, 1.2, z));
  }
  assert.ok(!open(shelter, 0, 0.82, 2.4));
  assert.ok(open(shelter, 0, 1.58, 2.4));
  assert.ok(!open(shelter, 0, 2.4, 2.4));
  assert.ok(!open(shelter, 0, 3.28, 0));
});

/** Metres along the level line from `eye` towards `to` to the first of some drawn triangles. */
function seen(mesh: readonly number[], eye: Point, to: Point) {
  const [fx, fz] = [to[0] - eye[0], to[2] - eye[2]],
    far = Math.hypot(fx, fz);
  // A corner as it is from the eye: how far beside the line, above it, and along it.
  const corner = (at: number): Point => {
    const [x, y, z] = [mesh[at]! - eye[0], mesh[at + 1]! - eye[1], mesh[at + 2]! - eye[2]];
    return [(x * fz - z * fx) / far, y, (x * fx + z * fz) / far];
  };
  let first = Infinity;
  for (let n = 0; n < mesh.length; n += 3 * FLOATS) {
    const [a, b, c] = corner(n),
      [d, e, f] = corner(n + FLOATS),
      [g, h, i] = corner(n + 2 * FLOATS);
    const det = (d - a) * (h - b) - (g - a) * (e - b),
      j = (b * (g - a) - a * (h - b)) / det,
      k = (a * (e - b) - b * (d - a)) / det;
    if (Math.abs(det) < 1e-9 || j < 0 || k < 0 || j + k > 1) continue;
    first = Math.min(first, c + j * (f - c) + k * (i - c));
  }
  return first;
}

test('a soldier or a shot is stopped at a face that is drawn, from whichever side it comes to a work', () => {
  const start = 9;
  for (const kind of ['bunker', 'hangar', 'relay', 'cabin', 'freight'] as const) {
    const work = one(kind),
      { p } = siteFrame(work.x, work.y, work.z, work.angle, work.seed),
      mesh = capture((g) => drawWork(g, work, 0, false));
    let stopped = 0;
    for (const side of ['front', 'back', 'left', 'right'] as const)
      for (let across = -3.5; across <= 3.5; across += 0.5)
        for (const y of [0.6, 1.5]) {
          const from = side === 'front' || side === 'right' ? 1 : -1;
          const along = (far: number): Point =>
            side === 'front' || side === 'back' ? [across, y, from * (start - far)] : [from * (start - far), y, across];
          let met = 0;
          while (met < 2 * start && open(work, ...along(met))) met += 0.05;
          if (met >= 2 * start) continue;
          const shown = seen(mesh, p(...along(0)), p(...along(2 * start)));
          const told = `${kind}, ${side} ${across} at ${y}: stopped at ${met.toFixed(1)} m, drawn at ${shown.toFixed(1)} m`;
          // What is fixed to a wall stands a little before it.
          assert.ok(shown < met + 0.1 && shown > met - 0.5, told);
          stopped++;
        }
    assert.ok(stopped > 10, kind);
  }
});

test('each Foundry has a distinct instrument silhouette and every site has a cheap distant mesh', () => {
  const relay = one('relay');
  const heights = FACTIONS.map((army) => {
    const data = capture((g) => drawWork(g, { ...relay, army }, 0, false));
    return Math.max(...data.filter((_, i) => i % FLOATS === 1)).toFixed(2);
  });
  assert.equal(new Set(heights).size, FACTIONS.length);
  for (const kind of ['bunker', 'hangar', 'relay', 'cabin', 'freight'] as const) {
    const work = one(kind);
    const whole = capture((g) => drawWork(g, work, 0, false)),
      far = capture((g) => drawWork(g, work, 0, true));
    assert.ok(whole.every(Number.isFinite) && whole.length > far.length * 2, kind);
    assert.ok(whole.length / (FLOATS * 3) < 2200, kind);
    assert.deepEqual(
      whole,
      capture((g) => drawWork(g, work, 0, false)),
    );
    for (const stage of [0, 1, 2] as const) {
      const left = work.parts.filter((p) => standsAt(p.built!.stages, stage));
      const geometry = capture((g) => drawWork(g, work, stage, true));
      assert.equal(geometry.length, left.length * 12 * 3 * FLOATS, kind);
      assert.ok(geometry.every(Number.isFinite));
    }
  }
});

test('a shell changes the standing pieces and invalidates only the affected static and shadow batch', () => {
  const site = one('bunker'),
    wear = new FieldWear(flat, parts);
  const snap = () => {
    const keys = new Map<string, string>();
    const g: Pick<G, 'cache'> = {
      cache(key, _draw, version, usage) {
        assert.equal(usage, 'both');
        keys.set(key, version!);
      },
    };
    drawOutposts(
      g as G,
      { outposts },
      wear,
      'here',
      () => 'both',
      () => false,
    );
    return keys;
  };
  const before = snap(),
    roof = site.parts.find((p) => p.w >= 8)!;
  assert.ok(wear.stands(roof));
  wear.take(
    { parts: [], buildings: [{ id: parts.indexOf(site.parts[0]!), stage: 1, at: 3, dx: 1, dz: 0 }], craters: [] },
    3,
  );
  assert.ok(!wear.stands(roof));
  assert.ok(wear.stands(site.parts[0]!));
  assert.deepEqual(
    [...snap()].filter(([key, rev]) => before.get(key) !== rev).map(([key]) => key),
    ['conquest-' + site.id],
  );
  wear.reset();
  assert.deepEqual(snap(), before);
});
