import { courtCommands } from './courtControls.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import { BoardHold, BOARD_SECONDS } from './boardHold.ts';
import { gestureBoxes, HomeInput, type HomeVisit } from './homeInput.ts';
import { courtStrip } from './courtDirectory.ts';
import { belowTracker, trackerBounds } from './watchTracker.ts';

const view = { width: 1536, height: 864, ratio: 2 };
function key(key: string, down = true): InputEvent {
  return { kind: 'key', code: '', key, down, repeat: false };
}
function finger(id: number, phase: 'down' | 'up' | 'move', x: number, y: number): InputEvent {
  return { kind: 'pointer', type: 'touch', id, phase, x, y, button: 0 };
}
function controller(held: boolean): Pad {
  return { standard: true, pressed: [false, false, false, held], axes: [0, 0, 0, 0], buttons: [] };
}
function startPressed(): Pad {
  return { ...controller(false), pressed: Array.from({ length: 10 }, (_value, i) => i === 9) };
}
function paint(input: HomeInput, glass: View = view, canBoard = true) {
  const labels: string[] = [];
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  let points: number[][] = [];
  const ctx = {
    save() {},
    restore() {},
    beginPath() {
      points = [];
    },
    moveTo(x: number, y: number) {
      points.push([x, y]);
    },
    lineTo(x: number, y: number) {
      points.push([x, y]);
    },
    closePath() {
      const across = points.map((point) => point[0]!),
        down = points.map((point) => point[1]!);
      const x = Math.min(...across),
        y = Math.min(...down);
      boxes.push({ x, y, w: Math.max(...across) - x, h: Math.max(...down) - y });
    },
    arc() {},
    fill() {},
    stroke() {},
    translate() {},
    scale() {},
    fillRect(x: number, y: number, w: number, h: number) {
      boxes.push({ x, y, w, h });
    },
    fillText(label: string) {
      labels.push(label);
    },
  } as unknown as OffscreenCanvasRenderingContext2D;
  input.paint(ctx, glass, glass.width / glass.ratio, canBoard, { glyphs: {} });
  return { labels, boxes };
}
function player() {
  const input = new HomeInput();
  const actions: string[] = [];
  const visit: HomeVisit = {
    time: 65,
    dt: 0.04,
    steady: true,
    sens: 1,
    alias: 'Kestrel',
    skip: () => actions.push('skip'),
    mute: () => actions.push('mute'),
    board: () => actions.push('board'),
  };
  const frame = (events: InputEvent[], time = 65, pad: Pad | null = null) =>
    input.pull(events, pad, view, { ...visit, time });
  return { input, actions, frame, visit };
}

test('the flight gates movement and a skip does not trigger an interaction at the pad', () => {
  const { frame, actions } = player();
  const cut = frame([key('Enter'), key('w')], 4);
  assert.equal(cut.use, false);
  assert.equal(cut.z, 0);
  assert.deepEqual(actions, ['skip']);
  assert.equal(frame([key('Enter')], 52.5).use, false);
  const before = frame([key('w'), key('p'), key('Escape'), key('e')], 56.49);
  assert.equal(before.use, false);
  assert.equal(before.z, 0);
  const ready = frame([], 56.5);
  assert.equal(ready.use, false);
  assert.equal(ready.z, 0);
  assert.equal(frame([key('w')], 56.5).z, 1);
  assert.equal(frame([{ kind: 'blur' }]).z, 0);
  frame([key('U'), key('p')]);
  assert.deepEqual(actions, ['skip', 'mute']);
});

test('input that straddles a transfer cannot send the player away from the spawn', () => {
  const { actions, frame } = player();
  const pad = { standard: true, pressed: [true], buttons: [1], axes: [0, 0, 0, 0] };
  frame([key('Enter'), key('Escape')], 51);
  frame([finger(1, 'down', 510, 221)], 55.8, pad);
  assert.equal(frame([finger(1, 'up', 510, 221)], 56.5, pad).use, false);
  assert.deepEqual(actions, []);
  frame([], 56.6);
  assert.equal(frame([], 56.7, pad).use, true);
  const walking = frame([key('w'), key('e'), key('p')], 57);
  assert.deepEqual(actions, []);
  assert.equal(walking.z, 1);
  assert.equal(walking.use, true);
});

test('Escape and Q skip the film and only go back after landing', () => {
  for (const name of ['Escape', 'q']) {
    const { frame, actions } = player();
    assert.equal(frame([key(name)], 4).back, false);
    assert.equal(frame([key(name)], 52).back, false);
    assert.equal(frame([key(name)]).back, true);
    assert.deepEqual(actions, ['skip']);
  }
});

test('P and Start cannot travel when Pause is unavailable', () => {
  const { frame, actions } = player();
  for (const step of [frame([key('w'), key('p')]), frame([], 65, startPressed())]) {
    assert.equal(step.z, 1);
    assert.equal(step.use, false);
    assert.equal(step.back, false);
  }
  assert.deepEqual(actions, []);
});

test('Pause consumes a single press and cancels boarding on keyboard, pad and touch', () => {
  const { input, actions, visit } = player();
  const native = { ...visit, pause: () => actions.push('pause') };
  input.pull([key('n')], null, view, native);
  const stopped = input.pull([key('p'), key('e'), key('w')], null, view, { ...native, dt: BOARD_SECONDS });
  assert.equal(stopped.use, false);
  assert.equal(stopped.z, 0);
  const pad = startPressed();
  input.pull([], pad, view, native);
  input.pull([], pad, view, native);
  assert.deepEqual(actions, ['pause', 'pause']);
  const glass: View = { width: 320, height: 490, ratio: 1, safe: [15, 18, 4, 16] };
  input.reset(true);
  input.pull([], null, glass, native);
  const { pause, directory, cells } = courtCommands(glass, true, false);
  assert.deepEqual(
    cells.map((cell) => cell.label),
    ['VIEW', 'DIRECTORY', 'PAUSE'],
  );
  assert.ok(directory.x >= glass.safe![3] && directory.h >= 44 && pause.h >= 44);
  assert.equal(directory.x + directory.w, pause.x);
  assert.equal(pause.x + pause.w, glass.width / glass.ratio - glass.safe![1] - 13);
  assert.ok(pause.y + pause.h <= glass.height / glass.ratio - glass.safe![2]);
  // On hybrid devices the locked mouse cannot claim a finger's Pause button.
  input.pull([{ kind: 'lock', held: true }], null, glass, native);
  const tap = input.pull([finger(1, 'down', pause.x + 20, pause.y + 20)], null, glass, native);
  assert.equal(tap.use, false);
  assert.equal(input.pull([key('Escape')], null, glass, native).back, false);
  assert.deepEqual(actions, ['pause', 'pause', 'pause', 'pause']);
});

test('Meta coming up lets every key go, as macOS sends no keyup for a key let go while Cmd is down', () => {
  const { frame } = player();
  assert.equal(frame([key('w')]).z, 1);
  assert.equal(frame([key('Meta', false)]).z, 0);
});

test('a key let go under Option or AltGr stops, though its keyup names another character', () => {
  const { frame } = player();
  const w = (key: string, down: boolean, repeat = false): InputEvent => ({
    kind: 'key',
    code: 'KeyW',
    key,
    down,
    repeat,
  });
  assert.equal(frame([w('w', true)]).z, 1);
  assert.equal(frame([key('Alt'), w('∑', true, true)]).z, 1, 'a repeat under Option is still W');
  assert.equal(frame([w('∑', false), key('Alt', false)]).z, 0);
});

test('a walking key held as the directory shuts walks on at once, one let go under it does not, nor any through a film', () => {
  const { input, visit } = player();
  const pull = (events: InputEvent[], time = 65) =>
    input.pull(events, null, view, { ...visit, time, pause: () => undefined });
  const held = (name: string, down = true, repeat = false): InputEvent => ({
    ...{ kind: 'key', code: `Key${name}`, key: name.toLowerCase(), down, repeat },
  });
  const cases = [
    ['held from before', [held('W')], [], 1],
    ['held from before, with Shift pressed since', [held('W')], [key('Shift')], 1],
    ['pressed under it', [], [held('W')], 1],
    ['let go under it', [held('W')], [held('W', false)], 0],
    ['the keyboard lost under it', [held('W')], [{ kind: 'blur' }], 0],
    ['let go while Cmd was down', [held('W')], [key('Meta', false)], 0],
  ] as const;
  for (const [what, before, under, z] of cases) {
    input.reset();
    pull([...before]);
    pull([key('Tab')]);
    assert.equal(pull([...under]).z, 0, 'nobody walks under it');
    pull([key('Escape')]);
    assert.equal(pull([]).z, z, what);
    assert.equal(pull([held('W', false)]).z, 0, 'and until it is let go');
  }
  input.reset();
  pull([held('W')], 52);
  pull([held('W', true, true)], 52);
  assert.equal(pull([held('W', true, true)]).z, 0, 'one held since the film is not carried into the city');
});

test('the left thumb can run while a second finger looks, then taps to talk', () => {
  const { frame, actions } = player();
  const move = frame([
    finger(1, 'down', 30, 260),
    finger(2, 'down', 701, 245),
    finger(1, 'move', 55, 189),
    finger(2, 'move', 672, 223),
  ]);
  assert.equal(move.touch, true);
  assert.equal(move.sprint, true);
  assert.ok(move.x > 0 && move.z > 0 && Math.hypot(move.x, move.z) <= 1.000001);
  assert.ok(move.turn < 0 && move.tilt > 0);
  assert.equal(frame([finger(2, 'up', 672, 223)]).use, false);
  const tap = frame([finger(2, 'down', 510, 221), finger(2, 'up', 510, 221)]);
  assert.equal(tap.use, true);
  assert.ok(tap.z > 0);
  assert.equal(frame([finger(1, 'up', 55, 189)]).x, 0);
  assert.equal(frame([finger(2, 'down', 740, 28), finger(2, 'up', 740, 28)]).use, false);
  assert.deepEqual(actions, []);
});

test('a held pad A from the preceding mission cannot cut the next scene', () => {
  const { input, frame, actions } = player();
  const pad = { standard: true, pressed: [true], buttons: [1], axes: [0, -1, 0.2, 0] };
  input.reset(false, pad);
  frame([], 4, pad);
  assert.deepEqual(actions, []);
  frame([], 4.1, null);
  frame([], 4.2, pad);
  assert.deepEqual(actions, ['skip']);
  const walk = frame([], 56.5, pad);
  assert.equal(walk.use, false);
  assert.equal(walk.z, 1);
  assert.ok(walk.turn > 0);
});

test('a mouse click takes the pointer, never travels, and then the look follows the mouse with no button held', () => {
  const { frame } = player();
  const down: InputEvent = { kind: 'pointer', id: 1, phase: 'down', type: 'mouse', button: 0, x: 140, y: 200 };
  const up: InputEvent = { ...down, phase: 'up' };
  const taking = frame([down, up]);
  assert.equal(taking.lock, true);
  assert.equal(taking.use, false, 'the click that takes the pointer is no interaction');
  // A lock the browser refuses leaves a drag to look, and still no click that travels.
  const drag = frame([down, { kind: 'move', x: 240, y: 225, dx: 100, dy: 25 }, up]);
  assert.equal(drag.use, false);
  assert.ok(drag.turn > 0 && drag.tilt < 0);
  const locked = frame([
    { kind: 'lock', held: true },
    { kind: 'move', x: 140, y: 200, dx: 60, dy: -20 },
  ]);
  assert.equal(locked.lock, false);
  assert.ok(locked.turn > 0 && locked.tilt > 0, 'no button held');
  assert.equal(frame([down, up]).use, true, 'a click while the pointer is held interacts');
  const turned = frame([down, { kind: 'move', x: 140, y: 200, dx: 40, dy: 0 }, up]);
  assert.equal(turned.use, false, 'a press held while turning only looks');
  assert.ok(turned.turn > 0);
});

test("a press held still, a chord's other button let go, and a finger under the lock are no click that travels", () => {
  const { input, actions, visit } = player();
  const pull = (dt: number, ...events: InputEvent[]) => input.pull(events, null, view, { ...visit, dt });
  const left: InputEvent = { kind: 'pointer', id: 1, phase: 'down', type: 'mouse', button: 0, x: 140, y: 200 };
  const leftUp: InputEvent = { ...left, phase: 'up' };
  pull(0, { kind: 'lock', held: true });
  // Held three seconds and let go without moving: a look, not a click.
  pull(0, left);
  for (let frames = 0; frames < 180; frames++) pull(1 / 60);
  assert.equal(pull(1 / 60, leftUp).use, false, 'a press held still');
  assert.equal(pull(0.1, left, leftUp).use, true, 'a click still interacts');
  // The right button pressed and let go under a held left: the left press goes on.
  pull(0, left);
  assert.equal(pull(0, { ...left, button: 2 }).back, true);
  assert.equal(pull(0, { ...leftUp, button: 2 }).use, false, "the other button's release");
  assert.equal(pull(0, leftUp).use, true);
  // A finger can still hold Vessel and turn the view while the mouse is locked.
  input.reset(true);
  pull(0, { kind: 'lock', held: true });
  const { boxes } = paint(input);
  const vessel = boxes[0]!;
  pull(0, finger(5, 'down', vessel.x + vessel.w / 2, vessel.y + vessel.h / 2));
  pull(BOARD_SECONDS / 2);
  assert.equal(paint(input).boxes[3]!.w, vessel.w / 2);
  assert.equal(pull(0, finger(5, 'up', vessel.x + vessel.w / 2, vessel.y + vessel.h / 2)).use, false);
  assert.deepEqual(actions, []);
  pull(0, finger(6, 'down', 500, 200));
  assert.ok(pull(0, finger(6, 'move', 560, 200)).turn > 0, 'a finger turns the view under the lock');
});

test('a 1.25 second hold fires once across frame rates and discards its progress when blocked', () => {
  for (const rate of [4, 30, 60, 120, 144]) {
    const hold = new BoardHold();
    assert.equal(hold.active, false);
    assert.equal(hold.progress, 0);
    hold.begin();
    for (let i = 1; i < Math.ceil(rate * BOARD_SECONDS); i++) {
      hold.begin();
      assert.equal(hold.advance(1 / rate, true), false);
      assert.ok(Math.abs(hold.progress - i / rate / BOARD_SECONDS) < 1e-8);
    }
    assert.equal(hold.advance(1 / rate, true), true);
    assert.equal(hold.advance(2, true), false);
    assert.equal(hold.active, false);
    hold.begin();
    assert.equal(hold.advance(1, true), false);
    assert.equal(hold.advance(1, false), false);
    assert.equal(hold.advance(2, true), false);
    assert.equal(hold.progress, 0);
  }
});

test('N ignores the preceding frame, short taps, repeats, focus loss and concurrent actions', () => {
  const { input, actions, visit } = player();
  const pull = (dt: number, ...events: InputEvent[]) => input.pull(events, null, view, { ...visit, dt });
  const down = key('N');
  const repeat = { ...down, repeat: true };
  pull(3, down);
  pull(1.249);
  pull(0.008, key('n', false));
  pull(2, repeat);
  const interruptions: InputEvent[] = [
    key('e'),
    key('q'),
    key('Escape'),
    key('Meta', false),
    { kind: 'blur' },
    { kind: 'lock', held: false },
  ];
  for (const interrupt of interruptions) {
    pull(0, down);
    pull(1);
    assert.ok(paint(input).boxes.at(-1)!.w > 0);
    pull(0.25, interrupt);
    pull(2, repeat);
    pull(0, key('n', false));
  }
  assert.deepEqual(actions, []);
  pull(0, down);
  pull(0.7, repeat);
  const crossing = pull(0.55, key('w'));
  assert.equal(crossing.z, 0);
  pull(2, repeat);
  pull(0, down);
  pull(2);
  assert.deepEqual(actions, ['board']);
});

test('touch button follows CSS safe insets, consumes taps and rejects drag-outs or interrupted presses', () => {
  const { input, actions, visit } = player();
  const glass = { ...view, safe: [20, 30, 0, 8] as const };
  const pull = (dt: number, ...events: InputEvent[]) => input.pull(events, null, glass, { ...visit, dt });
  const down = finger(1, 'down', 650, 46);
  const up = finger(1, 'up', 650, 46);
  assert.equal(pull(0, down, up).use, false);
  for (const reason of ['cancel', 'lost', 'move'] as const) {
    pull(0, down);
    assert.equal(pull(1.3, { kind: 'pointer', id: 1, phase: reason, x: 740, y: 46, type: 'touch', button: 0 }).turn, 0);
    assert.equal(pull(2, up).use, false);
  }
  assert.deepEqual(actions, []);
  pull(0, down, finger(2, 'down', 40, 250));
  const moving = pull(0.75, finger(2, 'move', 41, 190));
  assert.equal(moving.sprint, true);
  assert.equal(pull(0.5).use, false);
  assert.equal(pull(0.1, up).use, false);
  assert.deepEqual(actions, ['board']);
});

test('holding Y before landing or changing focus cannot board, a new standard pad hold can', () => {
  const { input, actions, visit } = player();
  const pad = controller(true);
  const pull = (dt: number, value: Pad | null) => input.pull([], value, view, { ...visit, dt });
  input.reset(false, pad);
  pull(2, pad);
  pull(0, controller(false));
  pull(0, pad);
  pull(1.2, pad);
  pull(2, null);
  assert.match(paint(input).labels[0]!, /HOLD N/);
  pull(0, pad);
  pull(2, pad);
  pull(0, controller(false));
  pull(0, { ...pad, standard: false });
  pull(2, { ...pad, standard: false });
  pull(0, controller(false));
  assert.deepEqual(actions, []);
  assert.equal(pull(0, pad).padMode, true);
  assert.match(paint(input).labels[0]!, /HOLD Y/);
  pull(1.25, pad);
  pull(2, pad);
  assert.deepEqual(actions, ['board']);
});

test('keyboard, pad and pointer cannot inherit each other’s partial hold or steal its prompt', () => {
  const { input, actions, visit } = player();
  const pad = controller(true);
  const physical = { kind: 'key', code: 'KeyN', key: 'т', down: true, repeat: false } as const;
  const pull = (dt: number, pad: Pad, ...events: InputEvent[]) => input.pull(events, pad, view, { ...visit, dt });
  pull(0, controller(false), physical);
  pull(1.2, pad, finger(1, 'down', 712, 24));
  assert.match(paint(input).labels[0]!, /HOLD N/);
  pull(0.1, pad, { ...physical, down: false });
  pull(2, pad, finger(1, 'up', 712, 24));
  pull(0, controller(false));
  pull(0, pad);
  pull(1, pad, key('n'));
  assert.match(paint(input).labels[0]!, /HOLD Y/);
  pull(1, controller(false));
  pull(1, controller(false), key('n', false));
  assert.deepEqual(actions, []);
  pull(0, pad);
  pull(1.25, pad, key('n'));
  pull(1.25, pad);
  assert.deepEqual(actions, ['board']);
});

test('a missing boarding callback cancels all owners until a fresh press', () => {
  for (const owner of ['key', 'finger', 'pad']) {
    const { input, actions, visit } = player();
    const down = owner === 'finger' ? [finger(1, 'down', 704, 22)] : owner === 'key' ? [key('n')] : [];
    const pad = controller(owner === 'pad');
    const blocked = { ...visit, dt: 0.1 };
    delete blocked.board;
    input.pull(down, pad, view, visit);
    input.pull([], pad, view, { ...visit, dt: 1.2 });
    input.pull([], pad, view, blocked);
    assert.equal(
      paint(input, view, false).labels.some((label) => label.includes('VESSEL')),
      false,
    );
    input.pull([], pad, view, { ...visit, dt: 2 });
    assert.equal(paint(input).boxes[3]!.w, 0);
    assert.deepEqual(actions, []);
  }
});

test('a native mousemove can cancel Vessel without disturbing a second finger on the stick', () => {
  const { input, actions, visit } = player();
  input.reset(true);
  const mouse = { kind: 'pointer', type: 'mouse', id: 2, button: 0, x: 650, y: 25 } as const;
  const thumb = [finger(1, 'down', 30, 260), finger(1, 'move', 30, 190)];
  input.pull([...thumb, { ...mouse, phase: 'down' }], null, view, visit);
  const move = { kind: 'move', x: 701, y: 201, dx: 51, dy: 176 } as const;
  const frame = input.pull([move], null, view, { ...visit, dt: 1.3 });
  assert.equal(frame.sprint, true);
  assert.equal(frame.turn, 0);
  assert.equal(frame.x, 0);
  assert.equal(input.pull([{ ...mouse, phase: 'up' }], null, view, visit).use, false);
  assert.deepEqual(actions, []);
});

test('a mouse on the touch Vessel button must hold to board even at the former exit position', () => {
  const { input, actions, visit } = player();
  input.reset(true);
  const down = { kind: 'pointer', type: 'mouse', id: 2, phase: 'down', button: 0, x: 722, y: 23 } as const;
  assert.equal(input.pull([down, { ...down, phase: 'up' }], null, view, visit).use, false);
  input.reset(true);
  input.pull([down], null, view, visit);
  input.pull([], null, view, { ...visit, dt: BOARD_SECONDS - 0.01 });
  assert.deepEqual(actions, []);
  input.pull([], null, view, { ...visit, dt: 0.01 });
  assert.deepEqual(actions, ['board']);
});

test('Vessel is the only phone button without Pause and rotation cancels a stationary finger', () => {
  const { input, actions, visit } = player();
  const portrait = { width: 960, height: 1620, ratio: 3, safe: [32, 12, 18, 12] as const };
  const landscape = { width: 1620, height: 960, ratio: 3, safe: [4, 18, 12, 32] as const };
  input.reset(true);
  for (const glass of [portrait, landscape]) {
    const { boxes, labels } = paint(input, glass);
    const vessel = boxes[0]!;
    assert.deepEqual(labels, ['HOLD  /  VESSEL']);
    assert.ok(vessel.h >= 44 && vessel.x >= glass.safe[3]);
    assert.equal(vessel.w, 122);
    assert.equal(vessel.x + vessel.w, glass.width / glass.ratio - glass.safe[1] - 12);
    assert.ok(vessel.y >= glass.safe[0] && vessel.y + vessel.h <= input.insets(glass, glass.width / glass.ratio)[0]!);
    input.pull([finger(1, 'down', vessel.x + 2, vessel.y + vessel.h - 1)], null, glass, visit);
    input.pull([], null, glass, { ...visit, dt: 0.625 });
    assert.equal(paint(input, glass).boxes[3]!.w, vessel.w / 2);
    const next = glass === portrait ? landscape : portrait;
    input.pull([], null, next, { ...visit, dt: 1 });
    assert.equal(paint(input, next).boxes[3]!.w, 0);
    input.pull([finger(1, 'up', 0, 0)], null, next, visit);
  }
  assert.deepEqual(actions, []);
});

test('the visible keyboard hint accepts a first touch or mouse hold to board', () => {
  for (const type of ['touch', 'mouse'] as const) {
    const { input, actions, visit } = player();
    const pointer = { kind: 'pointer', id: 23, type, button: 0, x: 719, y: 22 } as const;
    input.pull([{ ...pointer, phase: 'down' }], null, view, visit);
    input.pull([{ ...pointer, phase: 'move' }], null, view, { ...visit, dt: 1.25 });
    assert.deepEqual(actions, ['board']);
    assert.equal(input.pull([{ ...pointer, phase: 'up' }], null, view, visit).use, false);
  }
});

test('Sol Court uses the same vertical inversion and right stick gain as the mission', () => {
  const { input, visit } = player();
  const pad = { ...controller(false), axes: [0, 0, 0.8, 0.8] };
  const first = input.pull([], pad, view, visit);
  const tuned = input.pull([], pad, view, { ...visit, padSens: 0.5, invertY: true });
  assert.ok(first.turn > 0 && first.tilt < 0);
  assert.equal(tuned.turn, first.turn * 0.5);
  assert.equal(tuned.tilt, first.tilt * -0.5);
});

test('a hold is heard from its press, and cut when it is let go early but not when it completes', () => {
  const heard: string[] = [];
  const input = new HomeInput((voice) => heard.push(voice));
  const visit = { time: 65, steady: true, sens: 1, alias: 'Kestrel', skip() {}, mute() {}, board() {} };
  const frame = (events: InputEvent[], dt: number) => input.pull(events, null, view, { ...visit, dt });
  frame([], 0.04);
  paint(input);
  frame([key('n')], 0.04);
  assert.deepEqual(heard, ['court.hold']);
  frame([key('n', false)], 0.04);
  frame([], 0.04);
  assert.deepEqual(heard, ['court.hold', 'holdCut']);
  frame([key('n')], 0.04);
  frame([], BOARD_SECONDS);
  frame([key('n', false)], 0.04);
  assert.deepEqual(heard, ['court.hold', 'holdCut', 'court.hold']);
});

test('SALUTE and WAVE stand clear of the chat button and the compass, and answer only while they are drawn', () => {
  for (const [width, height] of [
    [844, 390],
    [844, 340],
    [812, 325],
    [667, 331],
    [390, 219],
    [1024, 768],
  ] as const) {
    for (const guided of [false, true]) {
      const glass = { width, height, ratio: 1 };
      const { input, visit } = player();
      const { left, top, scale, tapeY, zoom } = courtStrip(glass);
      const chat = Math.max(top + 64 * scale, guided ? belowTracker(glass) : 0);
      const boxes = gestureBoxes(glass, guided);
      input.reset(true);
      const { camera } = courtCommands(glass, true, false);
      for (const box of boxes) {
        assert.ok(box.x + box.w <= camera.x || box.y + box.h <= camera.y, 'clear of View');
        assert.ok(box.w >= 44 && box.h >= 44);
        assert.ok(box.y > chat + 42 || box.x > left + 13 * scale + 75, 'clear of the chat button');
        assert.ok(box.y > tapeY + 55 * zoom, 'under the compass');
        const [over, under] = [122, 54].map((up) => height - up * scale);
        assert.ok(box.y + box.h <= over! || box.y >= under!, 'clear of the move stick');
        assert.ok(box.y < height - 40 && box.x + box.w < width * 0.6, 'on the glass');
      }
      const { x, y, w, h } = boxes[1]!;
      const { board, ...shut } = { ...visit, guided, pause() {} };
      const tap = (over: HomeVisit) => input.pull([finger(4, 'down', x + w / 2, y + h / 2)], null, glass, over).gesture;
      assert.equal(tap({ ...shut, board: board! }), 'wave');
      assert.ok(paint(input, glass).labels.includes('WAVE'));
      assert.equal(tap(shut), undefined);
      assert.ok(!paint(input, glass, false).labels.includes('WAVE'));
    }
  }
});

test('the guided phone layout keeps Wave, View, the tracker and the safe edge separate', () => {
  for (const safe of [
    [0, 18, 0, 32],
    [8, 38, 15, 16],
  ] as const) {
    const glass = { width: 780, height: 438, ratio: 2, safe };
    const tracker = trackerBounds(glass, 390);
    const { camera } = courtCommands(glass, true, false);
    const { input, actions, visit } = player();
    const active = { ...visit, guided: true, pause() {}, toggleView: () => actions.push('view') };
    input.reset(true);
    const wave = gestureBoxes(glass, true)[1]!;
    assert.ok(wave.x + wave.w <= camera.x && wave.y + wave.h <= 219 - safe[2]);
    assert.ok(tracker.y + tracker.h <= camera.y);
    const tap = (x: number, y: number) => input.pull([finger(3, 'down', x, y)], null, glass, active);
    assert.equal(tap(wave.x + wave.w / 2, wave.y + wave.h / 2).gesture, 'wave');
    assert.deepEqual(actions, []);
    assert.equal(tap(camera.x + 22, camera.y + 22).gesture, undefined);
    assert.deepEqual(actions, ['view']);
  }
});

test('frigate interactions use E, pad A, or a right-side tap and never start personal vessel travel', () => {
  for (const mode of ['key', 'pad', 'touch']) {
    const { input, visit, actions } = player();
    const aboard = { ...visit, pause: () => actions.push('pause'), frigate: true };
    const use = input.pull(
      mode === 'key' ? [key('E')] : mode === 'touch' ? [finger(2, 'down', 508, 210), finger(2, 'up', 508, 210)] : [],
      mode === 'pad' ? { ...controller(false), pressed: [true] } : null,
      view,
      aboard,
    );
    assert.equal(use.use, true, mode);
    assert.equal(input.pull([], null, view, aboard).use, false);
    assert.deepEqual(actions, []);
  }
});
