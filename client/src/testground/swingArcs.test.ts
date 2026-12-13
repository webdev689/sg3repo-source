import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bladeCourse, drawnWay, smearOf, SwingArcs } from './swingArcs.ts';
import { faded, layStreak } from './swingArc.ts';

const FEET = [0, 0, 0] as const;
const EYE = [0, 4, 1.6] as const;
const LOOK = { brightness: 1, trail: 1 };

test('an arc goes the way its figure is drawn swinging: the overhead, the thrust, else the side cut', () => {
  assert.deepEqual(
    ['down', 'up', 'left', 'right', 'downLeft'].map((way) => drawnWay(way as 'left')),
    ['down', 'up', 'left', 'left', 'left'],
  );
  const cut = bladeCourse('left', false, 0);
  assert.ok(!cut.thrust && bladeCourse('up', false, 0).thrust);
  // The side cut's tip: three quarters of the reach past the body (1.98 - 0.1).
  assert.ok(Math.abs(cut.tip - 1.88 * 0.75) < 1e-9);
  assert.ok(Math.abs(cut.strike - 0.3) < 1e-9 && Math.abs(cut.to - 0.3 * 1.55) < 1e-9);
});

test('each swing begins its own arc, and a swing begun over another stops the first where it was', () => {
  const arcs = new SwingArcs();
  arcs.seen(1 / 60, { count: 1, direction: 'left', elapsed: 0.28 }, FEET, false, 0);
  assert.equal(arcs.count, 1);
  assert.ok(arcs.mesh(EYE, LOOK).length > 0);
  arcs.seen(1 / 60, { count: 2, direction: 'down', elapsed: 0 }, FEET, false, 0);
  assert.equal(arcs.count, 2);
  for (let frame = 0; frame < 120; frame += 1) arcs.seen(1 / 60, null, FEET, false, 0);
  arcs.mesh(EYE, LOOK);
  assert.equal(arcs.count, 0, 'faded and let go');
});

test('a stopped streak lays no glint past where it stopped, and fades from there', () => {
  const course = bladeCourse('left', false, 0);
  const whole: number[] = [];
  const stopped: number[] = [];
  layStreak(whole, EYE, course, FEET, 0.34, LOOK);
  layStreak(stopped, EYE, course, FEET, 0.34, LOOK, 0.31);
  assert.ok(stopped.length < whole.length);
  assert.ok(!faded(course, 0.5, LOOK) && faded(course, 0.5, LOOK, 0.31));
});

test('an arc keeps the mirror it began with, and nothing is laid at no brightness', () => {
  const arcs = new SwingArcs();
  arcs.seen(0, { count: 1, direction: 'left', elapsed: 0.32 }, FEET, true, 0);
  const mirrored = Array.from(arcs.mesh(EYE, LOOK));
  arcs.seen(0, { count: 1, direction: 'left', elapsed: 0.32 }, FEET, false, 0);
  assert.deepEqual(Array.from(arcs.mesh(EYE, LOOK)), mirrored);
  assert.equal(arcs.mesh(EYE, { brightness: 0, trail: 1 }).length, 0);
  assert.equal(arcs.count, 1);
});

test('a blade crossing the view smears its figure back against its way for the strike’s first two frames', () => {
  const cut = bladeCourse('left', false, 0);
  // Seen from behind, the eye's right is east; the side cut's blade travels across it.
  const across = cut.travel[0];
  assert.ok(Math.abs(across) >= 0.35, String(across));
  assert.equal(smearOf(cut, cut.strike, [1, 0]), -Math.sign(across) * 4);
  assert.equal(smearOf(cut, cut.strike + 1 / 60, [1, 0]), -Math.sign(across) * 4);
  assert.equal(smearOf(cut, cut.strike + 0.04, [1, 0]), null, 'two frames only');
  assert.equal(smearOf(cut, cut.strike - 0.01, [1, 0]), null, 'not before the strike');
  // Seen from the side, the same blade comes at or goes from the eye: no smear over the head.
  assert.equal(smearOf(cut, cut.strike, [0, 1]), null);
});
