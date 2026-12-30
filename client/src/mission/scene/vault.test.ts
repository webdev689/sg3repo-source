import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { Host } from '../run.ts';
import type { Model, Point } from '../render/g.ts';
import { beginFieldMotion, fieldMotion } from '../hudMotion.ts';
import { setFrame, type Frame } from './frame.ts';
import { edges, REF_SCREEN } from './screen.ts';

/** The blurs that were set, on the layer and on the canvases kept beside it. */
const blurs: unknown[] = [];
/** A canvas whose calls do nothing but keep what is set, and note each blur. */
const pen = (width: number, height: number) => {
  const pixels = () => ({ data: new Uint8ClampedArray(width * height * 4) });
  const set: Record<string | symbol, unknown> = {
    ...{ canvas: { width, height }, globalAlpha: 1, getImageData: pixels, createImageData: pixels },
    getTransform: () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }),
    measureText: () => ({ width: 40 }),
  };
  return new Proxy(set, {
    get: (_, name) => set[name] ?? (() => ({ addColorStop() {} })),
    set(_, name, value) {
      if (name === 'shadowBlur') blurs.push(value);
      set[name] = value;
      return true;
    },
  });
};
globalThis.OffscreenCanvas = class {
  readonly getContext: () => unknown;
  constructor(width: number, height: number) {
    const own = pen(width, height);
    this.getContext = () => own;
  }
} as unknown as typeof OffscreenCanvas;
// Give the rig one frame of sockets. It must submit the same model from the film to the fight.
const stubs: Record<string, string> = {
  '../hostiles/hostiles.ts': `export const articulatedFrame = (action,t) => ({
    action, frame: Math.round(t*20), time:t/4.05,
    sites:[[56/208,108/172,.079],[152/208,108/172,.079],[.5,62/172,.079]]
  })`,
  '../arms/sheets.ts': 'export const ARMORY={glyphs:{}},iconAtlas={}',
  './elsewhere.ts': 'export const Arms={},Hostiles={},Raum={},Keel={},Crew={},Wreck={}',
};
registerHooks({
  resolve: (specifier, context, next) =>
    stubs[specifier]
      ? { url: 'data:text/javascript,' + stubs[specifier], shortCircuit: true }
      : next(specifier, context),
});
const { Vault } = await import('./vault.ts');

const { drawGuardian } = await import('./guardian.ts');
const { guardianClock } = await import('./bulwark.ts');

const warden = () =>
  ({
    id: 1,
    kind: 'bulwark',
    x: 0,
    z: -70,
    hp: 120,
    full: 120,
    mask: 0,
    parts: [33, 33, 54],
    status: 'idle',
    t: 0,
    echo: [],
    volley: null,
    wounds: [],
    appearance: 1,
    bearing: 0.21,
    hurt: 0,
  }) as unknown as Host;

test('the Vault uses the same articulated guardian from awakening through both collapses', () => {
  const boss = warden();
  const models: Model[] = [];
  const meshes: Float32Array[] = [];
  const chips: Point[] = [];
  const prints: Point[] = [];
  const g = {
    cam: {},
    tile(_: unknown, a: Point, _b: Point, c: Point) {
      prints.push([(a[0] + c[0]) / 2, 0, (a[2] + c[2]) / 2]);
    },
    glow() {},
    light() {},
    box(x: number, y: number, z: number) {
      chips.push([x, y, z]);
    },
    rod() {},
    model(body: Model) {
      assert.ok(body.vertices.length > 24000 && body.vertices.every(Number.isFinite));
      models.push(body);
      meshes.push(body.vertices.slice());
    },
  };
  setFrame({
    run: { t: 2, host: [boss], ramps: [], craters: [] },
    g,
    prefs: { steady: false },
    profile: {},
    screen: REF_SCREEN,
  } as unknown as Frame);
  Vault.reveal(0, true);
  Vault.reveal(2.75, false);
  const palms = prints.slice(-2);
  assert.ok(chips.length > 0);
  for (const [x, , z] of chips)
    assert.ok(
      palms.some(([u, , v]) => Math.hypot(x - u, z - v) < 0.36),
      'debris missed the palm',
    );
  Vault.reveal(4.05, false);
  drawGuardian(boss, boss.bearing!, 'idle', 0);
  assert.ok(
    meshes[2]!.every((v, i) => v === meshes[3]![i]),
    'a pose jumped when control returned',
  );
  for (const firstBreak of [0, 1]) {
    const dead = { ...boss, hp: 0, mask: 3, age: 4.05, firstBreak };
    const [action, age] = guardianClock(dead, 6);
    assert.equal(action, firstBreak ? 'deathR' : 'death');
    drawGuardian(dead, dead.bearing!, action, age);
  }
  assert.equal(models.length, 6);
  assert.ok(models.slice(2).every((model) => model === models[1]));
  assert.ok(
    meshes[4]!.some((v, i) => v !== meshes[5]![i]),
    'the two collapse tracks were identical',
  );
});

test('the opening title, vulnerability, pod and health use the field faces without a blurred name layer', () => {
  const boss = warden();
  const run = {
    t: 65,
    step: 'boss',
    dead: false,
    age: 9,
    p: { x: 0, z: -60, yaw: 0 },
    host: [boss],
    brood: [{ born: 64, hatch: 66, hatched: null, cancelled: null }],
  };
  const frame = {
    run,
    ctx: pen(1536, 864),
    prefs: { steady: true },
    screen: REF_SCREEN,
  } as unknown as Frame;
  const labels = new Map<string, string>();
  frame.ctx.fillText = (label) => {
    labels.set(label, frame.ctx.font);
  };
  setFrame(frame);
  blurs.length = 0;
  Vault.intro(2);
  assert.match(labels.get('BULWARK')!, /Barlow/);
  assert.match(labels.get('LATTICE  /  VAULT WARDEN')!, /Space/);
  labels.clear();
  Vault.meter(boss);
  assert.match(labels.get('BULWARK')!, /Barlow/);
  assert.match(labels.get('SHOULDERS')!, /Space/);
  assert.match(labels.get('Break both shoulders')!, /Space/);
  assert.match(labels.get('SHOOT POD')!, /Space/);
  assert.match(labels.get('100%')!, /DM/);
  labels.clear();
  run.dead = true;
  Vault.meter(boss);
  assert.equal(labels.has('SHOOT POD'), false);
  run.dead = false;
  run.step = 'exit';
  run.age = 0.5;
  labels.clear();
  Vault.meter(Vault.falling()!, 1, run.age);
  assert.equal(labels.has('SHOOT POD'), false);
  run.age = 0.92;
  assert.equal(Vault.falling(), undefined);
  assert.deepEqual(blurs, []);
});

test('returning from the wrist gives an active dodge warning full contrast immediately', () => {
  const p = { x: 0, z: -60, yaw: 0, stam: 50 };
  const volley = { phase: 3, radius: 1, start: 64, finish: 65.25, tracks: [[p, p]] };
  const boss = {
    kind: 'bulwark',
    hp: 80,
    full: 120,
    mask: 0,
    parts: [40, 40, 40],
    wind: true,
    volley,
  } as unknown as Host;
  const frame = {
    run: { t: 65, step: 'boss', p, host: [boss], brood: [] },
    ctx: pen(1536, 864),
    prefs: { steady: false },
    screen: REF_SCREEN,
  } as unknown as Frame;
  const warnings: number[] = [];
  frame.ctx.fillText = (word) => {
    if (word === 'LOW WAVE') warnings.push(frame.ctx.globalAlpha);
  };
  setFrame(frame);
  beginFieldMotion(frame);
  Vault.fight(boss);
  fieldMotion.end();
  assert.deepEqual(warnings, [1]);
});

test('the Vault plates fit between the compass, controls and radio with asymmetric safe insets', () => {
  for (const screen of [
    REF_SCREEN,
    { width: 768, height: 576, safe: [9, 37, 14, 29] as const },
    { width: 935, height: 432, safe: [4, 22, 18, 54] as const },
  ]) {
    const edge = edges(screen);
    const p = { x: 0, z: -60, stam: 50 };
    const volley = { phase: 3, radius: 1, start: 64, finish: 65.25, tracks: [[p, p]] };
    const boss = { ...warden(), wind: true, volley } as unknown as Host;
    const frame = {
      run: {
        t: 65,
        step: 'boss',
        p,
        host: [boss, { hp: 1, broodId: 1 }],
        brood: [{ born: 64, hatch: 66, hatched: null, cancelled: null }],
      },
      ctx: pen(screen.width, screen.height),
      screen,
      prefs: { steady: true },
      touchMode: true,
    } as unknown as Frame;
    const { ctx } = frame;
    let origin = { x: 0, y: 0, scale: 1 };
    const stack: (typeof origin)[] = [];
    ctx.save = () => {
      stack.push({ ...origin });
    };
    ctx.restore = () => {
      origin = stack.pop()!;
    };
    ctx.translate = (x, y) => {
      origin.x += x * origin.scale;
      origin.y += y;
    };
    ctx.scale = (x) => {
      origin.scale *= x;
    };
    const labels = new Map<string, [number, number]>();
    ctx.fillText = (word, x, y) => {
      labels.set(word, [origin.x + origin.scale * x, origin.y + y]);
    };
    setFrame(frame);
    Vault.meter(boss);
    const [left, title] = labels.get('BULWARK')!,
      [right] = labels.get('100%')!;
    assert.ok(left > edge.l + 231 && right < edge.r + 514);
    assert.ok(title - 17 > edge.t + 32, 'title covered the compass');
    const [jump, line] = labels.get('JUMP')!;
    assert.ok(jump < right && line > title + 20 && line + 12 < edge.t + 119, 'warning covered the radio caption');
    const [side, pods] = labels.get('SHOOT POD')!,
      [, adds] = labels.get('SKITTERLING')!;
    assert.ok(side > right && pods > edge.t && adds + 7 < edge.t + 61, 'brood covered Pause');
  }
});
