import assert from 'node:assert/strict';
import { test } from 'node:test';
import { showEven, timesOver } from './evenPixels.ts';

test('a picture is drawn at the whole multiple of its size just above the size it is shown at, and once at least', () => {
  assert.equal(timesOver(272, 56), 5, '56 pixels shown 272 tall: five times over, brought down to 272');
  assert.equal(timesOver(224, 56), 4, 'a whole multiple is drawn as it is');
  assert.equal(timesOver(0, 64), 1, 'a hidden canvas');
});

test('the canvas is drawn again, its pixels repeated, each time it is shown at a new size, and let go once removed', () => {
  const drawn: number[][] = [];
  let report: (height: number) => void = () => undefined;
  const watched = new Set<unknown>();
  Object.assign(globalThis, {
    devicePixelRatio: 2,
    ResizeObserver: class {
      constructor(said: (entries: { target: unknown; contentRect: { height: number } }[]) => void) {
        report = (height) => said([...watched].map((target) => ({ target, contentRect: { height } })));
      }
      observe(target: unknown) {
        watched.add(target);
      }
      unobserve(target: unknown) {
        watched.delete(target);
      }
    },
  });
  const context = {
    imageSmoothingEnabled: true,
    drawImage: (_picture: unknown, ...placed: number[]) =>
      drawn.push([...placed, Number(context.imageSmoothingEnabled)]),
  };
  const canvas = {
    width: 0,
    height: 0,
    isConnected: true,
    getBoundingClientRect: () => ({ height: 0 }),
    getContext: () => context,
  } as unknown as HTMLCanvasElement;
  const picture: ImageBitmap = { width: 48, height: 64, close: () => undefined };
  showEven(canvas, picture);
  assert.deepEqual(drawn, [[0, 0, 48, 64, 0]], 'hidden: once over, without smoothing');
  report(100);
  assert.deepEqual([canvas.width, canvas.height], [48 * 4, 64 * 4], '200 device pixels tall: four times 64');
  assert.deepEqual(drawn.at(-1), [0, 0, 192, 256, 0]);
  // A released picture has no size left, and a menu that fades out still shows its canvas.
  Object.assign(picture, { width: 0, height: 0 });
  report(50);
  assert.deepEqual([drawn.length, canvas.width], [2, 192], 'a released picture is left as it was last drawn');
  showEven(canvas, { width: 48, height: 64, close: () => undefined });
  assert.equal(drawn.length, 3);
  (canvas as { isConnected: boolean }).isConnected = false;
  report(0);
  assert.equal(drawn.length, 3, 'a removed canvas is not drawn');
  assert.equal(watched.size, 0, 'and no longer watched');
});
