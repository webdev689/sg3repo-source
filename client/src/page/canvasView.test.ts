import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { View } from '../platform/messages.ts';
import { type Observed, viewOf, watchCanvas } from './canvasView.ts';

const box = (inlineSize: number, blockSize: number) => [{ inlineSize, blockSize }];

test("where the browser gives the device's own pixels, they are the size, and the ratio is theirs to the CSS size", () => {
  const view = viewOf({ contentBoxSize: box(333.5, 200), devicePixelContentBoxSize: box(667, 400) }, 2);
  assert.deepEqual(view, { width: 667, height: 400, ratio: 667 / 333.5 });
});

test('elsewhere the size is the CSS size times the ratio, rounded to whole pixels', () => {
  assert.deepEqual(viewOf({ contentBoxSize: box(333, 101) }, 1.5), { width: 500, height: 152, ratio: 1.5 });
});

test('a broken ratio counts as one, and a hidden canvas is sized nothing, at the screen ratio', () => {
  assert.deepEqual(viewOf({ contentBoxSize: box(10, 20) }, Number.NaN), { width: 10, height: 20, ratio: 1 });
  assert.deepEqual(viewOf({ contentBoxSize: box(10, 20) }, 0), { width: 10, height: 20, ratio: 1 });
  const hidden = { contentBoxSize: box(0, 0), devicePixelContentBoxSize: box(0, 0) };
  assert.deepEqual(viewOf(hidden, 2), { width: 0, height: 0, ratio: 2 });
});

/** The page's globals the canvas is watched by, made up: a ResizeObserver that refuses the device-pixel box where
 *  `refuses`, reporting what the test says, media queries whose changes the test fires, and a screen it turns. */
function watchedPage(refuses: boolean, margins: Record<string, string> = {}) {
  const boxes: (string | undefined)[] = [];
  let report: (entries: Observed[]) => void = () => undefined;
  const queries: { query: string; once: boolean; change: () => void; signal?: AbortSignal }[] = [];
  let disconnected = false;
  const orientation = new EventTarget();
  Object.assign(globalThis, {
    devicePixelRatio: 1,
    screen: { orientation },
    getComputedStyle: () => margins,
    ResizeObserver: class {
      constructor(reported: (entries: Observed[]) => void) {
        report = reported;
      }
      observe(_canvas: unknown, options?: ResizeObserverOptions) {
        if (options && refuses) throw new RangeError('no such box');
        boxes.push(options?.box);
      }
      disconnect() {
        disconnected = true;
      }
    },
    matchMedia: (query: string) => ({
      addEventListener: (_type: string, change: () => void, options: AddEventListenerOptions) =>
        queries.push({ query, once: options.once === true, change, ...(options.signal && { signal: options.signal }) }),
    }),
  });
  const views: View[] = [];
  const stop = watchCanvas({} as HTMLCanvasElement, (view) => views.push(view));
  return {
    boxes,
    queries,
    views,
    observed: (observed: Observed) => report([observed]),
    turned: () => orientation.dispatchEvent(new Event('change')),
    stop,
    disconnected: () => disconnected,
  };
}

test("a browser that refuses the device's own pixels is watched by the CSS box, times the ratio", () => {
  const { boxes, views, observed } = watchedPage(true);
  assert.deepEqual(boxes, [undefined]);
  observed({ contentBoxSize: box(100, 50) });
  assert.deepEqual(views, [{ width: 100, height: 50, ratio: 1, safe: [0, 0, 0, 0] }]);
});

test("the safe area is the canvas's scroll margins, as the page sets them; a margin that is no length is none", () => {
  const margins = {
    scrollMarginTop: '47px',
    scrollMarginRight: '0px',
    scrollMarginBottom: '34.5px',
    scrollMarginLeft: '',
  };
  const { views, observed } = watchedPage(false, margins);
  observed({ contentBoxSize: box(390, 844) });
  assert.deepEqual(views, [{ width: 390, height: 844, ratio: 1, safe: [47, 0, 34.5, 0] }]);
});

test('a change of the ratio alone is told, and heard again at the new ratio', () => {
  const { boxes, queries, views, observed } = watchedPage(false);
  assert.deepEqual(boxes, ['device-pixel-content-box']);
  observed({ contentBoxSize: box(100, 50) });
  Object.assign(globalThis, { devicePixelRatio: 2 });
  queries[0]?.change();
  assert.deepEqual(views.at(-1), { width: 200, height: 100, ratio: 2, safe: [0, 0, 0, 0] });
  assert.deepEqual(
    queries.map(({ query, once }) => [query, once]),
    [
      ['(resolution: 1dppx)', true],
      ['(resolution: 2dppx)', true],
    ],
  );
});

test('a phone turned end for end keeps its size and moves its notch, which is told, even a moment late', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const margins = { scrollMarginLeft: '47px', scrollMarginRight: '0px' };
  const { views, observed, turned, stop } = watchedPage(false, margins);
  observed({ contentBoxSize: box(844, 390) });
  Object.assign(margins, { scrollMarginLeft: '0px', scrollMarginRight: '47px' });
  turned();
  assert.deepEqual(views.at(-1), { width: 844, height: 390, ratio: 1, safe: [0, 47, 0, 0] });
  turned();
  Object.assign(margins, { scrollMarginLeft: '47px', scrollMarginRight: '0px' });
  context.mock.timers.tick(1000);
  assert.deepEqual(views.at(-1)?.safe, [0, 0, 0, 47], 'the insets came after the turn');
  turned();
  stop();
  const told = views.length;
  context.mock.timers.tick(1000);
  assert.equal(views.length, told, 'a stopped watch tells no more');
});

test('a stopped watch lets go of the canvas, of the ratio and of the turns', () => {
  const { queries, stop, disconnected, observed, turned, views } = watchedPage(false);
  observed({ contentBoxSize: box(100, 50) });
  stop();
  turned();
  assert.equal(views.length, 1);
  assert.equal(disconnected(), true);
  assert.equal(queries.at(-1)?.signal?.aborted, true);
});
