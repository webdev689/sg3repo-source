import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import { BOARD_SECONDS } from './boardHold.ts';
import { courtCommands } from './courtControls.ts';
import { promptBounds } from './courtHud.ts';
import { courtLayout, destinations, routeOrder, type Box } from './courtDirectory.ts';
import { HomeInput, type HomeFrame, type HomeVisit } from './homeInput.ts';

const desktop: View = { width: 1536, height: 864, ratio: 1 };
function visit(view = desktop) {
  const input = new HomeInput();
  const actions: string[] = [];
  const city: HomeVisit = {
    time: 65,
    dt: 1 / 60,
    steady: true,
    sens: 1,
    alias: 'Kestrel',
    skip: () => actions.push('skip'),
    mute: () => actions.push('mute'),
    pause: () => actions.push('pause'),
    toggleView: () => actions.push('view'),
    board: () => actions.push('board'),
  };
  const frame = (events: InputEvent[] = [], pad: Pad | null = null, dt = city.dt) =>
    input.pull(events, pad, view, { ...city, dt });
  return { input, frame, actions };
}

function key(key: string, repeat = false): InputEvent {
  return { kind: 'key', key, code: key.length === 1 ? 'Key' + key.toUpperCase() : key, down: true, repeat };
}
function pointer(box: Box, phase: 'down' | 'up' | 'cancel', type = 'touch'): InputEvent {
  return { kind: 'pointer', type, phase, x: box.x + box.w / 2, y: box.y + box.h / 2, id: 1, button: 0 };
}
function contained({ x, z, turn, tilt, sprint, use, back, lock }: HomeFrame) {
  assert.deepEqual([x, z, turn, tilt, sprint, use, back, lock], [0, 0, 0, 0, false, false, false, false]);
}

test('Tab focuses the current destination, arrows wrap within columns and selecting it again clears the route', () => {
  const { frame, actions } = visit();
  assert.equal(frame([key('Tab')]).city?.cursor, 0);
  assert.equal(frame([key('Tab', true)]).city?.cursor, 0);
  assert.equal(frame([key('ArrowUp')]).city?.cursor, 4);
  assert.equal(frame([key('ArrowRight')]).city?.cursor, 9);
  const picked = frame([key('Enter')]);
  contained(picked);
  assert.deepEqual(picked.city, { view: desktop, cursor: -1, target: 9 }); // Unionmaster.
  assert.equal(frame([key('Tab')]).city?.cursor, 9);
  assert.equal(frame([key('e')]).city?.target, -1);
  assert.deepEqual(actions, []);
});

test('the square and four faction counters have distinct columns, and every row can cross to the other side', () => {
  const { list } = courtLayout(desktop);
  assert.equal(destinations.length, 10);
  assert.deepEqual(routeOrder.map((target) => destinations[target]!.title).slice(0, 4), [
    'Sol Memorial',
    'Central square',
    'North lookout',
    'Watch Mess',
  ]);
  assert.deepEqual(
    list.map(({ target }) => target).sort((a, b) => a - b),
    Array.from({ length: 10 }, (_unused, i) => i),
  );
  assert.ok(Math.abs(list[4]!.y + list[4]!.h - (list[9]!.y + list[9]!.h)) < 1e-6);
  for (const [i, entry] of list.entries()) {
    const { frame } = visit();
    frame([key('Tab')]);
    frame([{ kind: 'move', x: entry.x + 1, y: entry.y + 1, dx: 0, dy: 0 }]);
    const crossed = frame([key('d')]).city!.cursor;
    const other = list[crossed]!;
    assert.notEqual(entry.x, other.x);
    const mid = entry.y + entry.h / 2;
    assert.ok(mid >= other.y - 1e-6 && mid <= other.y + other.h + 1e-6, i.toString());
    assert.equal(frame([key('Enter')]).city!.target, other.target);
  }
});

test('Escape cancels only directions, P pauses once and neither loses the tracked destination', () => {
  const { input, frame, actions } = visit();
  frame([key('Tab')]);
  const target = frame([key('Enter')]).city?.target;
  assert.equal(target, 6);
  for (const cancel of [key('Escape'), key('Tab'), { kind: 'blur' } as const]) {
    frame([key('Tab')]);
    frame([key('s')]);
    const result = frame([cancel, key('e')]);
    contained(result);
    assert.equal(result.city?.cursor, -1);
    assert.equal(result.city?.target, target);
  }
  assert.deepEqual(actions, []);
  frame([key('Tab')]);
  const paused = frame([key('p'), key('e')]);
  contained(paused);
  assert.equal(paused.city?.cursor, -1);
  assert.equal(paused.city?.target, target);
  assert.deepEqual(actions, ['pause']);
  frame([key('Escape')]);
  assert.deepEqual(actions, ['pause', 'pause']);
  input.clearGuide();
  assert.equal(frame().city?.target, -1);
});

test('the location plate captures the click before look, boarding or an interaction', () => {
  const { frame, actions } = visit();
  const { plate, list } = courtLayout(desktop);
  frame([key('n'), key('w'), key('Shift')]);
  frame([], null, BOARD_SECONDS - 0.01);
  const opening = frame([pointer(plate, 'down', 'mouse'), key('e')], null, 0.02);
  assert.equal(opening.city?.cursor, 0);
  const row = list[6]!;
  const hovering = frame([
    pointer(plate, 'up', 'mouse'),
    { kind: 'move', x: row.x + 2, y: row.y + 2, dx: 37, dy: 40 },
    key('n'),
  ]);
  assert.equal(hovering.city?.cursor, 6);
  const holding = frame([pointer(row, 'down', 'mouse')], null, BOARD_SECONDS);
  const closing = frame([pointer(row, 'up', 'mouse'), key('w'), key('e')]);
  assert.equal(closing.city?.target, row.target);
  for (const result of [opening, hovering, holding, closing]) contained(result);
  const { z, sprint, ...after } = frame([], null, BOARD_SECONDS);
  assert.deepEqual([z, sprint], [1, true], 'W and Shift are down still');
  contained({ ...after, z: 0, sprint: false });
  assert.deepEqual(actions, []);
  assert.equal(frame([key('e')]).use, true);
  frame([key('n')]);
  frame([], null, BOARD_SECONDS);
  assert.deepEqual(actions, ['board']);
});

test('the plate, Close and every destination use safe CSS bounds on a phone, tablet and ultrawide display', () => {
  for (const view of [
    { width: 1620, height: 960, ratio: 3, safe: [4, 18, 12, 32] as const },
    { width: 2048, height: 1536, ratio: 2, safe: [25, 8, 18, 12] },
    { width: 3440, height: 1440, ratio: 1, safe: [0, 0, 0, 0] },
  ] as const) {
    const { frame, actions, input } = visit(view);
    input.reset(true);
    const [top, right, bottom, left] = view.safe;
    const { box, list, plate, close } = courtLayout(view);
    for (const b of [plate, close, box, ...list]) {
      assert.ok(b.x >= left && b.x + b.w <= view.width / view.ratio - right);
      assert.ok(b.y >= top && b.y + b.h <= view.height / view.ratio - bottom);
    }
    const tap = (b: Box) => frame([pointer(b, 'down'), pointer(b, 'up')]);
    assert.equal(tap(plate).city?.cursor, 0);
    assert.equal(frame([pointer(list[0]!, 'down'), pointer(list[1]!, 'up')]).city?.target, -1);
    assert.equal(frame([pointer(list[0]!, 'down'), pointer(list[0]!, 'cancel')]).city?.target, -1);
    assert.equal(tap(close).city?.cursor, -1);
    for (const row of list) {
      contained(tap(plate));
      const chosen = tap(row);
      contained(chosen);
      assert.equal(chosen.touch, true);
      assert.equal(chosen.city?.cursor, -1);
      assert.equal(chosen.city?.target, row.target);
    }
    assert.deepEqual(actions, []);
  }
});

test('city command cells take a press without sending it to the vendor, camera or vessel', () => {
  for (const view of [
    { width: 1620, height: 960, ratio: 3, safe: [4, 18, 12, 32] as const },
    { width: 2048, height: 1536, ratio: 2, safe: [25, 8, 18, 12] },
    { width: 1920, height: 1080, ratio: 1, safe: [0, 0, 0, 0] },
    { width: 3440, height: 1440, ratio: 1, safe: [0, 0, 0, 0] },
  ] as const) {
    const width = view.width / view.ratio;
    const prompt = promptBounds({ view, cursor: -1, target: 8 }, width);
    for (const type of ['mouse', 'touch', 'pad'] as const) {
      const { frame, actions, input } = visit(view);
      input.reset(type === 'touch');
      const { camera, directory, pause } = courtCommands(view, type === 'touch', type === 'pad');
      assert.ok(prompt.x + prompt.w <= camera.x || prompt.y + prompt.h <= camera.y);
      assert.ok(camera.x >= view.safe[3] && camera.h >= 44 && camera.w >= 44);
      assert.ok(Math.abs(camera.x + camera.w - directory.x) < 0.01);
      if (type === 'pad') continue;
      const press = (box: Box) => frame([pointer(box, 'down', type), pointer(box, 'up', type)]);
      contained(press(camera));
      assert.deepEqual(actions.splice(0), ['view']);
      const opened = press(directory);
      contained(opened);
      assert.equal(opened.city?.cursor, 0);
      contained(press(courtLayout(view).close));
      assert.deepEqual(actions, []);
      const paused = press(pause);
      assert.ok(!paused.lock && !paused.use);
      assert.deepEqual(actions, ['pause']);
    }
  }
});

test('the camera switches on fresh presses while walking, never through the directory or Pause', () => {
  const { frame, actions } = visit();
  const pressed = Array<boolean>(12).fill(false);
  pressed[11] = true;
  const stick = { standard: true, pressed, buttons: [], axes: [] };
  contained(frame([key('V')]));
  contained(frame([key('v', true)]));
  contained(frame([], stick));
  contained(frame([], stick));
  assert.deepEqual(actions.splice(0), ['view', 'view']);
  contained(frame([key('Tab')]));
  contained(frame([key('v')], stick));
  contained(frame([key('Tab')], stick));
  contained(frame([], stick));
  contained(frame([key('P'), key('v')]));
  assert.deepEqual(actions, ['pause']);
});

test('View and D-pad use press edges, A selects without interacting and a held Y cannot board', () => {
  const { frame, actions } = visit();
  function pad(...buttons: number[]) {
    const pressed = Array.from({ length: 16 }, (_value, i) => buttons.includes(i));
    const result = frame(
      [],
      { standard: true, pressed, buttons: pressed.map(Number), axes: [-1, 1, 1, -1] },
      BOARD_SECONDS,
    );
    contained(result);
    assert.equal(result.padMode, true);
    return result.city;
  }
  assert.equal(pad(8, 3)?.cursor, 0);
  assert.equal(pad(8, 3)?.cursor, 0);
  assert.equal(pad(13, 3)?.cursor, 1);
  assert.equal(pad(13, 3)?.cursor, 1);
  assert.equal(pad(15, 3)?.cursor, 6);
  assert.equal(pad(0, 3)?.target, 1);
  assert.equal(pad(8, 3)?.cursor, 6);
  assert.equal(pad(1, 3)?.cursor, -1);
  const held = { standard: true, pressed: [false, false, false, true], buttons: [0, 0, 0, 1], axes: [] };
  frame([], held, BOARD_SECONDS);
  frame([], held, BOARD_SECONDS);
  assert.equal(pad(8, 3)?.cursor, 6);
  assert.equal(pad(9, 3)?.cursor, -1);
  assert.deepEqual(actions, ['pause']);
});

test('Small landscape displays keep full-size targets and move focus between the visible columns', () => {
  const view = { width: 1620, height: 960, ratio: 3, safe: [4, 18, 12, 32] as const };
  const layout = courtLayout(view);
  for (const box of [...layout.list, layout.close]) {
    assert.ok(box.h >= 44 && box.w >= 44);
    for (const other of layout.list) {
      if (other === box) continue;
      assert.ok(
        other.x + other.w <= box.x + 0.01 ||
          other.y + other.h <= box.y + 0.01 ||
          box.x + box.w <= other.x + 0.01 ||
          box.y + box.h <= other.y + 0.01,
      );
    }
  }
  const { frame } = visit(view);
  const first = frame([key('Tab')]).city!.cursor;
  const second = frame([key('ArrowRight')]).city!.cursor;
  const third = frame([key('ArrowRight')]).city!.cursor;
  assert.ok(layout.list[first]!.x < layout.list[second]!.x && layout.list[second]!.x < layout.list[third]!.x);
  const back = frame([key('ArrowLeft')]).city!.cursor;
  assert.equal(layout.list[back]!.x, layout.list[second]!.x);
  const centre = layout.list[third]!.y + layout.list[third]!.h / 2;
  assert.ok(Math.abs(layout.list[back]!.y + layout.list[back]!.h / 2 - centre) <= layout.list[back]!.h / 2 + 0.001);
  assert.equal(frame([key('Enter')]).city!.target, routeOrder[back]);
});
