import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent } from '../platform/input.ts';
import { screenOf } from '../mission/scene/screen.ts';
import { UiMotion } from '../platform/uiMotion.ts';
import { GalaxyPad } from './galaxyPad.ts';
import { chart } from './conquestJourneyForTests.ts';
import { ChartPointer, type ChartEvent } from './conquestPointer.ts';

const touch = (id: number, phase: Extract<InputEvent, { kind: 'pointer' }>['phase'], x: number): InputEvent => ({
  kind: 'pointer',
  id,
  phase,
  x,
  y: 100,
  type: 'touch',
  button: 0,
});
const placed = (x: number): ChartEvent => ({ kind: 'move', x, y: 100, dx: 0, dy: 0 });

test('single finger release clears hover, lost capture and cancellation disarm activation', () => {
  const cursor = new ChartPointer();
  assert.deepEqual(cursor.read([touch(1, 'down', 30), touch(1, 'move', 55)]), [
    placed(30),
    { kind: 'press', down: true, touch: true },
    placed(55),
  ]);
  assert.deepEqual(cursor.read([touch(1, 'up', 90), touch(1, 'lost', 90)]), [
    placed(90),
    { kind: 'press', down: false, touch: true },
    { kind: 'move', x: -1, y: -1, dx: 0, dy: 0 },
  ]);
  for (const phase of ['lost', 'cancel'] as const) {
    cursor.read([touch(1, 'down', 300)]);
    assert.deepEqual(cursor.read([touch(1, phase, 300), touch(1, 'up', 300)]), [{ kind: 'blur' }]);
  }
});

test('a second finger disarms the first, ignores jitter and zooms around a safe-area-adjustable midpoint', () => {
  const cursor = new ChartPointer();
  const begin = cursor.read([touch(1, 'down', 40), touch(2, 'down', 200)]);
  assert.deepEqual(begin.at(-1), { kind: 'blur' });
  assert.deepEqual(cursor.read([touch(1, 'move', 43), touch(2, 'move', 201)]), []);
  assert.deepEqual(cursor.read([touch(1, 'move', 1)]), [placed(101), { kind: 'pinch', dir: 1, dx: 100, dy: 0 }]);
  assert.deepEqual(cursor.read([touch(2, 'move', 121)]), [placed(61), { kind: 'pinch', dir: -1, dx: 60, dy: 0 }]);
  assert.deepEqual(cursor.read([touch(1, 'up', 1), touch(2, 'move', 70), touch(2, 'up', 70)]), [
    { kind: 'blur' },
    { kind: 'blur' },
  ]);
  assert.deepEqual(cursor.read([touch(1, 'down', 20)])[1], { kind: 'press', down: true, touch: true });
});

test('a third pointer or lost focus during a pinch cannot leave a button held', () => {
  const cursor = new ChartPointer();
  cursor.read([touch(1, 'down', 10), touch(2, 'down', 110)]);
  const frames = cursor.read([
    touch(3, 'down', 220),
    touch(2, 'move', 150),
    touch(3, 'cancel', 220),
    { kind: 'blur' },
    touch(1, 'up', 10),
    touch(2, 'up', 150),
  ]);
  assert.ok(frames.every((event) => event.kind === 'blur'));
  assert.equal(
    cursor.read([touch(4, 'down', 8), touch(4, 'up', 8)]).filter((event) => event.kind === 'press').length,
    2,
  );
});

test('the controller cursor stays in the safe area and retires at its last position on disconnect', () => {
  const pad = new GalaxyPad();
  const motion = new UiMotion();
  const view = { width: 1688, height: 780, ratio: 2, safe: [5, 38, 10, 38] } as const;
  const screen = screenOf(view);
  const [top, right, bottom, left] = screen.safe;
  const samples: { x: number; y: number; alpha: number }[] = [];
  const ink = {
    globalAlpha: 1,
    save() {},
    restore() {
      this.globalAlpha = 1;
    },
    translate(x: number, y: number) {
      samples.push({ x, y, alpha: this.globalAlpha });
    },
    beginPath() {},
    arc() {},
    stroke() {},
    fillRect() {},
  };
  const draw = (time: number) => {
    samples.length = 0;
    motion.begin(time, false);
    pad.draw(ink as unknown as OffscreenCanvasRenderingContext2D, screen, motion);
    motion.end();
    return samples[0];
  };
  for (const direction of [1, -1]) {
    const stick = { standard: true, axes: [direction, direction], buttons: [], pressed: [] };
    const [event] = pad.read([], stick, [], 3, view);
    assert.ok(event?.kind === 'move');
    const { x, y } = draw(direction === 1 ? 0 : 0.2)!;
    assert.ok(x >= left + 8.99 && x <= screen.width - right - 8.99);
    assert.ok(y >= top + 8.99 && y <= screen.height - bottom - 8.99);
    assert.ok(Math.abs((event.x * view.ratio * screen.width) / view.width - x) < 0.01);
    assert.ok(Math.abs((event.y * view.ratio * screen.height) / view.height - y) < 0.01);
  }
  const last = draw(0.21)!;
  pad.read([], null, [], 0.01, view);
  assert.equal(pad.visible, false);
  const gone = draw(0.25)!;
  assert.equal(gone.x, last.x);
  assert.equal(gone.y, last.y);
  assert.ok(gone.alpha > 0 && gone.alpha < last.alpha);
  assert.equal(draw(0.34), undefined);
  const pressed = { standard: true, axes: [], buttons: [1], pressed: [true] };
  pad.read([], pressed, [], 0.01, view);
  assert.deepEqual(pad.read([], null, [true], 0.01, view), [{ kind: 'blur' }]);
});

test('moving two fingers together in a single frame cannot cross a zoom boundary', () => {
  const cursor = new ChartPointer();
  cursor.read([touch(1, 'down', 120), touch(2, 'down', 220)]);
  assert.deepEqual(cursor.read([touch(1, 'move', 200), touch(2, 'move', 300)]), []);
  assert.deepEqual(cursor.read([touch(1, 'move', 180), touch(2, 'move', 320)]), [
    placed(250),
    { kind: 'pinch', dir: 1, dx: 70, dy: 0 },
  ]);
});

test('a mouse chord keeps the primary press pending until its own release', () => {
  const cursor = new ChartPointer();
  const mouse = (phase: 'down' | 'up', button: number): InputEvent => ({
    kind: 'pointer',
    id: 1,
    phase,
    x: 190,
    y: 100,
    type: 'mouse',
    button,
  });
  cursor.read([mouse('down', 0)]);
  assert.deepEqual(cursor.read([mouse('down', 2), mouse('up', 2)]), []);
  assert.deepEqual(cursor.read([mouse('up', 0)]), [placed(190), { kind: 'press', down: false, touch: false }]);
});

test('a held pad trigger moves once per press, and the back button dismisses intel before stepping out', () => {
  const { state, navigation, activate } = chart();
  const pad = new GalaxyPad(),
    cursor = new ChartPointer();
  const tap = (button: number) => {
    const pressed = Array.from({ length: 17 }, (_key, index) => index === button);
    for (const previous of [[], pressed]) {
      const input = pad.read([], { standard: true, axes: [], buttons: pressed.map(Number), pressed }, previous, 0.016, {
        width: 1280,
        height: 720,
        ratio: 1,
      });
      navigation.input(cursor.read(input), () => '', 1280, 720);
    }
  };
  tap(7);
  assert.equal(state.zoom, 1.23);
  tap(6);
  assert.equal(state.zoom, 1);
  activate('details');
  tap(1);
  assert.deepEqual([state.details, navigation.closed], [false, false]);
});

test('two fingers cancel a pending warp, zoom only inside the projection and never press on release', () => {
  const { navigation, state, activate } = chart();
  const cursor = new ChartPointer();
  const touch = (id: number, phase: 'down' | 'move' | 'up', x: number): InputEvent => ({
    kind: 'pointer',
    type: 'touch',
    button: 0,
    id,
    phase,
    x,
    y: 260,
  });
  const pinch = (x: number) =>
    navigation.input(
      cursor.read([
        touch(1, 'down', 200),
        touch(2, 'down', x),
        touch(2, 'move', x + 100),
        touch(1, 'up', 200),
        touch(2, 'up', x + 100),
      ]),
      () => 'warp',
      1280,
      720,
    );
  pinch(300);
  assert.deepEqual([state.zoom, state.course, navigation.closed], [1.23, undefined, false]);
  activate('details');
  pinch(1000);
  assert.equal(state.zoom, 1.23);
});

test('Dragging or losing focus cancels a tap. Both zoom limits return to a centered 1x view', () => {
  const { state, activate, input } = chart();
  const move = (x: number): ChartEvent => ({ kind: 'move', x, y: 340, dx: 0, dy: 0 });
  const press = (down: boolean): ChartEvent => ({ kind: 'press', touch: false, down });
  input(move(200), press(true), move(266), press(false));
  assert.ok(state.yaw > 0);
  input(press(true), { kind: 'blur' }, press(false));
  assert.equal(state.world.id, 'nacre');
  for (let i = 0; i < 6; i++) activate('zoom-in');
  input(press(true), move(290), press(false));
  assert.ok(state.panX > 0);
  for (let i = 0; i < 6; i++) activate('zoom-out');
  assert.deepEqual([state.zoom, state.panX, state.panY, state.zoomTarget], [1, 0, 0, undefined]);
  activate('zoom-out', 'zoom-out', 'zoom-in');
  assert.equal(state.zoom, 1);
  input(press(true), move(291), press(false));
  assert.equal(state.world.id, 'tern');
});

test('Two taps in one frame use the newly opened keyboard instead of the world behind it', () => {
  const { state, navigation, activate } = chart();
  activate('index');
  function tap(y: number): ChartEvent[] {
    return [
      { kind: 'move', x: 190, y, dx: 0, dy: 0 },
      { kind: 'press', touch: false, down: true },
      { kind: 'press', touch: false, down: false },
    ];
  }
  let below = 'dir-world-tern';
  navigation.input(
    [...tap(132), ...tap(720)],
    (_horizontal, y) => (y < 150 ? 'dir-find' : below),
    390,
    844,
    () => {
      if (state.searchKeys) below = 'dir-key-N';
    },
  );
  assert.equal(state.modal, 'worlds');
  assert.equal(state.world.id, 'nacre');
  assert.equal(state.query, 'N');
});

test('wheels and dragging use the chart beside a dock and scroll inside it or an extended touch keyboard', () => {
  const { state, navigation, activate } = chart();
  const move = (x: number, y: number): ChartEvent => ({ kind: 'move', x, y, dx: 0, dy: 0 });
  const press = (down: boolean): ChartEvent => ({ kind: 'press', touch: true, down });
  const wheel: ChartEvent = { kind: 'wheel', dx: 0, dy: 32 };
  const act = (...events: ChartEvent[]) =>
    navigation.input(events, (x) => (x < 500 ? 'cell-tern' : x < 700 ? 'menu-panel' : 'dir-world-tern'), 1280, 720);
  activate('index');
  navigation.scrollMax = 300;
  act(move(170, 200), press(true), move(220, 180), press(false), wheel);
  assert.ok(state.yaw > 0 && state.zoom < 1);
  assert.deepEqual([state.modal, state.scroll, state.world.id], ['worlds', 0, 'nacre']);
  for (const x of [575, 1000]) act(move(x, 320), press(true), move(x, 300), press(false), wheel);
  assert.deepEqual([state.scroll, state.panX, state.panY], [104, 0, 0]);
  act(move(170, 200), press(true), press(false));
  assert.deepEqual([state.world.id, state.modal], ['tern', '']);
});

test('a second tap in one input batch cannot activate a newly revealed Warp command', () => {
  const { state, navigation } = chart();
  const tap = (x: number): ChartEvent[] => [
    { kind: 'move', x, y: 210, dx: 0, dy: 0 },
    { kind: 'press', down: true, touch: true },
    { kind: 'press', down: false, touch: true },
  ];
  const pick = (x: number) => (x < 500 ? 'cell-tern' : 'warp');
  navigation.input([...tap(100), ...tap(630)], pick, 1280, 720);
  assert.deepEqual([state.world.id, state.course, navigation.closed], ['tern', undefined, false]);
  navigation.input(tap(630), pick, 1280, 720);
  assert.deepEqual([state.course, navigation.closed], ['tern', true]);
});

test('leaving the projection ends a touch gesture before the deck can rotate or select a world', () => {
  const { input, state } = chart();
  const move = (x: number): ChartEvent => ({ kind: 'move', x, y: 320, dx: 0, dy: 0 });
  const press = (down: boolean): ChartEvent => ({ kind: 'press', touch: true, down });
  const yaw = state.yaw;
  input(move(190), press(true), move(-19));
  assert.deepEqual([state.hover, state.yaw], ['', yaw]);
  input(move(190), press(false));
  assert.deepEqual([state.world.id, state.yaw], ['nacre', yaw]);
  input(move(190), press(true), press(false));
  assert.equal(state.world.id, 'tern');
});

test('a right-stick scroll follows the visible ring after a touch release outside the sheet', () => {
  const { input, state } = chart();
  const cursor = new ChartPointer();
  const pad = new GalaxyPad();
  input(placed(-1));
  const events = pad.read([], { standard: true, axes: [0, 0, 0, -1], buttons: [], pressed: [] }, [], 0.016, {
    width: 1280,
    height: 720,
    ratio: 1,
  });
  assert.ok(pad.visible);
  assert.deepEqual(
    events.map(({ kind }) => kind),
    ['move', 'wheel'],
  );
  input(...cursor.read(events));
  assert.equal(state.zoom, 1.23);
});
