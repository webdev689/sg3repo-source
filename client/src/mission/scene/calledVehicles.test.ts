import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PIECE } from '../ordnance/clock.ts';
import type { Run } from '../run.ts';
import { drawCalled } from './calledVehicles.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';

let canvases = 0;
/** A canvas that counts itself. The Mastiff's texture is drawn on one, and each of its rigs is kept by it. */
class Canvas {
  readonly number = ++canvases;
  readonly getContext = () => ({
    createImageData: (wide: number, high: number) => ({ data: new Uint8ClampedArray(wide * high * 4) }),
    putImageData: () => {},
    fillRect: () => {},
  });
}
globalThis.OffscreenCanvas = Canvas as unknown as typeof OffscreenCanvas;

test('a mission with a Mastiff builds its texture and its two rigs a frame each, before one comes down', (t) => {
  const kept = t.mock.method(WeakMap.prototype, 'set');
  const rigs = () => kept.mock.calls.filter((call) => call.arguments[0] instanceof Canvas).length;
  let models = 0;
  /** Draws a frame `now` seconds in, and gives how many canvases and rigs have been made by its end. */
  const drawn = (now: number, slot: number, falls: unknown[] = []) => {
    const pen = { cam: { x: 0, y: 1.6, z: 0 }, model: () => models++ };
    const g = new Proxy(pen, { get: (own, name) => own[name as keyof typeof own] ?? (() => undefined) });
    const run = { t: now, p: { x: 0, z: 0 }, brought: [{ slot }], falls } as unknown as Run;
    setFrame({ run, prefs: {}, screen: REF_SCREEN, field: { height: () => 0 }, g } as unknown as Frame);
    drawCalled();
    return [canvases, rigs()];
  };
  for (const now of [0, 1, 2]) assert.deepEqual(drawn(now, PIECE.artillery), [0, 0]);
  assert.deepEqual(
    [3, 4, 5, 6].map((now) => drawn(now, PIECE.mastiff)),
    [
      [1, 0],
      [1, 1],
      [1, 2],
      [1, 2],
    ],
  );
  const fall = { frame: 'mastiff', arms: 'machine', x: 0, y: 0, z: -20, yaw: 0, at: 6 };
  for (const now of [7.45, 8.3]) {
    models = 0;
    assert.equal(drawn(now, PIECE.mastiff, [fall])[1], 2, 'nothing of it is left to build');
    assert.ok(models > 9, `${models} parts of it are drawn at ${now} s`);
  }
});
