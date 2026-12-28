import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import type { Host } from '../run.ts';
import { beginFieldMotion, fieldMotion } from '../hudMotion.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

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
// The arms and the hostiles are art the meter has no part in.
const stubs: Record<string, string> = {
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

test('the shadow of the name over the boss’s meter is blurred once for the fight, and live only as the meter fades', () => {
  const boss = {
    ...{ id: 1, kind: 'bulwark', x: 0, z: -70, hp: 80, full: 120, mask: 0, parts: [40, 40, 40], status: 'idle', t: 30 },
    ...{ echo: [], shattered: 0, volley: null, wounds: [] },
  } as unknown as Host;
  const run = { t: 65, step: 'boss', age: 9, p: { x: 0, z: -60, yaw: 0 }, host: [boss], brood: [] };
  setFrame({
    ...{ run, ctx: pen(1536, 864), prefs: { steady: true }, profile: { look: {} }, screen: REF_SCREEN },
    g: { cam: { x: 0, y: 1, z: -60 }, project: () => ({ x: 384, y: 200, depth: 5, k: 8 }) },
  } as unknown as Frame);
  const frame = (death?: number) => {
    blurs.length = 0;
    Vault.meter(boss, 1, death);
    return [...blurs];
  };
  assert.deepEqual(frame(), [6]);
  assert.deepEqual(frame(), []);
  assert.deepEqual(frame(0.5), [6]);
  assert.deepEqual(frame(0.5), [6]);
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
