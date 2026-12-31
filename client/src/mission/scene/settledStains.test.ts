import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import type { Picture, Point } from '../render/g.ts';
import type { Host, Mark, Particle, Run } from '../run.ts';
import { depthOf } from './fragments.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// The scene's art has no part in how the ground is stained.
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === './elsewhere.ts'
      ? {
          url: 'data:text/javascript,export const Arms={},Crew={},Hostiles={groundAt:()=>1},Keel={},Raum={},Wreck={}',
          shortCircuit: true,
        }
      : next(specifier, context),
});
globalThis.OffscreenCanvas = class {
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    [this.width, this.height] = [width, height];
  }
  readonly getContext = () => ({ drawImage() {}, fillRect() {} });
} as unknown as typeof OffscreenCanvas;
const { floorDamage } = await import('./effects.ts');
const { groundStamp } = await import('./groundStamp.ts');
const { fieldBlood, stagger } = await import('./spatter.ts');
const { stain, surfaceFor } = await import('./trauma.ts');

type Tile = [Picture, Point, Point, Point, Point, readonly number[]];
type Crater = Run['craters'][number];
const height = (x: number, z: number) => 0.7 * Math.sin(x * 0.31) * Math.cos(z * 0.23);
const field = { height, solids: [], stands: () => true, draw() {} };

// What the renderer keeps, as the renderer keeps it.
const kept = new Map<string, string>();
let tiles: Tile[] = [];
let drawn = new Map<string, string>();
const g = {
  cam: { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 },
  tile: (...tile: Tile) => tiles.push(tile),
  cache(key: string, draw: () => void, revision = '') {
    assert.ok(!drawn.has(key), `${key} is kept twice in one frame`);
    drawn.set(key, revision);
    if (kept.get(key) !== revision) draw();
    kept.set(key, revision);
  },
};
/** Draws a frame of `run`'s ground over `land`, and gives how many tiles were cut for it. */
function frame(run: Partial<Run>, bodies: Host[] = [], land: object | null = field) {
  tiles = [];
  drawn = new Map();
  const whole = { step: 'operation', host: [], fx: [], ramps: [], craters: [], marks: [], ...run };
  setFrame({ run: whole, field: land, prefs: {}, profile: {}, g, screen: REF_SCREEN } as unknown as Frame);
  floorDamage();
  fieldBlood();
  for (const body of bodies) stagger(body, 0, new OffscreenCanvas(8, 8));
  return tiles.length;
}
/** The sparks of a run whose ground has `sprays` old stains on it, the first at `x`. */
function stained(sprays: number, x = -12) {
  const fx: Particle[] = [];
  const at = { t: 1, p: { x: 0, z: 0, yaw: 0 }, host: [], frag: null, trace: null };
  stain([], fx, at as unknown as Parameters<typeof stain>[2], true);
  for (let i = 0; i < sprays; i++)
    surfaceFor(fx)!.spray.push({
      ...{
        x: x + 0.6 * (i % 40),
        z: -6 - (i % 7),
        born: 1,
        yaw: i,
        side: 1,
        height: 1.1,
        width: 0,
        lift: 0,
        tier: i % 4,
      },
    });
  return fx;
}
const scorches = Array.from({ length: 5 }, (_, i): Mark => ({
  x: 3 * i - 6,
  z: -8 - i,
  type: 'scorch',
  radius: 1.5,
  level: 0,
  seed: 7 * i,
  born: 1,
}));

test('stains that have settled are cut to the ground once, and again only where the ground or they change', () => {
  const run = { fx: stained(40), marks: scorches, t: 5 };
  assert.ok(frame(run) > 4000);
  assert.equal(frame({ ...run, t: 5.1 }), 0);
  assert.equal(drawn.size, 45);
  // The rules hand the marks and the craters over anew with each tick.
  assert.equal(frame({ ...run, t: 5.2, marks: structuredClone(scorches) }), 0);
  const pit = { x: 14, z: -11, radius: 0.4, depth: 0.3, lip: 0.1 };
  const cut = frame({ ...run, t: 5.3, craters: [pit] });
  assert.ok(cut > 0 && cut < 2000, 'only what the crater reaches');
  assert.equal(frame({ ...run, t: 5.4, craters: [{ ...pit }] }), 0);
  assert.equal(frame({ ...run, t: 5.5, craters: [{ ...pit, depth: 0.5 }] }), cut, 'dug deeper in its own place');
  assert.ok(frame({ ...run, t: 40, craters: [{ ...pit, depth: 0.5 }] }) > 3000, 'the blood has dried');
});

test('a stain still spreading is cut anew each frame, and one of the last run is never shown in the next', () => {
  const young = [{ ...scorches[0]!, born: 6 }];
  for (const t of [6.1, 6.2, 6.3]) assert.ok(frame({ marks: young, t }) > 0 && !drawn.size);
  frame({ fx: stained(1), t: 7 });
  const [before] = tiles;
  assert.equal(frame({ fx: stained(1, 4), t: 7 }) > 0, true);
  assert.notDeepEqual(tiles[0]![1], before![1]);
});

test('a dead creature’s pool is kept once it has stopped spreading', () => {
  const husk = { id: 4, kind: 'husk', x: 1, z: -5, hp: 0, status: 'death' } as unknown as Host;
  assert.ok(frame({ t: 9 }, [{ ...husk, age: 1.5 }]) > 0);
  frame({ t: 10 }, [{ ...husk, age: 3 }]);
  assert.deepEqual([frame({ t: 10.1 }, [{ ...husk, age: 3.1 }]), drawn.size], [0, 1]);
});

test('a dead creature lies in one pool, its own, whatever it fell on', () => {
  const at = { x: 1, z: -5 };
  const mark: Mark = { ...at, type: 'ichor', radius: 1, level: 0, seed: 3, born: 5 };
  const ramps = [{ x0: -9, x1: 9, z0: -14, z1: 14, y0: 1.15, y1: 1.15 }];
  const bridge = { ...field, height: (_x: number, _z: number, from = Infinity) => (from < 6 ? 0 : 6) };
  const slab = { ...at, y: 2.9, w: 8, h: 0.2, d: 8, yaw: 0, ceiling: true };
  const house = { ...field, height: () => 0, solids: [slab] };
  for (const [where, lift, land, more] of [
    ['a raised deck of the wreck', 1.15, null, { step: 'halls', ramps }],
    ['a mission’s ground', height(at.x, at.z), field, {}],
    ['the ground under a bridge', 0, bridge, {}],
    ['an upper floor', 3, house, { marks: [{ ...mark, level: 3 }] }],
  ] as const) {
    const run = { t: 9, marks: [mark], ...more } as Partial<Run>;
    const husk = { ...at, id: 4, kind: 'husk', hp: 0, lift } as Host;
    assert.ok(frame(run, [], land) > 0, `${where}: the body is gone`);
    assert.equal(frame({ ...run, t: 9.1, host: [husk] }, [], land) + drawn.size, 0, where);
  }
});

test('more stains in view than are kept take places of their own, and old ones give theirs up', () => {
  assert.ok(frame({ fx: stained(300), t: 11 }) > 0);
  assert.equal(drawn.size, 300);
  frame({ fx: stained(100), t: 12 });
  assert.ok([...drawn.keys()].every((key) => kept.has(key)));
  assert.equal(kept.size, 300);
});

test('a mark is cut anew on other ground, and ground that has been left is not kept for what lay on it', async () => {
  const marks = [scorches[0]!];
  const left = () => {
    const [one, other] = [{ ...field }, { ...field, height: (x: number, z: number) => 1 + height(z, x) }];
    for (const [i, land] of [one, other, one].entries()) assert.ok(frame({ marks, t: 12.5 + i / 10 }, [], land) > 0);
    return [new WeakRef(one), new WeakRef(other)];
  };
  const grounds = left();
  assert.equal(frame({ t: 12.8 }), 0);
  await setImmediate();
  setFlagsFromString('--expose-gc');
  (runInNewContext('gc') as () => void)();
  assert.deepEqual(
    grounds.map((ground) => ground.deref()),
    [undefined, undefined],
  );
});

/** How `groundStamp` lays its tiles, each worked out by itself over every crater. */
function apart(x: number, y: number, z: number, w: number, d: number, a: number, craters: Crater[]) {
  const parts = Math.min(18, Math.ceil(Math.max(w, d) * 3)),
    [c, s] = [Math.cos(a), Math.sin(a)];
  const corner = (u: number, v: number): Point => {
    const [dx, dz] = [w * (u - 0.5), d * (v - 0.5)];
    const [px, pz] = [x + dx * c - dz * s, z + dx * s + dz * c];
    return [px, y + (height(px, pz) - depthOf(craters, px, pz)), pz];
  };
  return Array.from({ length: parts * parts }, (_, i) => {
    const [l, t] = [(i % parts) / parts, Math.floor(i / parts) / parts];
    const [r, b] = [((i % parts) + 1) / parts, (Math.floor(i / parts) + 1) / parts];
    return [corner(l, t), corner(r, t), corner(r, b), corner(l, b), [l, t, r, b]];
  });
}

test('a mark follows every crater and furrow that reaches it', () => {
  const craters: Crater[] = [
    { x: 2, z: -6, radius: 1.5, depth: 0.5, lip: 0.2 },
    { x: 5.4, z: -9, radius: 1, depth: 0.3 },
    { x: -3, z: -14, tx: 1, tz: -8.6, radius: 0.8, depth: 0.3, lip: 0.12 },
    { x: 40, z: 40, radius: 4, depth: 1 },
  ];
  frame({ t: 13, craters });
  for (const [x, z, w, d, a] of [
    [2, -7, 5, 3, 0.7],
    [0, -9, 1, 1.7, 2],
    [4, -8, 9, 9, 4],
  ] as const) {
    tiles = [];
    groundStamp(new OffscreenCanvas(8, 8), x, 0.03, z, w, d, a, true);
    assert.deepEqual(
      tiles.map(([, ...rest]) => rest),
      apart(x, 0.03, z, w, d, a, craters),
    );
  }
});

test('a Shrike stain below a bridge follows the lower slope and crater after the body leaves', () => {
  const craters: Crater[] = [{ x: 0, z: -6, radius: 1, depth: 0.28 }];
  const ground = (x: number, z: number) => height(x, z) + 2;
  const bridge = { ...field, height: (x: number, z: number, below = Infinity) => (below >= 8 ? 8 : ground(x, z)) };
  const mark: Mark = { x: 0, z: -6, type: 'ichor', level: -6, radius: 0.66, seed: 0, born: 1 };
  assert.ok(frame({ t: 3, marks: [mark], craters }, [], bridge) > 1);
  for (const [, a, b, c, d] of tiles) {
    for (const [x, y, z] of [a, b, c, d]) {
      assert.ok(Math.abs(y - (ground(x, z) - depthOf(craters, x, z) + 0.023)) < 1e-6);
    }
  }
});
