import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { ART } from '../../platform/art.ts';
import { stances } from '../crew/figuresForTests.ts';
import { FlickerArt, type flickerFrame } from '../hostiles/flickerArt.ts';
import type { G, Point } from '../render/g.ts';
import type { Host } from '../run.ts';
import { drawFlicker } from './flicker.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { enemySize } from './shared.ts';

globalThis.OffscreenCanvas = class {
  readonly getContext = (kind: string) => {
    assert.equal(kind, '2d');
    const createImageData = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
    return { canvas: this, createImageData, fillRect() {}, putImageData() {} };
  };
} as unknown as typeof OffscreenCanvas;

type State = NonNullable<Host['flicker']>;
const floor = 2.42;
const unit = enemySize.husk / 96;
const glass: [number, number, number] = [7.05, 3.6818, 143];
const shot: State = {
  state: 'fire',
  tick: 5,
  locked: true,
  demo: true,
  backing: false,
  invulnerable: false,
  burst: false,
  yaw: -Math.PI / 2,
  ray: glass,
};
const raw = new OffscreenCanvas(160, 112);
const scarred = new OffscreenCanvas(160, 112);
const read: typeof flickerFrame = () => ({
  picture: raw,
  bore: [43, 51],
  head: [70, 31],
  hands: [
    [51, 46],
    [52, 53],
  ],
});

function scene() {
  const e = {
    id: 42,
    t: 2.3,
    age: 0,
    hurt: 0,
    hp: 144,
    kind: 'husk',
    x: 11,
    z: 143,
    lift: floor,
    flicker: { ...shot },
  } as Host;
  const quads: Parameters<G['quad']>[] = [];
  const lights: Parameters<G['light']>[] = [];
  const glows: Parameters<G['glow']>[] = [];
  const rods: Parameters<G['rod']>[] = [];
  const facets: Parameters<G['tri']>[] = [];
  const sprites: Parameters<G['sprite']>[] = [];
  const shadows: Parameters<G['tile']>[] = [];
  const casts: Parameters<G['cast']>[] = [];
  const unexpected = () => assert.fail('The Flicker should only submit world geometry');
  const g: G = {
    cam: { x: 8.6, y: 4.03, z: 149.3, yaw: 0, pitch: 0 },
    quad: (...args) => quads.push(args),
    light: (...args) => lights.push(args),
    glow: (...args) => glows.push(args),
    rod: (...args) => rods.push(args),
    tri: (...args) => facets.push(args),
    sprite: (...args) => sprites.push(args),
    tile: (...args) => shadows.push(args),
    dirty: () => {},
    cast: (...args) => casts.push(args),
    contact: unexpected,
    begin: unexpected,
    end: unexpected,
    model: unexpected,
    cache: unexpected,
    project: unexpected,
    box: unexpected,
  };
  const poses: [number, string, number, number][] = [];
  function draw(update: Partial<State> = {}, steady = false, source = read) {
    drawFlicker(
      g,
      { ...e, flicker: { ...shot, ...update } },
      steady,
      (_host, y, picture) => {
        assert.ok(picture);
        return { picture: scarred, x: e.x + 0.04, y, z: e.z };
      },
      (id, clip, u, dir, renderer) => {
        assert.equal(renderer, g);
        poses.push([id, clip, u, dir]);
        return source(id, clip, u, dir, renderer);
      },
    );
  }
  return { e, g, draw, poses, quads, lights, glows, rods, facets, sprites, shadows, casts };
}

function near(actual: Point, expected: Point) {
  assert.ok(
    actual.every((x, i) => Math.abs(x - expected[i]!) < 1e-8),
    actual.join(',') + ' != ' + expected.join(','),
  );
}
const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

test('waiting uphill never spends the crown turn that opens the demonstration', () => {
  const { draw, poses } = scene();
  draw({ state: 'listen', tick: 500, ready: 39 });
  draw({ state: 'listen', tick: 530, ready: 39 });
  draw({ state: 'listen', tick: 543, ready: 26 });
  assert.equal(poses[0]![1], 'idle');
  assert.notEqual(poses[0]![2], poses[1]![2]);
  assert.equal(poses[2]![1], 'listen');
  assert.ok(Math.abs(poses[2]![2] - 1 / 3) < 1e-8);
});

test('the idle and stride hold Husk-rate drawings across seeks without stretching the loops', () => {
  const { draw, poses } = scene();
  function phase(state: 'walk' | 'idle', tick: number, backing = false) {
    draw({ state, tick, backing }, true);
    return poses.pop()![2];
  }
  const idle = Array.from({ length: 108 }, (_, tick) => phase('idle', tick));
  const step = Array.from({ length: 36 }, (_, tick) => phase('walk', tick));
  assert.equal(new Set(idle).size, 16);
  assert.equal(new Set(step).size, 10);
  assert.equal(phase('idle', 108), 0);
  // Three 1.06 m strides at 1.8 m/s take exactly 106 ticks.
  for (let tick = 35; tick >= 0; tick--) {
    assert.equal(phase('walk', tick + 106 * 200), step[tick]);
    assert.equal(phase('walk', tick) + phase('walk', tick, true), step[tick] ? 1 : 0);
  }
  assert.equal(phase('idle', 6), 0);
  assert.equal(phase('walk', 3), 0);
});

test('short hit reactions hold the first, middle and final drawings without delaying the next pose', () => {
  for (const state of ['idle', 'walk', 'listen'] as const) {
    const { draw, poses, e } = scene();
    for (let tick = 0; tick < 10; tick++) {
      e.hurt = 0.16 - tick / 60;
      draw({ state, tick });
    }
    assert.ok(poses.every((p) => p[1] === 'hurt'));
    assert.deepEqual(
      poses.map((p) => p[2]),
      [0, 0, 0, 0, 0.5, 0.5, 0.5, 1, 1, 1],
    );
    e.hurt = 0;
    draw({ state, tick: 10 });
    assert.equal(poses.at(-1)![1], state);
  }
});

test('the gallery turn and recovery hold the last cel, while the seam pulse stays on the countdown', () => {
  const { draw, poses, sprites } = scene();
  for (let tick = 1; tick < 39; tick++) draw({ state: 'listen', tick: tick + 1109, ready: 39 - tick });
  assert.equal(new Set(poses.map((p) => p[2])).size, 13);
  assert.equal(poses.at(-1)![2], 1);
  assert.equal(poses[8]![2], poses[9]![2]);
  assert.notEqual(sprites[8]![9], sprites[9]![9]);
  poses.length = 0;
  for (let tick = 0; tick < 48; tick++) draw({ state: 'recover', tick });
  assert.equal(new Set(poses.map((p) => p[2])).size, 16);
  assert.equal(poses.at(-1)![2], 1);
});

test('it shows the side the eye sees, wherever in the view it is', () => {
  const { draw, g, e, poses } = scene();
  g.cam.yaw = 0.7;
  for (const { x, z, yaw, side, what } of stances(g.cam)) {
    Object.assign(e, { x, z });
    // Its own heading is told from the south.
    draw({ yaw: Math.PI - yaw });
    assert.equal(poses.pop()![3], side, what);
  }
});

test('the glass demonstration spans the wounded rig and the exact clipped endpoint, even across camera turns', () => {
  for (let turn = 0; turn < 8; turn++) {
    const { draw, g, poses, sprites, shadows, casts, quads, facets, lights } = scene();
    const yaw = (g.cam.yaw = (turn * Math.PI) / 4);
    g.cam.x = 11 - 6 * Math.sin(yaw);
    g.cam.z = 143 + 6 * Math.cos(yaw);
    draw();
    assert.deepEqual(poses, [[42, 'fire', 5 / 41, (turn + 6) % 8]]);
    assert.equal(sprites.length, 1);
    assert.deepEqual(sprites[0]!.slice(0, 7), [
      scarred,
      11.04,
      floor - 24 * unit,
      143,
      160 * unit,
      112 * unit,
      undefined,
    ]);
    assert.ok(sprites[0]![9]! > 0.45, 'the red seams transmit the firing pulse');
    // The light sees the clean body where the wounded one is drawn.
    assert.deepEqual(
      casts.map(([, ...at]) => at),
      sprites.map((row) => row.slice(1, 6)),
    );
    const patch = shadows[0]!;
    near(middle(patch[1], patch[3]), [11.04, floor + 0.018, 143]);
    const cores = quads.filter((q) => q[4] === '#fffbcf');
    assert.equal(cores.length, 1);
    const [a, b, c, d] = cores[0]!;
    const side = (43.5 - 80) * unit;
    near(middle(a, b), [11.04 + side * Math.cos(yaw), floor + (88 - 51.5) * unit, 143 + side * Math.sin(yaw)]);
    near(middle(c, d), glass);
    assert.ok(facets.length > 0 && lights.length > 0);
  }
});

test('separate wrist glows lead the tracking dashes, then lock closes the gaps and holds through hits', () => {
  const start = scene();
  start.draw({ state: 'charge', tick: 8, locked: false });
  assert.equal(start.glows.filter((a) => a[4] === '#ff482a').length, 2);
  assert.ok(!start.glows.some((a) => a[4] === '#ff3b19'));
  assert.ok(!start.quads.some((q) => q[4] === '#ff7f5f'));
  const tracking = scene();
  tracking.draw({ state: 'charge', tick: 51, locked: false });
  assert.ok(tracking.quads.some((q) => q[4] === '#ff7f5f'));
  assert.ok(!tracking.quads.some((q) => q[4] === '#ff7151'));
  for (const steady of [false, true]) {
    const locked = scene();
    locked.e.hurt = 0.14;
    locked.draw({ state: 'charge', tick: 52 }, steady);
    assert.equal(locked.poses[0]![1], 'charge');
    const solid = locked.quads.find((q) => q[4] === '#ff7151')!;
    near(middle(solid[2], solid[3]), glass);
    assert.ok(locked.quads.some((q) => q[4] === '#ffe6ae'));
    assert.ok(!locked.quads.some((q) => q[4] === '#fffbcf'));
    assert.equal(locked.lights.length, steady ? 0 : 1);
  }
});

test('live fire aligns with the simulated lane and leaves no impact in air, including in steady mode', () => {
  const at: [number, number, number] = [-6, floor + 0.93, 143];
  for (const steady of [true, false]) {
    const { draw, glows, lights, quads, facets } = scene();
    draw({ demo: false, ray: at }, steady);
    const [start, reach] = quads.filter((q) => q[4] === '#fffbcf');
    const junction = middle(start![2], start![3]);
    near(junction, [11 - 1.65, floor + 0.93, 143]);
    near(middle(reach![0], reach![1]), junction);
    near(middle(reach![2], reach![3]), at);
    assert.equal(facets.length, 0);
    assert.equal(lights.length, steady ? 0 : 1);
    if (!steady) {
      const [x, , z, , , , kind] = lights[0]!;
      assert.equal(kind, 'lattice');
      assert.ok(Math.hypot(x - 11, z - 143) < 1, 'a live beam ending in air lights its emitter alone');
    }
    assert.ok(!glows.some((p) => p[4] === '#ff4416'));
  }
  const clipped = scene();
  clipped.draw({ demo: false, ray: [9.72, floor + 0.93, 143] }, true);
  const cores = clipped.quads.filter((q) => q[4] === '#fffbcf');
  assert.equal(cores.length, 1);
  near(middle(cores[0]![2], cores[0]![3]), [9.72, floor + 0.93, 143]);
  const blocked = scene();
  blocked.draw({ demo: false, ray: [10.72, floor + 0.93, 143] });
  assert.ok(!blocked.quads.some((q) => q[4] === '#fffbcf'), 'no reverse span from a socket behind cover');
  assert.ok(blocked.glows.some((p) => p[4] === '#ff4416' && p[0] > 10.72));
});

test('a crater lowers the painted bore but leaves the locked lane and damage ray at room height', () => {
  const { draw, g, e, sprites, quads } = scene();
  const depth = 0.45;
  setFrame({
    g,
    field: { height: () => floor, solids: [] },
    run: { craters: [{ x: e.x, z: e.z, radius: 2, depth }] },
    screen: REF_SCREEN,
  } as unknown as Frame);
  try {
    for (const state of ['charge', 'fire'] as const) {
      quads.length = 0;
      draw({ state, tick: state === 'fire' ? 5 : 52, demo: false, ray: [-6, floor + 0.93, 143] });
      const spans = quads.filter((q) => q[4] === (state === 'fire' ? '#fffbcf' : '#ff7151'));
      near(middle(spans[0]![2], spans[0]![3]), [11 - 1.65, floor + 0.93, 143]);
      near(middle(spans[1]![0], spans[1]![1]), [11 - 1.65, floor + 0.93, 143]);
    }
    assert.equal(sprites[0]![2], floor - depth - 24 * unit);
  } finally {
    setFrame({ run: {}, screen: REF_SCREEN } as unknown as Frame);
  }
});

test('lowering the camera into the live lane never projects an oversized flash across the lens', () => {
  for (const state of ['charge', 'fire'] as const)
    for (const steady of [true, false]) {
      const { draw, g, quads } = scene();
      g.cam = { x: 11, y: floor + 0.95, z: 149, yaw: 0, pitch: 0 };
      draw({ demo: false, state, tick: state === 'fire' ? 12 : 56, yaw: 0, ray: [11, floor + 0.93, 160] }, steady);
      const line = quads.filter((q) => q[4] === (state === 'fire' ? '#fffbcf' : '#ff7151'));
      const last = line.at(-1)!;
      assert.ok(g.cam.z - middle(last[2], last[3])[2] >= 0.6);
      assert.ok(quads.every(([a, b, c, d]) => [a, b, c, d].every((p) => g.cam.z - p[2] > 0.54)));
    }
});

test('the landing ring precedes departure on the destination deck, while the body stays on the room path', () => {
  const shift: NonNullable<State['shift']> = { from: [11, floor, 143], to: [8.8, 1.2, 148] };
  for (const steady of [false, true]) {
    for (const tick of [0, 15, 28]) {
      const { draw, e, sprites, rods, quads, facets } = scene();
      e.x = tick === 0 ? 11 : 9.63;
      draw({ state: 'shift', tick, shift, invulnerable: tick === 15 }, steady);
      assert.equal(sprites[0]![1], e.x + 0.04);
      assert.equal(rods.length, 17);
      for (const [[x, y, z]] of rods) {
        assert.ok(Math.abs(y - (shift.to[1] + 0.033)) < 1e-8);
        assert.ok(Math.hypot(x - shift.to[0], z - shift.to[2]) < 0.56);
      }
      assert.ok(!quads.some((q) => q[4] === '#fffbcf'));
      if (tick === 15) assert.ok(facets.length > 0);
    }
  }
});

test('stun and either fall cut the beam, play their own poses and leave a grounded body', () => {
  const stun = scene();
  stun.draw({ state: 'stun', tick: 8 });
  assert.deepEqual(stun.poses[0]!.slice(1, 3), ['stun', 8 / 65]);
  assert.ok(!stun.quads.some((q) => q[4] === '#fffbcf'));
  for (const burst of [false, true]) {
    const { e, draw, sprites, shadows, quads, poses } = scene();
    e.hp = 0;
    e.age = burst ? 0.78 : 0.98;
    draw({ burst });
    e.age = 3;
    draw({ burst });
    assert.equal(poses[1]![1], burst ? 'burst' : 'death');
    assert.equal(poses[1]![2], 1);
    assert.ok(!quads.some((q) => q[4] === '#fffbcf'));
    assert.equal(sprites[0]![6], floor + 0.046);
    assert.equal(shadows.length, 2);
    const width = ([, a, b]: Parameters<G['tile']>) => Math.abs(a[0] - b[0]);
    assert.ok(width(shadows[1]!) > 2 * width(shadows[0]!));
  }
});

test('retreat reverses the stride without reversing the host’s gaze, and unsummoned hosts stay hidden', () => {
  const { e, draw, poses } = scene();
  e.t = -1;
  draw();
  assert.equal(poses.length, 0);
  e.t = 1;
  draw({ state: 'walk', tick: 11, backing: false });
  draw({ state: 'walk', tick: 11, backing: true });
  assert.equal(poses[0]![3], poses[1]![3]);
  assert.equal(poses[0]![2] + poses[1]![2], 1);
});

const stage = process.env.STARGRIM_REFERENCE;
if (stage) {
  test('the staged bank repaints once per exposure, including the native charge and recoil', () => {
    const bytes = inflateSync(readFileSync(join(stage, ART['mission/hostiles/flicker'][0])));
    const art = new FlickerArt(new Uint8Array(bytes).buffer);
    art.beginRun(179);
    const { draw, g } = scene();
    const frame = art.frame.bind(art);
    for (const [state, ticks, expected] of [
      ['idle', 108, 16],
      ['walk', 36, 10],
      ['listen', 39, 13],
      ['recover', 48, 16],
      ['charge', 69, 23],
      ['fire', 41, 14],
    ] as const) {
      let uploads = 0;
      g.dirty = () => uploads++;
      for (let tick = 0; tick < ticks; tick++) draw({ state, tick }, true, frame);
      assert.equal(uploads, expected, state);
    }
  });

  test('the staged pose bank keeps the painted bore attached through recoil and mirroring', () => {
    const bytes = inflateSync(readFileSync(join(stage, ART['mission/hostiles/flicker'][0])));
    const art = new FlickerArt(new Uint8Array(bytes).buffer);
    for (const seed of [9, 179, 1847]) {
      art.beginRun(seed);
      const positions = new Set<number>();
      for (let tick = 0; tick < 41; tick++) {
        const { draw, quads } = scene();
        draw({ tick }, true, art.frame.bind(art));
        const {
          bore: [x, y],
        } = art.frame(42, 'fire', tick / 41, 6);
        assert.ok(x < 80);
        positions.add(x);
        const [a, b, c, d] = quads.find((q) => q[4] === '#fffbcf')!;
        near(middle(a, b), [11.04 + (x + 0.5 - 80) * unit, floor + (88 - y - 0.5) * unit, 143]);
        near(middle(c, d), glass);
      }
      assert.ok(positions.size > 2);
    }
  });
} else test('the tests of the staged art', { skip: 'needs STARGRIM_REFERENCE' });

test('the seams on the real Flicker cel warm as the wrists converge and stay quiet in steady mode', () => {
  const radiance = (tick: number, steady: boolean) => {
    const s = scene();
    s.draw({ state: 'charge', tick, locked: true }, steady);
    return s.sprites[0]![9]!;
  };
  assert.ok(radiance(59, false) > radiance(8, false));
  assert.equal(radiance(59, true), 0);
});

test('a Flicker in a field raid rises from below the surface with the other Husks', () => {
  const { draw, e, sprites, casts } = scene();
  Object.assign(e, { t: -0.2, appearance: 0 });
  draw({ state: 'idle' });
  assert.equal(sprites.length, 0);
  for (const appearance of [0, 0.5, 1]) {
    Object.assign(e, { t: appearance / 3.6, appearance });
    draw({ state: 'idle' });
    const expected = floor - (1 - appearance) * 0.85 * enemySize.husk - 24 * unit;
    assert.ok(Math.abs(sprites.at(-1)![2] - expected) < 1e-8);
    assert.equal(casts.at(-1)![2], sprites.at(-1)![2]);
  }
});
