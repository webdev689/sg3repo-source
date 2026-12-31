import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginShrike, shrikeFrame, shrikeLock } from '../hostiles/shrikeArt.ts';
import type { G } from '../render/g.ts';
import type { Host, Particle, Player } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { shrikeBody } from './shared.ts';
import { drawShrike } from './shrike.ts';
import { swipes } from './signals.ts';
import { trackLattice, latticeMotion } from './latticeMotion.ts';

globalThis.OffscreenCanvas = class {
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  readonly getContext = () => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  });
} as unknown as typeof OffscreenCanvas;

type Flight = NonNullable<Host['shrike']>;
const wing: Flight = { morph: 1, phase: 'charge', yaw: 0, progress: 0.76, aim: [2, 1.2, -3] };
const enemy = {
  id: 23,
  x: 0,
  z: -13,
  t: 3,
  age: 2,
  lift: 6,
  hp: 3,
  full: 4,
  hurt: 0,
  kind: 'skitter',
  appearance: 1,
  status: 'attack',
  shrike: wing,
} as Host;

test('flight and charge never drive a ground stride or bite warning, even at point blank range', () => {
  const fx: Particle[] = [];
  const close = { ...enemy, age: 0.14, z: -1, lift: 0 };
  const p = { x: 0, y: 1.6, z: 0, yaw: 0 } as Player;
  const ground = { ...close };
  delete ground.shrike;
  assert.equal(swipes(p, [ground], () => false).length, 1);
  assert.equal(swipes(p, [close], () => false).length, 0);
  trackLattice([], fx, { t: 1, host: [close] }, true);
  assert.equal(latticeMotion(fx, close.id), undefined);
});

function scene(step: Partial<Flight>, changes: Partial<Host> = {}, visible = true, steady = false, wreck = false) {
  const sprites: Parameters<G['sprite']>[] = [],
    shadows: Parameters<G['contact']>[] = [];
  const glows: Parameters<G['glow']>[] = [],
    lights: Parameters<G['light']>[] = [];
  const lines: Parameters<G['quad']>[] = [],
    casts: Parameters<G['cast']>[] = [];
  const g: G = {
    cam: { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 },
    quad: (...q) => lines.push(q),
    glow: (...q) => glows.push(q),
    light: (...q) => lights.push(q),
    cast: (...q) => casts.push(q),
    sprite: (...q) => sprites.push(q),
    contact: (...q) => shadows.push(q),
    dirty() {},
    tile() {},
    end() {},
    box() {},
    rod() {},
    tri() {},
    cache() {},
    begin() {},
    model() {},
    project: () => assert.fail('world effects only'),
  };
  const host = { ...enemy, shrike: { ...wing, ...step }, ...changes };
  setFrame({
    g,
    prefs: { blood: true },
    field: wreck ? undefined : { height: () => 2, solids: [] },
    run: {
      ramps: wreck ? [{ x0: 0, x1: 1, z0: 1, z1: 2, y0: 0, y1: 0 }] : [],
      host: [host],
      craters: [],
      fx: [],
      t: 3,
    },
    screen: REF_SCREEN,
  } as unknown as Frame);
  drawShrike(g, host, steady, visible);
  setFrame({ run: {}, screen: REF_SCREEN } as unknown as Frame);
  return { sprites, shadows, glows, lines, casts, lights };
}

test('the painted eye and live cell follow the spawn, variant and eight room facings, independent of the floor', () => {
  beginShrike(77);
  for (const morph of [0, 1, 2] as const) {
    for (let dir = 0; dir < 8; dir++) {
      const { sprites, shadows, casts, glows } = scene({ morph, yaw: (dir * Math.PI) / 4 });
      const cel = shrikeFrame(enemy.id, morph, 'charge', wing.progress, dir);
      assert.equal(sprites.length, 1);
      const [picture, x, y, z, w, h, deck] = sprites[0]!;
      assert.equal(picture, cel.picture);
      assert.equal(casts[0]![0], picture);
      assert.equal(w / h, 160 / 112);
      assert.equal(deck, undefined);
      assert.ok(Math.abs(y + h / 2 - 6 - shrikeBody.core) < 1e-9);
      assert.equal(shadows[0]![1], 2.019);
      if (dir < 3 || dir > 5) {
        assert.ok(Math.abs(glows[0]![0] - x - ((cel.core[0] + 0.5 - 80) * w) / 160) < 1e-9);
        assert.ok(Math.abs(glows[0]![1] - y - ((112 - cel.core[1] - 0.5) * h) / 112) < 1e-9);
        assert.equal(glows[0]![2], z);
      } else assert.equal(glows.length, 0);
    }
  }
});

test('tracking leaves gaps until commitment and an offscreen shooter cannot hide an incoming bolt', () => {
  const tracking = scene({ progress: 0.5 });
  const locked = scene({ progress: shrikeLock });
  assert.ok(tracking.lines.length > 0);
  assert.notEqual(tracking.lines[0]![4], locked.lines[0]![4]);
  const shot = scene({ phase: 'fire', progress: 0.5 }, {}, false);
  assert.equal(shot.sprites.length, 0);
  assert.equal(shot.shadows.length, 0);
  assert.equal(shot.lines.length, 3);
  const [x, y, z] = shot.lights[0]!;
  assert.equal(x, 1);
  assert.ok(Math.abs(y - (6 + shrikeBody.core + 1.2) / 2) < 1e-9);
  assert.equal(z, -8);
  const steady = scene({ phase: 'fire', progress: 0.5 }, {}, false, true);
  assert.deepEqual(steady.lines, shot.lines);
  assert.deepEqual(steady.glows[0]!.slice(0, 3), [x, y, z]);
  assert.equal(steady.glows.length, 1);
  assert.equal(steady.lights.length, 0);
  assert.equal(scene({ phase: 'fire', progress: 1, aim: [0, 1.6, 0] }, {}, false).glows.length, 0);
});

test('steady mode keeps the locked eye and sightline without bright pulses on the eye or shell', () => {
  const normal = scene({ progress: shrikeLock }, { hurt: 0.16 });
  const steady = scene({ progress: shrikeLock }, { hurt: 0.16 }, true, true);
  assert.equal(steady.sprites[0]![0], normal.sprites[0]![0]);
  assert.ok(normal.sprites[0]![9]! > 0);
  assert.equal(steady.sprites[0]![9], 0);
  assert.deepEqual(steady.lines[0], normal.lines[0]);
  assert.equal(steady.glows.length, 1);
  assert.equal(steady.glows[0]![4], '#ff9f37');
  assert.ok(steady.glows[0]![5]! < normal.glows[0]![5]!);
});

test('a stunned or dead Shrike cannot emit its old shot and contact only starts on landing', () => {
  const stun = scene({ phase: 'stun' });
  assert.equal(stun.lines.length, 0);
  assert.equal(stun.sprites[0]![0], shrikeFrame(enemy.id, 1, 'hurt', wing.progress, 0).picture);
  const fall = scene({ phase: 'death', progress: 0.67 }, { hp: 0, lift: 3.9 });
  assert.equal(fall.lines.length, 0);
  assert.equal(fall.glows.length, 0);
  assert.equal(fall.sprites[0]![6], undefined);
  const airborne = scene({ phase: 'death', progress: 0.98 }, { hp: 0, lift: 2.1 });
  const grounded = scene({ phase: 'death', progress: 1 }, { hp: 0, lift: 2 });
  assert.equal(airborne.sprites[0]![6], undefined);
  assert.notEqual(airborne.sprites[0]![0], grounded.sprites[0]![0]);
  assert.ok(grounded.sprites[0]![6]);
  assert.ok(grounded.shadows[0]![5]! > fall.shadows[0]![5]!);
  const hidden = scene({}, { t: -0.12 });
  assert.equal(hidden.sprites.length + hidden.lines.length + hidden.glows.length, 0);
});

test('the roof encounter casts its shadow and lands on the elevated deck', () => {
  const position = { x: -18, z: 7, lift: 6.25 };
  const overhead = scene({ phase: 'cruise' }, position, true, false, true);
  assert.ok(Math.abs(overhead.shadows[0]![1] - 3.169) < 1e-6);
  const down = scene({ phase: 'death', progress: 1 }, { ...position, hp: 0, lift: 3.15 }, true, false, true);
  const floor = down.sprites[0]![6];
  assert.ok(floor && typeof floor !== 'number' && Math.abs(floor.y - 3.19) < 1e-6);
});
