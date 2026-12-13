import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InputQueue, keptFromBrowser, PadReader, type PadSource, wheelPixels } from './input.ts';

const move = (right: number, down: number, x = 0, y = 0) => ({ kind: 'move', x, y, dx: right, dy: down }) as const;

test('moves between two presses are summed into one, never across a press', () => {
  const queue = new InputQueue(() => 10_000);
  queue.add(move(1, 2, 10, 10));
  queue.add(move(3, 4, 14, 16));
  queue.add({ kind: 'button', button: 0, down: true });
  queue.add(move(5, 6, 19, 22));
  assert.deepEqual(queue.take(), [move(4, 6, 14, 16), { kind: 'button', button: 0, down: true }, move(5, 6, 19, 22)]);
  assert.deepEqual(queue.take(), [], 'taken once');
});

test('wheel turns in a row are summed into one', () => {
  const queue = new InputQueue();
  queue.add({ kind: 'wheel', dx: 0, dy: 100 });
  queue.add({ kind: 'wheel', dx: 5, dy: 20 });
  queue.add({ kind: 'key', code: 'KeyW', key: 'w', down: true, repeat: false });
  queue.add({ kind: 'wheel', dx: 0, dy: 1 });
  assert.deepEqual(queue.take(), [
    { kind: 'wheel', dx: 5, dy: 120 },
    { kind: 'key', code: 'KeyW', key: 'w', down: true, repeat: false },
    { kind: 'wheel', dx: 0, dy: 1 },
  ]);
});

test("a move just after the lock changes is the browser's own: its place counts, its movement does not", () => {
  let now = 1000;
  const queue = new InputQueue(() => now);
  queue.add({ kind: 'lock', held: true });
  now += 100;
  queue.add(move(400, -300, 50, 60));
  now += 300;
  queue.add(move(2, 3, 50, 60));
  assert.deepEqual(queue.take(), [{ kind: 'lock', held: true }, move(2, 3, 50, 60)]);
});

test("the page keeps the game's keys, wheel and menu from the browser, and leaves the browser its own", () => {
  const key = (key: string, chord: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}) =>
    keptFromBrowser({ type: 'keydown', key, ...chord }, false);
  assert.equal(key(' '), true, 'Space does not scroll the page');
  assert.equal(key('Tab'), true, 'Tab does not move the focus off the canvas');
  assert.equal(key('r', { ctrlKey: true }), false, "Ctrl+R is the browser's");
  assert.equal(key('l', { metaKey: true }), false);
  assert.equal(key('ArrowLeft', { altKey: true }), false, "Alt+Left is the browser's Back");
  assert.equal(key('F5'), false, "function keys are the browser's");
  assert.equal(keptFromBrowser({ type: 'keyup', key: ' ' }, false), false);
  assert.equal(keptFromBrowser({ type: 'wheel' }, false), true);
  assert.equal(keptFromBrowser({ type: 'contextmenu' }, false), true);
});

test('a button is kept from the browser while the pointer is locked, and the side buttons always are', () => {
  assert.equal(keptFromBrowser({ type: 'mousedown', button: 0 }, false), false);
  assert.equal(keptFromBrowser({ type: 'mousedown', button: 0 }, true), true);
  for (const type of ['mousedown', 'mouseup', 'auxclick'])
    for (const button of [3, 4]) assert.equal(keptFromBrowser({ type, button }, false), true, `${type} ${button}`);
});

test('a wheel counted in lines or pages is turned into CSS pixels', () => {
  assert.equal(wheelPixels(120, 0, 600), 120);
  assert.equal(wheelPixels(3, 1, 600), 48);
  assert.equal(wheelPixels(1, 2, 600), 600);
  assert.equal(wheelPixels(1, 2, 0), 800, 'a canvas with no height counts a page all the same');
});

/** A pad as the browser gives it. */
const padOf = (index: number, mapping: GamepadMappingType, timestamp: number, pressed = 0): PadSource => ({
  index,
  mapping,
  timestamp,
  buttons: [{ value: pressed, pressed: pressed > 0, touched: pressed > 0 }],
  axes: [0.5, -0.25],
});

test('the pad is read only as it changes, the standard one first, and said once more as the last goes', () => {
  const reader = new PadReader();
  assert.equal(reader.read([]), undefined, 'no pad, nothing to say');
  const odd = padOf(0, '', 1);
  const standard = padOf(1, 'standard', 1, 1);
  assert.deepEqual(reader.read([odd, standard]), { standard: true, buttons: [1], axes: [0.5, -0.25] });
  assert.equal(reader.read([odd, standard]), undefined, 'unchanged since');
  assert.deepEqual(reader.read([odd, padOf(1, 'standard', 2)]), { standard: true, buttons: [0], axes: [0.5, -0.25] });
  assert.equal(reader.read([null, null]), null, 'gone');
  assert.equal(reader.read([null, null]), undefined, 'and said once');
});

test("a wheel with Ctrl or Meta held is the browser's zoom, and a trackpad's pinch, so it is left to the browser", () => {
  assert.equal(keptFromBrowser({ type: 'wheel', ctrlKey: true }, false), false);
  assert.equal(keptFromBrowser({ type: 'wheel', metaKey: true }, true), false, 'even while the pointer is locked');
  assert.equal(keptFromBrowser({ type: 'wheel', altKey: true }, false), true);
});
