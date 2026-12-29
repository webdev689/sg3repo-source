import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { drawOrdnanceEmblem } from '../../platform/ordnanceEmblems.ts';
import { boostTint } from '../../platform/ordnance.ts';
import { PIECE } from '../ordnance/clock.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

// Capture the link's actual sprite strokes, without a GPU or any of the gun sheets.
class Stamp {
  width: number;
  height: number;
  fillStyle = '';
  strokes: unknown[] = [];
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  readonly getContext = (kind: string) => {
    assert.equal(kind, '2d');
    return this;
  };
  translate() {}
  fillRect(x: number, y: number, w: number, h: number) {
    if (this.width === 128) this.strokes.push([this.fillStyle, x, y, w, h]);
  }
}
globalThis.OffscreenCanvas = Stamp as unknown as typeof OffscreenCanvas;
registerHooks({
  resolve: (name, context, next) =>
    name === './elsewhere.ts'
      ? { url: 'data:text/javascript,export const Arms={}', shortCircuit: true }
      : next(name, context),
});
const { drawLanded } = await import('./landed.ts');

test('a squadmate’s Boost pack builds from the station jets and only locks onto the wearer at pickup', () => {
  const frames: Stamp[] = [];
  const locks: number[] = [];
  const g = {
    tile() {},
    box() {},
    light() {},
    rod() {},
    sprite(stamp: Stamp) {
      frames.push(stamp);
    },
    glow(x: number) {
      if (x === run.p.x) locks.push(x);
    },
  };
  const drop = { slot: PIECE.boost, x: -4, z: -8, born: 2, near: true };
  const run = {
    step: 'operation',
    p: { x: 5, z: -8, yaw: 0 },
    t: 7,
    craters: [],
    landed: [drop],
    brought: [],
    squad: {},
  };
  const profile = { boostPack: false };
  setFrame({ run, g, profile, prefs: { steady: true }, screen: REF_SCREEN } as unknown as Frame);
  drawLanded();
  assert.equal(frames.length, 1);
  const expected = new Stamp(128, 56);
  drawOrdnanceEmblem(expected, 'boost', boostTint);
  assert.deepEqual(frames[0]!.strokes, expected.strokes);
  assert.deepEqual(locks, []);
  run.landed = [];
  profile.boostPack = true;
  run.t += 1;
  drawLanded();
  assert.equal(frames.length, 1);
  assert.deepEqual(locks, [run.p.x]);
  run.t += 1;
  drawLanded();
  assert.equal(locks.length, 1);
});
