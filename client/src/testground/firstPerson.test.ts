import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEEL } from '../platform/testgroundFeel.ts';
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
import { FIRST_PERSON, readIndex } from '../forge/looks.ts';
import { AIMED_SHOT } from './aim.ts';
import { DRAWN_FRAMES } from './rifle.ts';
import { RIFLE_KICK } from './shotKick.ts';

const AT_REST: FpState = {
  weapon: 'none',
  lower: 0,
  carry: 'stowed',
  running: false,
  stride: 0,
  blade: { striking: null, frame: 0 },
  rifle: { frame: 0, change: null, carried: false, lowered: null, down: 0 },
  aim: { sight: 'iron', frame: null, atSights: false },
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

test('a kick never lifts a cut foot into sight: held back with no room below the screen, free within the room', () => {
  // The rifle at rest as the index gives it: as rendered today, cut at the screen's foot, and with 16 pixels of room.
  const quad = (room: number, lifted: number) => {
    const ready = { cell: [239, 113 + room], frames: 1, root: [-177, -87] };
    const own = readIndex({ moves: { rifle_ready: ready }, layers: {} }).bodies[FIRST_PERSON]?.moves.rifle_ready;
    if (!own) throw new Error('the fragment reads');
    return { x: -own.root[0], y: -lifted - own.root[1], width: own.cell[0], height: own.cell[1] };
  };
  const plain = (pixels: readonly number[]) => pixels.map((each) => each + 0);
  assert.deepEqual(plain(swayed(quad(0, 4), [0, -3], 4)), [0, 4]);
  assert.deepEqual(plain(swayed(quad(0, 0), [0, -3])), [0, 0]);
  assert.deepEqual(plain(swayed(quad(16, 4), [0, -3], 4)), [0, -3]);
  assert.deepEqual(plain(swayed(quad(16, 4), [0, -20], 4)), [0, -12]);
  assert.deepEqual(plain(swayed(quad(16, 20), [0, 0], 20)), [0, 4]);
  // A picture whose foot is drawn above the screen's, not cut, sways and kicks freely.
  assert.deepEqual(swayed({ x: 100, y: 40, width: 60, height: 60 }, [0, -3], 4), [0, -3]);
});

test('a rifle loaded at a run is carried past halfway, and dips most at the swap', () => {
  const carry = new Carry();
  carry.step(0.1, true);
  assert.equal(carry.carried, true);
  assert.equal(carry.dip, 70);
  carry.step(0.1, true);
  assert.equal(carry.dip, 0);
});

test('a shot lifts the rifle and punches it back in whole design pixels, and both spring home', () => {
  const motion = new FpMotion();
  const still = { stride: 0, moving: false, running: false };
  motion.kicked(FEEL);
  motion.step(0, { yaw: 0, pitch: 0 }, still, true);
  assert.equal(motion.rise, RIFLE_KICK.rise);
  assert.deepEqual(motion.punched([0.6, 0.8]), [2, 2]);
  motion.step(0.05, { yaw: 0, pitch: 0 }, still, true);
  assert.ok(Number.isInteger(motion.rise) && motion.rise > 0 && motion.rise < RIFLE_KICK.rise);
  motion.step(1, { yaw: 0, pitch: 0 }, still, true);
  assert.deepEqual([motion.rise, ...motion.punched([0, 1])], [0, 0, 0]);
  const off = new FpMotion();
  off.kicked({ ...FEEL, rise: false, punch: false });
  off.step(0, { yaw: 0, pitch: 0 }, still, true);
  assert.deepEqual([off.rise, ...off.punched([0, 1])], [0, 0, 0]);
});

test('aimed, the rifle rises through its raise to the fitted sight, holds there, and fires its aimed shot', () => {
  const aimed = (aim: Partial<FpState['aim']>, frame = 0) => {
    const state = { weapon: 'rifle', carry: 'held', rifle: { ...AT_REST.rifle, frame } } as const;
    const [picture] = pictures({ ...state, aim: { ...AT_REST.aim, ...aim } });
    return [picture?.move, picture?.frame];
  };
  assert.deepEqual(aimed({ sight: 'reddot', frame: 2 }), ['rifle_aim_in_reddot', 2]);
  assert.deepEqual(aimed({ sight: 'optic', atSights: true }), ['rifle_aim_optic', 0]);
  assert.deepEqual(aimed({ sight: 'optic', atSights: true }, 1), ['rifle_aim_shot_optic', 1]);
  assert.deepEqual(aimed({ sight: 'iron', atSights: true }, 3), ['rifle_aim_shot_iron', 2]);
  assert.deepEqual(aimed({ sight: 'iron', atSights: true }, 5), ['rifle_aim_shot_iron', 0]);
  assert.deepEqual(aimed({ sight: 'iron', atSights: true }, 7), ['rifle_aim_shot_iron', 0]);
  // The hip's six frames each land on one of the aimed shot's three, and clicks kept coming run its shot round.
  assert.equal(AIMED_SHOT.length, DRAWN_FRAMES);
  assert.ok(AIMED_SHOT.every((frame) => frame < 3));
  assert.deepEqual(
    [1, 2, 1, 2].map((frame) => aimed({ sight: 'reddot', atSights: true }, frame)[1]),
    [1, 2, 1, 2],
  );
});

test('at the sights the bob and the sway keep only their steady share', () => {
  const walking = { stride: 0.6, moving: true, running: false };
  const [loose, steady] = [1, 0.25].map((share) => {
    const motion = new FpMotion();
    for (let frame = 0; frame < 20; frame++)
      motion.step(1 / 60, { yaw: frame * 0.02, pitch: 0 }, { ...walking, stride: frame * 0.05 }, false, share);
    return motion;
  });
  assert.ok(loose && steady && Math.abs(loose.drop) > 0 && Math.abs(loose.swayed[0]) > 0);
  assert.ok(Math.abs(steady.drop - loose.drop * 0.25) < 1e-9);
  assert.ok(Math.abs(steady.swayed[0] - loose.swayed[0] * 0.25) < 1e-9);
});

test('lowered, the rifle shows its lowering over the aim and the shot; a reload and a carry at a run come first', () => {
  const rifle = (shown: Partial<FpState['rifle']>, atSights = false) => {
    const aim = { sight: 'iron', frame: null, atSights } as const;
    const picture = pictures({ weapon: 'rifle', carry: 'held', rifle: { ...AT_REST.rifle, ...shown }, aim })[0];
    return [picture?.move, picture?.frame];
  };
  assert.deepEqual(rifle({ lowered: 2 }), ['rifle_lower', 2]);
  assert.deepEqual(rifle({ lowered: 0, frame: 2 }, true), ['rifle_lower', 0]);
  assert.deepEqual(rifle({ lowered: null }, true), ['rifle_aim_iron', 0]);
  assert.equal(rifle({ lowered: 3, change: 4 })[0], 'rifle_reload');
  assert.equal(rifle({ lowered: 3, carried: true })[0], 'rifle_run');
});
