import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIRECTIONS } from './blade.ts';
import { BLADE_REST, type FpState, FP_MOVES, fpPictures, FpMotion, strikeMove } from './firstPerson.ts';
import {
  Bob,
  Carry,
  CARRY_FRAMES,
  carryFrameAt,
  DESIGN_HEIGHT,
  lowerDrop,
  RUN_FRAMES,
  runFrameAt,
  Sway,
  swayed,
} from './fpMotion.ts';

const AT_REST: FpState = {
  weapon: 'none',
  lower: 0,
  carry: 'stowed',
  running: false,
  stride: 0,
  blade: { striking: null, frame: 0 },
  rifle: { frame: 0, change: null, carried: false, down: 0 },
  draws: () => true,
};
const pictures = (state: Partial<FpState>) => fpPictures({ ...AT_REST, ...state });

test('empty hands show nothing at rest, and both arms swinging at a run, the left mirrored and never swayed', () => {
  assert.deepEqual(pictures({}), []);
  assert.deepEqual(pictures({ running: false, stride: 3 }), []);
  const arms = pictures({ running: true, stride: 1.25 });
  assert.deepEqual(
    arms.map(({ move, frame, weapon, flip, sways }) => ({ move, frame, weapon, flip, sways })),
    [
      { move: FP_MOVES.run, frame: 2, weapon: null, flip: false, sways: false },
      { move: FP_MOVES.run, frame: 6, weapon: null, flip: true, sways: false },
    ],
  );
});

test('the blade rests low and right of the crosshair, and strikes from its own place in the way it swings', () => {
  const [rest] = pictures({ weapon: 'blade', carry: 'held' });
  assert.deepEqual(rest, {
    move: 'blade_idle',
    frame: 0,
    weapon: 'blade',
    flip: false,
    across: BLADE_REST.right,
    down: BLADE_REST.down,
    sways: true,
  });
  const [strike] = pictures({ weapon: 'blade', carry: 'held', blade: { striking: 'downLeft', frame: 3 } });
  assert.deepEqual(
    { move: strike?.move, frame: strike?.frame, across: strike?.across, down: strike?.down },
    { move: 'blade_over_left', frame: 3, across: 0, down: 0 },
  );
  assert.deepEqual(DIRECTIONS.map(strikeMove), [
    'blade_over',
    'blade_over_left',
    'blade_side',
    'blade_side_back',
    'blade_over_right',
    'blade_thrust',
  ]);
});

test('a weapon drawn rises into sight in the first layer the first person draws for its draw, sinking as it goes', () => {
  const folded = pictures({ weapon: 'blade', carry: 'moving', lower: 0.5 })[0];
  assert.equal(folded?.weapon, 'blade_folded');
  assert.equal(folded?.down, BLADE_REST.down + DESIGN_HEIGHT / 2);
  const unfolded = pictures({ weapon: 'blade', carry: 'moving', lower: 0.5, draws: (layer) => layer === 'blade' });
  assert.equal(unfolded[0]?.weapon, 'blade');
  assert.equal(lowerDrop(0), 0);
  assert.equal(lowerDrop(1), DESIGN_HEIGHT);
  assert.equal(lowerDrop(2), DESIGN_HEIGHT);
});

test('the rifle shows its shot, its reload while the cell changes, and its carry at a run, dipped by its kick', () => {
  const rifle = (shown: Partial<FpState['rifle']>) =>
    pictures({ weapon: 'rifle', carry: 'held', stride: 2.5, rifle: { ...AT_REST.rifle, ...shown } })[0];
  assert.deepEqual(
    { move: rifle({ frame: 3 })?.move, frame: rifle({ frame: 3 })?.frame },
    { move: 'rifle_shot', frame: 3 },
  );
  assert.deepEqual(
    { move: rifle({ change: 4 })?.move, frame: rifle({ change: 4 })?.frame },
    { move: 'rifle_reload', frame: 4 },
  );
  assert.deepEqual(
    { move: rifle({ carried: true })?.move, frame: rifle({ carried: true })?.frame },
    { move: 'rifle_run', frame: carryFrameAt(2.5) },
  );
  assert.equal(rifle({ down: 7 })?.down, 7);
});

test('the running arms and the carried rifle keep time with the stride', () => {
  const stride = 5;
  assert.deepEqual(
    Array.from({ length: RUN_FRAMES }, (_frame, index) => runFrameAt((index * stride) / RUN_FRAMES, false)),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  assert.equal(runFrameAt(0, true), RUN_FRAMES / 2);
  const carried = Array.from({ length: 24 }, (_frame, index) => carryFrameAt((index * stride) / 24));
  assert.ok(carried.every((frame) => frame >= 0 && frame < CARRY_FRAMES));
  assert.equal(new Set(carried).size, CARRY_FRAMES);
});

test('the bob dips with each step, deeper at a run, and eases out when the feet stop', () => {
  const [walking, running] = [new Bob(), new Bob()];
  for (let frame = 0; frame < 60; frame++)
    [walking, running].forEach((bob, index) => bob.step(1 / 60, 0, true, !!index));
  assert.ok(Math.abs(walking.step(0, 1.25, true, false) - 2) < 0.01);
  assert.ok(Math.abs(running.step(0, 1.25, true, true) - 4) < 0.01);
  for (let frame = 0; frame < 120; frame++) walking.step(1 / 60, 1.25, false, false);
  assert.ok(walking.step(0, 1.25, false, false) < 0.01);
});

test('the sway lags the look as it turns, and settles once it stops', () => {
  const sway = new Sway();
  sway.step(1 / 60, { yaw: 0, pitch: 0 }, 0, false, false);
  let [across] = sway.step(1 / 60, { yaw: 0.05, pitch: 0 }, 0, false, false);
  assert.ok(across < 0, 'a turn right swings the weapon left');
  for (let frame = 0; frame < 60; frame++) [across] = sway.step(1 / 60, { yaw: 0.05, pitch: 0 }, 0, false, false);
  assert.ok(Math.abs(across) < 0.01);
  // Cut at the screen's right and foot, a picture sways away from them but never pulls back into sight.
  const cut = { x: 200, y: 100, width: 120, height: 100 };
  assert.deepEqual(
    swayed(cut, [-5, -5]).map((pixels) => pixels + 0),
    [0, 0],
  );
  assert.deepEqual(swayed(cut, [5, 5]), [5, 5]);
});

test('a rifle loaded at a run is carried past halfway, and dips most at the swap', () => {
  const carry = new Carry();
  carry.step(0.1, true);
  assert.equal(carry.carried, true);
  assert.equal(carry.dip, 70);
  carry.step(0.1, true);
  assert.equal(carry.dip, 0);
  const motion = new FpMotion();
  motion.kicked();
  motion.step(0.02, { yaw: 0, pitch: 0 }, { stride: 0, moving: false, running: false }, true);
  assert.ok(motion.rise !== 0, 'a shot kicks');
});
