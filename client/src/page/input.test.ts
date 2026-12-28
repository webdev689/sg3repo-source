import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  controlsKey,
  hearInput,
  InputQueue,
  keptFromBrowser,
  PadReader,
  type PadSource,
  wheelPixels,
} from './input.ts';
import type { PointerLock } from './pointerLock.ts';

const move = (right: number, down: number, x = 0, y = 0) => ({ kind: 'move', x, y, dx: right, dy: down }) as const;

test('moves between two presses are summed into one, never across a press', () => {
  const queue = new InputQueue(() => 10_000);
  const press = { kind: 'pointer', phase: 'down', id: 1, type: 'mouse', button: 0, x: 14, y: 16 } as const;
  queue.add(move(1, 2, 10, 10));
  queue.add(move(3, 4, 14, 16));
  queue.add(press);
  queue.add(move(5, 6, 19, 22));
  assert.deepEqual(queue.take(), [move(4, 6, 14, 16), press, move(5, 6, 19, 22)]);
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
  connected: true,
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
  assert.deepEqual(reader.read([odd, standard]), { standard: true, buttons: [1], pressed: [true], axes: [0.5, -0.25] });
  assert.equal(reader.read([odd, standard]), undefined, 'unchanged since');
  assert.deepEqual(reader.read([odd, padOf(1, 'standard', 2)]), {
    standard: true,
    buttons: [0],
    pressed: [false],
    axes: [0.5, -0.25],
  });
  assert.equal(reader.read([null, null]), null, 'gone');
  assert.equal(reader.read([null, null]), undefined, 'and said once');
});

test("a wheel with Ctrl or Meta held is the browser's zoom, and a trackpad's pinch, so it is left to the browser", () => {
  assert.equal(keptFromBrowser({ type: 'wheel', ctrlKey: true }, false), false);
  assert.equal(keptFromBrowser({ type: 'wheel', metaKey: true }, true), false, 'even while the pointer is locked');
  assert.equal(keptFromBrowser({ type: 'wheel', altKey: true }, false), true);
});

/** The page heard as `hearInput` hears it, made up: its window and document, and the canvas, each event's listener
 *  options kept by its type, and what each event was when the gesture heard it. */
function heardPage(locked = false) {
  const [page, documentHeard] = [new EventTarget(), new EventTarget()];
  const captured: number[] = [];
  const canvas = Object.assign(new EventTarget(), {
    clientHeight: 600,
    getBoundingClientRect: () => ({ left: 10, top: 20 }),
    setPointerCapture: (id: number) => captured.push(id),
  });
  const options = new Map<string, unknown>();
  const listen = canvas.addEventListener.bind(canvas);
  canvas.addEventListener = (type: string, listener: EventListener, given?: AddEventListenerOptions) => {
    options.set(type, given);
    listen(type, listener, given);
  };
  Object.assign(globalThis, {
    addEventListener: page.addEventListener.bind(page),
    document: { addEventListener: documentHeard.addEventListener.bind(documentHeard) },
  });
  const queue = new InputQueue(() => 10_000);
  const gestures: { type: string; kept: boolean }[] = [];
  const lock = { held: locked, changed: () => false } as unknown as PointerLock;
  hearInput(canvas as unknown as HTMLCanvasElement, queue, lock, (event) =>
    gestures.push({ type: event.type, kept: event.defaultPrevented }),
  );
  const event = (type: string, fields: object) => Object.assign(new Event(type, { cancelable: true }), fields);
  return { page, canvas, options, queue, gestures, event, captured };
}

test('the wheel is heard actively, so the page can keep it from scrolling', () => {
  assert.deepEqual(heardPage().options.get('wheel'), { passive: false });
});

test('each event is heard as a gesture before the page keeps it from the browser', () => {
  const { page, gestures, event } = heardPage();
  const space = event('keydown', { key: ' ', code: 'Space', repeat: false });
  page.dispatchEvent(space);
  assert.deepEqual(gestures, [{ type: 'keydown', kept: false }]);
  assert.equal(space.defaultPrevented, true);
});

test('a press let go off the canvas is heard on the window, so it is not held for good, placed from the canvas', () => {
  const { page, queue, gestures, event } = heardPage();
  page.dispatchEvent(event('pointerup', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 30, clientY: 50 }));
  assert.deepEqual(queue.take(), [{ kind: 'pointer', phase: 'up', id: 1, type: 'mouse', button: 0, x: 20, y: 30 }]);
  assert.deepEqual(gestures, [{ type: 'pointerup', kept: false }], 'a finger lifted may start the sound');
});

test("a finger's press is the canvas's until it lifts, and makes no mouse events; its moves are heard, a mouse's not", () => {
  const { canvas, queue, event, captured } = heardPage();
  const finger = event('pointerdown', { pointerId: 7, pointerType: 'touch', button: 0, clientX: 110, clientY: 120 });
  canvas.dispatchEvent(finger);
  canvas.dispatchEvent(
    event('pointermove', { pointerId: 7, pointerType: 'touch', button: -1, clientX: 115, clientY: 120 }),
  );
  canvas.dispatchEvent(
    event('pointermove', { pointerId: 2, pointerType: 'mouse', button: -1, clientX: 5, clientY: 5 }),
  );
  assert.equal(finger.defaultPrevented, true);
  assert.deepEqual(captured, [7]);
  assert.deepEqual(queue.take(), [
    { kind: 'pointer', phase: 'down', id: 7, type: 'touch', button: 0, x: 100, y: 100 },
    { kind: 'pointer', phase: 'move', id: 7, type: 'touch', button: -1, x: 105, y: 100 },
  ]);
});

test("the mouse's moves are heard anywhere on the window, placed from the canvas's corner", () => {
  const { page, queue, event } = heardPage();
  page.dispatchEvent(event('mousemove', { clientX: 5, clientY: 25, movementX: -3, movementY: 2 }));
  assert.deepEqual(queue.take(), [{ kind: 'move', x: -5, y: 5, dx: -3, dy: 2 }]);
});

test('a chord is the browser’s: neither kept from it nor heard by the game, though its keyup is', () => {
  const { page, queue, event } = heardPage();
  const copy = event('keydown', { key: 'c', code: 'KeyC', repeat: false, ctrlKey: true });
  page.dispatchEvent(copy);
  page.dispatchEvent(event('keyup', { key: 'c', code: 'KeyC', repeat: false, ctrlKey: true }));
  assert.equal(copy.defaultPrevented, false);
  assert.deepEqual(queue.take(), [{ kind: 'key', code: 'KeyC', key: 'c', down: false, repeat: false }]);
});

test('a key pressed on a control is the control’s, as the reference leaves it: not kept, not heard by the game', () => {
  const { page, queue, event } = heardPage();
  const field = { matches: (selector: string) => selector.includes('input') } as unknown as EventTarget;
  const button = { matches: (selector: string) => selector === 'button' } as unknown as EventTarget;
  const down = event('keydown', { key: 'ArrowDown', code: 'ArrowDown', repeat: false });
  Object.defineProperty(down, 'target', { value: field });
  page.dispatchEvent(down);
  assert.equal(down.defaultPrevented, false);
  const up = event('keyup', { key: 'ArrowDown', code: 'ArrowDown', repeat: false });
  Object.defineProperty(up, 'target', { value: field });
  page.dispatchEvent(up);
  assert.deepEqual(queue.take(), [{ kind: 'key', code: 'ArrowDown', key: 'ArrowDown', down: false, repeat: false }]);
  assert.equal(controlsKey(field, 'Escape'), false, 'Escape in a field is the game’s');
  assert.equal(controlsKey(button, 'Enter'), true);
  assert.equal(controlsKey(button, ' '), true);
  assert.equal(controlsKey(button, 'p'), false, 'any other key on a button is the game’s');
  assert.equal(controlsKey(null, 'Enter'), false);
});

test('mouse chords send every press and release once, with either button first and release anywhere', () => {
  const { page, canvas, queue, event } = heardPage();
  const fields = { pointerId: 8, pointerType: 'mouse', clientX: 35, clientY: 45 };
  for (const first of [0, 2]) {
    const other = 2 - first;
    const move = (kind: string, button: number, buttons: number) => {
      const target = kind.endsWith('up') ? page : canvas;
      target.dispatchEvent(event(kind, { ...fields, button, buttons }));
    };
    move('pointerdown', first, first === 0 ? 1 : 2);
    move('mousedown', first, first === 0 ? 1 : 2);
    move('pointermove', other, 3);
    move('mousedown', other, 3);
    move('pointermove', other, first === 0 ? 1 : 2);
    move('mouseup', other, first === 0 ? 1 : 2);
    move('pointerup', first, 0);
    move('mouseup', first, 0);
    const sent = (phase: string, button: number) => ({
      kind: 'pointer',
      phase,
      button,
      id: 8,
      type: 'mouse',
      x: 25,
      y: 25,
    });
    assert.deepEqual(queue.take(), [sent('down', first), sent('down', other), sent('up', other), sent('up', first)]);
  }
});

test('a finger can begin a drag with mouse lock still held, without requesting illegal pointer capture', () => {
  const { canvas, event, queue, captured } = heardPage(true);
  const contact = { pointerId: 12, pointerType: 'touch', button: 0, clientX: 120, clientY: 130 };
  canvas.dispatchEvent(event('pointerdown', contact));
  canvas.dispatchEvent(event('pointermove', { ...contact, clientX: 140 }));
  assert.deepEqual(captured, []);
  assert.deepEqual(
    queue.take().map((item) => (item.kind === 'pointer' ? item.phase : item.kind)),
    ['down', 'move'],
  );
});
