import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edges, REF_SCREEN, screenOf } from './screen.ts';

test('at 16∶9, at any size, the screen is the reference and nothing moves', () => {
  for (const [width, height, ratio] of [
    [1280, 720, 1],
    [1920, 1080, 1],
    [3840, 2160, 2],
  ] as const) {
    const screen = screenOf({ width, height, ratio });
    assert.deepEqual(screen, REF_SCREEN);
    assert.deepEqual(edges(screen), { l: 0, t: 0, r: 0, b: 0, x: 0, y: 0, w: 768, h: 432 });
  }
});

test('the whole 768×432 always fits: a wider screen moves the right edge out, a narrower one the bottom down', () => {
  const wide = screenOf({ width: 2560, height: 1080, ratio: 1 });
  assert.deepEqual([wide.width, wide.height], [1024, 432]);
  assert.deepEqual(edges(wide), { l: 0, t: 0, r: 256, b: 0, x: 128, y: 0, w: 1024, h: 432 });
  // A tablet on its side, 4∶3.
  const tablet = screenOf({ width: 2048, height: 1536, ratio: 2 });
  assert.deepEqual([tablet.width, tablet.height], [768, 576]);
  assert.deepEqual(edges(tablet), { l: 0, t: 0, r: 0, b: 144, x: 0, y: 72, w: 768, h: 576 });
});

test('the safe area, given in CSS pixels, keeps each edge clear of a notch and a home bar', () => {
  // A phone on its side, three device pixels to a CSS pixel: the notch on the left, as much kept clear on the right,
  // the home bar below.
  const side = screenOf({ width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] });
  assert.deepEqual(edges(side), { l: 52, t: 0, r: 115, b: -23, x: 84, y: 0, w: 935, h: 432 });
});

test("a screen far wider than any monitor stays within WebGPU's widest texture", () => {
  // Devtools docked large below a 1080p window.
  assert.deepEqual(
    [screenOf({ width: 1920, height: 100, ratio: 1 }).width, screenOf({ width: 3440, height: 180, ratio: 1 }).width],
    [8192, 8192],
  );
  // A 32∶9 monitor keeps its own shape.
  assert.equal(screenOf({ width: 5120, height: 1440, ratio: 1 }).width, 1536);
});

test('a canvas with no size yet, or taller than wide, is the reference', () => {
  assert.deepEqual(screenOf({ width: 0, height: 0, ratio: 2 }), REF_SCREEN);
  assert.deepEqual(screenOf({ width: 100, height: 50, ratio: 0 }), REF_SCREEN);
  assert.deepEqual(screenOf({ width: 1170, height: 2532, ratio: 3, safe: [47, 0, 34, 0] }), REF_SCREEN);
});
