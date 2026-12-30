import assert from 'node:assert/strict';
import { test } from 'node:test';
import { factions } from '../../../../shared/crew/portrait.ts';
import { capitalHull, type CapitalHull } from '../../gpu/capitalHulls.ts';
import { commandHull } from '../keel/commandHull.ts';
import type { Camera, FieldG, G, Model, Point } from '../render/g.ts';
import { FINISH, rgb } from '../render/geometry.ts';
import { fleet, touchdown } from '../scene/conquestFleet.ts';
import { horizon } from '../vehicles/pursuitWorld.ts';
import { ships, skyVessel } from './airTraffic.ts';
import { airframe } from './conflictClock.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = () => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  });
} as unknown as typeof OffscreenCanvas;

const eye: Camera = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

function pen(cam: Camera = eye, depth = 1) {
  const poses: Parameters<G['model']>[] = [];
  const rings: Parameters<G['model']>[] = [];
  const lights: Parameters<G['glow']>[] = [];
  const trails: Parameters<G['tri']>[] = [];
  const g: Partial<FieldG> = {
    cam,
    model: (...pose) => {
      // Independent sections receive the same origin object.
      if (poses.at(-1)?.[4] === pose[4]) rings.push(pose);
      else poses.push(pose);
    },
    glow: (...glow) => void lights.push(glow),
    project: () => ({ x: 0, y: 0, k: 1, depth }),
    tri: (...args) => void trails.push(args),
    quad() {},
    rod() {},
    box() {},
    sprite() {},
  };
  return { poses, rings, lights, trails, g: g as FieldG };
}

function matches(model: Model, hull: CapitalHull, drum = 0) {
  const faces = hull.faces.filter((face) => (face.drum ?? 0) === drum);
  assert.ok(faces.length > 0);
  assert.equal(model.vertices.length, faces.length * 24);
  const first = faces[0]!;
  const last = faces.at(-1)!;
  assert.deepEqual(model.vertices.slice(0, 6), new Float32Array([...first.a, ...rgb(first.color)]));
  assert.deepEqual(model.vertices.slice(-8, -2), new Float32Array([...last.c, ...rgb(last.color)]));
}

test('all thirteen survey ships use the four capital hulls or the commander hull, with two true return courses', () => {
  const track = pen({ ...eye, y: 1800 });
  ships(track.g, 0);
  assert.equal(track.poses.length, 13);
  assert.equal(new Set(track.poses.slice(0, 4).map(([m]) => m)).size, 4);
  for (let i = 0; i < track.poses.length; i++) {
    const [model, x, y, z, centre] = track.poses[i]!;
    const pos = airframe(0, i);
    assert.deepEqual(centre, [pos.x, pos.y, pos.z]);
    matches(model, i < 4 ? capitalHull(i, true) : commandHull(i % 4, true));
    assert.equal(Math.sign(x[0]), Math.sign(airframe(0.05, i).x - pos.x));
    assert.ok(x[0] * (y[1] * z[2] - y[2] * z[1]) > 0);
  }
  const second = pen({ ...eye, y: 1800 });
  ships(second.g, 0.25);
  for (const [i, [model]] of second.poses.entries()) assert.equal(model, track.poses[i]![0]);
  const behind = pen(eye, -200);
  ships(behind.g, 0);
  assert.equal(behind.poses.length, 0);
  assert.equal(behind.lights.length, 0);
});

test('the four pursuit patrols keep their faction across a breakaway', () => {
  for (const omen of [0, 0.5]) {
    const track = pen({ ...eye, y: -1800, z: -4000 });
    horizon(track.g, track.g.cam, 34, true, omen);
    assert.equal(track.poses.length, 4);
    for (const [i, [model, forward, , , origin]] of track.poses.entries()) {
      assert.equal(Math.sign(forward[0]), i % 2 ? 1 : -1);
      assert.ok(origin[1] >= 215);
      assert.ok(omen ? forward[1] > 0 : forward[1] === 0);
      matches(model, capitalHull(i, true));
    }
  }
});

test('Conquest draws the two warring capitals and the low formation of the side on station', () => {
  for (const t of [0, 14]) {
    const track = pen({ ...eye, y: 2300 });
    const state = {
      ours: 'Saturnian',
      theirs: 'Dorset',
      t,
      posts: [{ x: 0, z: -40 }],
      won: null,
      theater: { phase: 3, event: 0 },
    };
    fleet(
      track.g,
      state as unknown as Parameters<typeof fleet>[1],
      false,
      () => true,
      () => 0,
    );
    assert.equal(track.poses.length, 5);
    matches(track.poses[0]![0], capitalHull(2, true));
    matches(track.poses[1]![0], capitalHull(3, true));
    for (const [m] of track.poses.slice(2)) matches(m, commandHull(t ? 2 : 3, true));
    if (t === 0) {
      const [, x, y, z, at] = track.poses[0]!;
      const muzzle = track.lights.find((light) => light[3] === 8.3)!;
      const attached = ([a, b, c]: Point) =>
        at.every((v, j) => Math.abs(v + x[j]! * a + y[j]! * b + z[j]! * c - Number(muzzle[j])) < 1e-6);
      assert.ok(capitalHull(2, true).faces.some(({ drum, a, b, c }) => !drum && [a, b, c].some(attached)));
    }
  }
});

test('a failed drive loses its exhaust and its luminous plating without darkening live ships', () => {
  const pose = (x: number, y: number, z: number): Point => [x, y, z];
  for (const index of factions.keys()) {
    const track = pen();
    const live = skyVessel(track.g, eye, 'capital', index, pose, 1, 0);
    assert.equal(live, capitalHull(index));
    assert.equal(track.lights.length, live.engines.length);
    assert.equal(track.trails.length, live.engines.length * 2);
    for (const [a, , tail, finish] of track.trails) {
      assert.ok(tail[0] < a[0]);
      assert.equal(Number(finish) >>> 24, FINISH.light);
    }
    const dead = pen();
    // The full fixed hull has to survive even a dive that starts beyond normal detail range.
    skyVessel(dead.g, { ...eye, y: 1500 }, 'capital', index, pose, 1, 0, false);
    assert.equal(dead.lights.length + dead.trails.length, 0);
    const bright = track.poses[0]![0],
      cold = dead.poses[0]![0];
    assert.notEqual(bright, cold);
    assert.equal(cold.vertices.length, bright.vertices.length);
    const plates = live.faces.filter((face) => !face.drum);
    const drive = plates.findIndex((face) => face.drive);
    assert.ok(drive >= 0);
    const start = 24 * drive + 3;
    assert.deepEqual(cold.vertices.slice(start, start + 3), new Float32Array(rgb('#101722')));
    assert.deepEqual(bright.vertices.slice(start, start + 3), new Float32Array(rgb(plates[drive]!.color)));
  }
});

test('the first plate of every capital hits the announced position on the server clock', () => {
  for (const [index, theirs] of factions.entries())
    for (const steady of [true, false]) {
      for (const elapsed of [-1 / 60, 0, 0.86]) {
        const state = {
          ours: factions[(index + 1) % 4],
          theirs,
          t: touchdown + elapsed,
          posts: [],
          won: null,
          theater: { phase: 1, event: 2, serial: index * 3 + 1, started: 0, x: 10, z: -30 },
        };
        const frame = pen();
        fleet(
          frame.g,
          state as unknown as Parameters<typeof fleet>[1],
          steady,
          () => true,
          () => 2,
        );
        let low = Infinity,
          high = -Infinity,
          gap = Infinity;
        for (const [{ vertices }, x, y, z, at] of [...frame.poses, ...frame.rings]) {
          for (let i = 0; i < vertices.length; i += 8) {
            const a = vertices[i]!,
              b = vertices[i + 1]!,
              c = vertices[i + 2]!;
            const h = at[1] + x[1] * a + y[1] * b + z[1] * c;
            low = Math.min(low, h);
            high = Math.max(high, h);
            if (Math.abs(h - 2) < 1e-5)
              gap = Math.min(
                gap,
                Math.hypot(at[0] + x[0] * a + y[0] * b + z[0] * c - 10, at[2] + x[2] * a + y[2] * b + z[2] * c + 30),
              );
          }
        }
        assert.ok(Number.isFinite(low));
        if (elapsed < 0) assert.ok(low > 2);
        else if (elapsed > 0) assert.ok(high < 2);
        else assert.ok(Math.abs(low - 2) < 1e-5 && gap < 1e-5);
      }
    }
});

test('a departing patrol never jumps back inside the horizon when its lane wraps', () => {
  const positions = (t: number) => {
    const frame = pen({ ...eye, y: 82 });
    horizon(frame.g, frame.g.cam, t, true, 1);
    return frame.poses.find((pose) => pose[4][1] === 397)![4];
  };
  const time = 1500 / 17;
  const before = positions(time - 0.05),
    after = positions(time + 0.05);
  assert.ok(Math.abs(after[0] - before[0] + 1.7) < 1e-6);
});

test('Saturnian drums keep the film cadence without changing the resident meshes', () => {
  for (const far of [true, false]) {
    const cam = { ...eye, y: far ? 1500 : 0 };
    const track = pen(cam);
    const pose = (x: number, y: number, z: number): Point => [x, y, z];
    const vessel = capitalHull(2, far);
    for (const clock of [0, 4.8, 19.2]) skyVessel(track.g, cam, 'capital', 2, pose, 1, clock);
    assert.equal(track.poses.length, 3);
    assert.equal(track.rings.length, 6);
    for (const [i, direction] of [-1, 1].entries()) {
      const [model, , initial] = track.rings[i]!;
      matches(model, vessel, direction);
      const [spinning, , rotated] = track.rings[i + 2]!;
      assert.equal(spinning, model);
      assert.ok(Math.abs(rotated[1]) < 1e-6);
      assert.equal(rotated[2], direction);
      assert.deepEqual(track.rings[i + 4]![2], initial);
    }
  }
});

test('reduced motion keeps the survey timetable with steady drums and exhaust', () => {
  const a = pen({ ...eye, y: 2300 });
  const b = pen({ ...eye, y: 2300 });
  ships(a.g, 0, true);
  ships(b.g, 1, true);
  assert.notDeepEqual(a.poses[2]![4], b.poses[2]![4]);
  for (const [i, part] of a.rings.entries()) {
    for (const j of [1, 2, 3] as const)
      for (const k of [0, 1, 2] as const) assert.ok(Math.abs(part[j][k] - b.rings[i]![j][k]) < 1e-6);
  }
  assert.deepEqual(
    a.lights.map((v) => v[5]),
    b.lights.map((v) => v[5]),
  );
});
