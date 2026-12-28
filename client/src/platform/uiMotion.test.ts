import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UI_ENTER, UI_EXIT, uiEnvelope, UiMotion, uiPaint } from './uiMotion.ts';

function surface() {
  const stack: number[] = [];
  const moves: number[][] = [];
  const inks: number[] = [];
  const pen = {
    globalAlpha: 1,
    save() {
      stack.push(this.globalAlpha);
    },
    restore() {
      this.globalAlpha = stack.pop()!;
    },
    translate(x: number, y: number) {
      moves.push([x, y]);
    },
  };
  const mark = () => inks.push(pen.globalAlpha);
  return { pen, moves, inks, mark };
}

test('the same controls settle in the same time regardless of frame rate and refresh their data in place', () => {
  for (const fps of [30, 60, 120]) {
    const motion = new UiMotion();
    const { pen, inks, mark } = surface();
    const ticks = Math.ceil(UI_ENTER * fps);
    for (let frame = 0; frame <= ticks; frame++) {
      motion.begin(frame / fps, false);
      motion.draw(pen, 'panel', mark);
      motion.end();
      assert.equal(inks[frame], uiEnvelope(frame / fps, Infinity, false));
    }
    assert.equal(inks[ticks], 1);
    assert.ok(inks[0]! > 0);
    const next = () => inks.push(-pen.globalAlpha);
    motion.begin(1, false);
    motion.draw(pen, 'panel', next);
    motion.end();
    assert.equal(inks.pop(), -1);
    motion.begin(1 + UI_EXIT / 2, false);
    motion.end();
    const ghost = inks.pop()!;
    assert.ok(ghost > -1 && ghost < 0);
    motion.begin(1.2, false);
    motion.end();
    assert.equal(inks.length, ticks + 1);
  }
});

test('an explicit exit draws once, then reverses from the displayed opacity without leaving a second copy', () => {
  const motion = new UiMotion();
  const { pen, inks, mark } = surface();
  motion.begin(0, false);
  motion.draw(pen, 'list', mark);
  motion.end();
  motion.begin(0.05, false);
  motion.draw(pen, 'list', mark);
  motion.end();
  motion.begin(0.07, false);
  motion.draw(pen, 'list', null);
  motion.end();
  motion.begin(0.08, false);
  motion.draw(pen, 'list', mark);
  motion.end();
  assert.equal(inks.length, 4);
  assert.ok(inks[2]! < inks[1]!);
  assert.equal(inks[2], inks[3]);
});

test('reduced motion, replacement by an alert and a clock reset leave no retired controls behind', () => {
  const motion = new UiMotion();
  const { pen, inks, moves, mark } = surface();
  motion.begin(1, true);
  motion.draw(pen, 'list', mark, 4);
  motion.end();
  motion.begin(1.01, false);
  motion.draw(pen, 'list', mark, 4);
  motion.end();
  motion.begin(1.02, true);
  motion.end();
  assert.deepEqual(moves, []);
  assert.deepEqual(inks, [1, 1]);
  motion.begin(2, false);
  motion.draw(pen, 'incident', mark);
  motion.end();
  motion.begin(2.01, false);
  motion.forget('incident');
  motion.end();
  motion.begin(2.02, false);
  motion.draw(pen, 'incident', mark);
  motion.end();
  motion.begin(0, false);
  motion.end();
  assert.equal(inks.length, 4);
  assert.equal(uiEnvelope(0, 0.001, true), 1);
  assert.equal(uiEnvelope(0, 0, true), 0);
  assert.equal(uiEnvelope(-1, 0.2, false), 0);
});

test('the overlay respects parent opacity, integer grid, error recovery and a zero-opacity cut', () => {
  const { pen, moves, inks, mark } = surface();
  pen.globalAlpha = 0.5;
  uiPaint(pen, 0, mark);
  uiPaint(pen, 0.5, mark, 5, -4);
  assert.deepEqual(inks, [0.25]);
  assert.deepEqual(moves, [[-2, 3]]);
  assert.throws(() =>
    uiPaint(pen, 0.1, () => {
      throw new Error('draw failed');
    }),
  );
  assert.equal(pen.globalAlpha, 0.5);
});

test('an independently fading caption does not flash back on as its panel retires', () => {
  const motion = new UiMotion();
  const { pen, inks, mark } = surface();
  motion.begin(0, false);
  motion.draw(pen, 'message', mark);
  motion.end();
  motion.begin(0.3, false);
  uiPaint(pen, 0.1, () => motion.draw(pen, 'message', mark));
  motion.end();
  motion.begin(0.31, false);
  motion.end();
  assert.equal(inks[1], 0.1);
  assert.ok(inks[2]! > 0 && inks[2]! < inks[1]);
  assert.equal(pen.globalAlpha, 1);
});

test('markers fade at the live projection and discard state as soon as the line of sight is lost', () => {
  const motion = new UiMotion();
  function draw(t: number, showing: boolean | null, room?: number, steady = false) {
    motion.begin(t, steady);
    const opacity = showing === null ? 0 : motion.marker('unit', showing, room);
    motion.end();
    return opacity;
  }
  assert.equal(draw(0, true), 0.25);
  assert.equal(draw(0.2, true), 1);
  assert.equal(draw(0.21, true, 6), 0.5);
  const leaving = draw(0.25, false);
  assert.ok(leaving > 0 && leaving < 1);
  assert.equal(draw(0.26, true), leaving);
  draw(0.27, null);
  assert.equal(draw(0.28, true), 0.25);
  assert.equal(draw(0.29, true, 1, true), 1);
  assert.equal(draw(0.3, false, 1, true), 0);
});

test('a marker already dimmed at the edge cannot brighten during its exit', () => {
  const motion = new UiMotion();
  const project = (seconds: number, visible: boolean, room: number) => {
    motion.begin(seconds, false);
    const ink = motion.marker('pod', visible, room);
    motion.end();
    return ink;
  };
  project(1, true, 80);
  const edge = project(1.2, true, 1);
  const passing = project(1.21, false, 20);
  assert.ok(passing > 0 && passing < edge);
  const nearlyGone = project(1.22, false, 0.1);
  assert.ok(project(1.23, false, 40) <= nearlyGone);
  assert.equal(project(1.34, false, 60), 0);
});

test('a tap after a long gap starts a fresh entrance instead of staying almost invisible', () => {
  const motion = new UiMotion();
  const { pen, inks, mark } = surface();
  const draw = (t: number, open: boolean) => {
    motion.begin(t, false);
    if (open) motion.draw(pen, 'list', mark);
    motion.end();
    return inks.at(-1)!;
  };
  const initial = draw(0, true);
  assert.equal(draw(0.2, true), 1);
  assert.ok(draw(0.31, false) < 0.01);
  assert.equal(draw(2, true), initial);
});
