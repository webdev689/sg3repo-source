import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { G, Picture } from '../render/g.ts';
import { bulkheads } from './bulkhead.ts';
import { seed, tint } from './kit.ts';
import { drawGate } from './rackGate.ts';
import { skin } from './skins.ts';
import { stamp } from './stamps.ts';
import { DeepReach, Wreck } from './wreck.ts';

// Node has no 2D canvas: this one keeps its fills, and `opaque` reads the pixels whose last fill was opaque, whose
// colour the fills alone settle. Every expected value below was read from ChatGPT's own wreck.js.
class Canvas {
  readonly words: string[] = [];
  readonly fills: [string, number, number, number, number][] = [];
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  readonly getContext = () => {
    const fills = this.fills;
    let style = '';
    return {
      fillText: (word: string) => this.words.push(word),
      set fillStyle(to: string) {
        style = to;
      },
      fillRect(x: number, y: number, w: number, h: number) {
        fills.push([style, x, y, w, h]);
      },
    };
  };
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;

test('the cracked hatch, grenade case, west seal and supply line carry no instructions', () => {
  const words: string[] = [];
  let surfaces = 0;
  const g = {
    cam: { z: 305 },
    cache(_key: string, draw: () => void) {
      draw();
    },
    tile(image: Picture) {
      surfaces++;
      assert.ok(image instanceof Canvas);
      words.push(...image.words);
    },
    quad() {},
    tri() {},
    box() {},
    rod() {},
    glow() {},
    light() {},
  } as unknown as G;
  drawGate(g, () => {}, { x: -1.65, z: 304 }, true, -1, 0, false);
  assert.ok(surfaces > 0);
  assert.equal(words.length, 0, words.join(', '));
  const gateSurfaces = surfaces;
  const wall = { x: -21, z: -24, w: 1.45, d: 5.2, high: 4.83, broken: -1 };
  const bay = { ...g, cam: { ...g.cam, z: wall.z } };
  bulkheads(bay, 0, [{ ...wall, kind: 'frag' }], false, [], 'flat');
  assert.ok(surfaces > gateSurfaces);
  assert.equal(words.length, 0, words.join(', '));
  bulkheads(bay, 0, [{ ...wall, kind: 'hull' }], false, [], 'flat');
  assert.ok(words.includes('SWITCHGEAR'));
});

function opaque(picture: OffscreenCanvas, x: number, y: number): string | undefined {
  let last: string | undefined;
  for (const [style, left, top, w, h] of (picture as unknown as Canvas).fills)
    if (x >= left && x < left + w && y >= top && y < top + h) last = style.length === 7 ? style : undefined;
  return last;
}

test("the seeded generator and the tint give the reference's numbers", () => {
  const run = (n: number) => {
    const next = seed(n);
    return [next(), next(), next(), next()];
  };
  assert.deepEqual(run(14075), [0.6908683846704662, 0.9340615805704147, 0.08846694231033325, 0.6732170803006738]);
  assert.deepEqual(run(-7), [0.23335510585457087, 0.6436405524145812, 0.02657585358247161, 0.4087523363996297]);
  assert.deepEqual(run(0), [0.23606797284446657, 0.278566908556968, 0.8195337599609047, 0.6678668977692723]);
  assert.equal(tint('#ad8556', 0.84), '#917048');
  assert.equal(tint('#619e9e', 0.71), '#457070');
  assert.equal(tint('#36495a', 1.25), '#445b71');
  assert.equal(tint('#ffffff', 2), '#ffffff');
});

test('camera depth selects the static bays and culls live fittings outside their real positions', () => {
  const seen = (z: number) => {
    const keys: string[] = [];
    let calls = 0;
    const count = () => {
      calls++;
    };
    const g = {
      cam: { x: 0, y: 1.6, z, yaw: 0, pitch: 0 },
      tri: count,
      quad: count,
      box: count,
      rod: count,
      glow: count,
    };
    Wreck.draw({ ...g, cache: (key: string) => keys.push(key) } as unknown as G, 1.5);
    return [keys.join(' '), calls];
  };
  assert.deepEqual(seen(20), ['dr-rear dr-a dr-b', 3]);
  assert.deepEqual(seen(-1), ['dr-rear dr-a dr-b', 154]);
  assert.deepEqual(seen(-1.5), ['dr-rear dr-a dr-b dr-c', 157]);
  assert.deepEqual(seen(-16), ['dr-rear dr-a dr-b dr-c dr-nave', 180]);
  assert.deepEqual(seen(-26), ['dr-a dr-b dr-c dr-nave', 178]);
  assert.deepEqual(seen(-45), ['dr-a dr-b dr-c dr-nave dr-airlock', 237]);
  assert.deepEqual(seen(-52), ['dr-b dr-c dr-nave dr-airlock', 255]);
  assert.deepEqual(seen(-72), ['dr-c dr-nave dr-airlock', 171]);
  assert.deepEqual(seen(-90), ['dr-nave dr-airlock', 55]);
});

test("a skin's and a stamp's pixels are the reference's, and each is painted once", () => {
  const wall = skin('wall', 2);
  assert.equal(skin('wall', 2), wall);
  assert.equal((wall as unknown as Canvas).fills.length, 903);
  assert.equal(opaque(wall, 1, 1), '#384653');
  assert.equal(opaque(wall, 22, 36), '#39515f');
  assert.equal(opaque(wall, 7, 84), '#457070');
  assert.equal(opaque(wall, 115, 119), '#354b58');
  const screen = skin('screen', 1);
  assert.deepEqual([screen.width, screen.height, (screen as unknown as Canvas).fills.length], [96, 56, 708]);
  assert.equal(opaque(screen, 37, 0), '#619e9e');
  assert.equal(opaque(screen, 27, 32), '#1a3343');
  const box = stamp(4);
  assert.equal((box as unknown as Canvas).fills.length, 266);
  assert.equal(opaque(box, 37, 0), '#141a23');
  assert.equal(opaque(box, 27, 24), '#414c50');
  assert.equal(opaque(box, 12, 60), '#384653');
  const dial = stamp(10);
  assert.equal((dial as unknown as Canvas).fills.length, 13408);
  assert.equal(opaque(dial, 64, 1), '#6b8488');
  assert.equal(opaque(dial, 27, 24), '#223845');
  assert.equal(opaque(dial, 19, 108), '#4c5e61');
});

test('the insignia is ten strokes in its five finishes', () => {
  const strokes: string[] = [];
  DeepReach.mark((x, y, X, Y, w, col) => strokes.push([x, y, X, Y, w, col].join(' ')));
  assert.equal(strokes.length, 10);
  assert.equal(strokes[0], '-0.21 0.72 -0.73 0.43 0.14 #d9ceb0');
  assert.equal(strokes[9], '0 -0.12 0 -0.84 0.14 #ad8556');
  assert.ok(Object.isFrozen(DeepReach.colors));
});

test('the foot lights stain only their working brass brackets and stay registered to the same deck panels', async () => {
  const { shell } = await import('./hull.ts');
  const { brass } = await import('./insignia.ts');
  const { warm, reflected } = await import('./kit.ts');
  const boxes: Parameters<G['box']>[] = [];
  const g: Pick<G, 'tile' | 'quad' | 'box' | 'rod'> = {
    tile() {},
    quad() {},
    rod() {},
    box(...args) {
      boxes.push(args);
    },
  };
  shell(g as G, 4, 4.83, 0, 60);
  const brackets = boxes.filter(([, y]) => y === 0.017);
  assert.equal(brackets.length, 30);
  const metal = new Set();
  for (const [x, , z, , , , col] of brackets) {
    const lens = boxes.find(([u, y, v]) => u === x && v === z && y === 0.032);
    assert.ok(lens);
    assert.equal(col, lens[6] === warm ? reflected(brass, warm, 0.26) : brass);
    metal.add(col);
  }
  assert.equal(metal.size, 2);
  assert.equal(skin('deck', 0), skin('deck', 0));
});
