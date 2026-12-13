import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AIMED_FRAME, blowFrame, type Doing, jumpFrame, shownMove } from './moves.ts';

const STILL: Doing = {
  pose: 'idle',
  progress: 0,
  rising: 0,
  speed: 0,
  landing: 0,
  ready: 'none',
  arming: null,
  act: null,
  blow: null,
  shot: null,
  reload: null,
};
/** The forge's frames for each move it draws: every move named here, but those `missing`. */
const FRAMES: Readonly<Record<string, number>> = {
  idle: 4,
  walk: 8,
  run: 8,
  jump: 3,
  fall: 1,
  land: 2,
  crouch: 2,
  crouch_walk: 8,
  mantle: 6,
  vault: 6,
  blade_idle: 4,
  blade_walk: 8,
  blade_run: 8,
  blade_over: 9,
  blade_side: 9,
  blade_thrust: 9,
  blade_attack: 6,
  blade_draw: 5,
  rifle_ready: 4,
  rifle_walk: 8,
  rifle_run: 8,
  rifle_shot: 6,
  rifle_reload: 10,
  rifle_shot_walk: 6,
};
const frames =
  (missing: readonly string[] = []) =>
  (move: string) =>
    missing.includes(move) ? 0 : (FRAMES[move] ?? 0);
const shown = (doing: Partial<Doing>, missing: readonly string[] = []) =>
  shownMove({ ...STILL, ...doing }, frames(missing));

test('on its feet the figure rests, walks and runs at the pace its feet keep, in its weapon’s own where drawn', () => {
  assert.deepEqual(shown({}), { move: 'idle', frame: null, frameSeconds: 0.25 });
  assert.deepEqual(shown({ pose: 'walk', speed: 4.43 / 2 }), { move: 'walk', frame: null, frameSeconds: 0.5 });
  assert.deepEqual(shown({ pose: 'run', speed: 7.59 }), { move: 'run', frame: null, frameSeconds: 0.125 });
  assert.equal(shown({ ready: 'blade' }).move, 'blade_idle');
  assert.equal(shown({ ready: 'rifle', pose: 'walk', speed: 4 }).move, 'rifle_walk');
  assert.equal(shown({ ready: 'rifle', pose: 'run', speed: 7 }).move, 'rifle_run');
  assert.equal(shown({ ready: 'rifle', pose: 'run', speed: 7 }, ['rifle_run']).move, 'run');
  assert.equal(shown({ ready: 'blade' }, ['blade_idle']).move, 'idle');
});

test('crouched it crouches, and walks crouched', () => {
  assert.equal(shown({ pose: 'crouch' }).move, 'crouch');
  assert.equal(shown({ pose: 'crouch_walk', speed: 2 }).move, 'crouch_walk');
  assert.equal(shown({ pose: 'crouch' }, ['crouch']).move, 'idle');
});

test('over a lip it mantles or vaults by how far through, and in the air it jumps by how fast it rises', () => {
  assert.deepEqual(shown({ pose: 'mantle', progress: 0.5 }), { move: 'mantle', frame: 3, frameSeconds: 0 });
  assert.deepEqual(shown({ pose: 'vault', progress: 1 }), { move: 'vault', frame: 5, frameSeconds: 0 });
  assert.equal(shown({ pose: 'vault', progress: 0.5 }, ['vault']).move, 'idle');
  assert.deepEqual(shown({ pose: 'jump', rising: 4 }), { move: 'jump', frame: 0, frameSeconds: 0 });
  assert.equal(shown({ pose: 'jump', rising: 0.5 }).frame, 1);
  assert.equal(jumpFrame(-3), 2);
  assert.deepEqual(shown({ pose: 'fall', rising: -3 }), { move: 'fall', frame: null, frameSeconds: 0.25 });
  assert.deepEqual(shown({ pose: 'fall', rising: -3 }, ['fall']), { move: 'jump', frame: 2, frameSeconds: 0 });
  assert.deepEqual(shown({ pose: 'land', landing: 0.06 }), { move: 'land', frame: 1, frameSeconds: 0 });
  assert.equal(shown({ pose: 'land' }, ['land']).move, 'idle');
});

test('a move the panel plays comes first, and a draw before the weapon’s own moves', () => {
  const act = { move: 'blade_over', progress: 0.5 };
  assert.deepEqual(shown({ act, pose: 'jump' }), { move: 'blade_over', frame: 4, frameSeconds: 0 });
  const arming = { move: 'blade_draw', progress: 0.4 };
  assert.deepEqual(shown({ arming, ready: 'none' }), { move: 'blade_draw', frame: 2, frameSeconds: 0 });
});

test("the blade's blow is the forge's for its way, by the swing's progress; else a stroke of its attack", () => {
  const blow = (direction: 'down' | 'up' | 'left', progress: number) => ({ direction, progress, lands: 0.4 });
  assert.equal(shown({ ready: 'blade', blow: blow('down', 0) }).move, 'blade_over');
  assert.equal(shown({ ready: 'blade', blow: blow('up', 0) }).move, 'blade_thrust');
  assert.equal(shown({ ready: 'blade', blow: blow('left', 0.4) }).frame, 4);
  assert.equal(blowFrame(0.4, 0.4), 4);
  assert.equal(blowFrame(0, 0.4), 0);
  assert.equal(blowFrame(0.39, 0.4), 3);
  assert.equal(blowFrame(1, 0.4), 8);
  const stroke = shown({ ready: 'blade', blow: blow('down', 0.4) }, ['blade_over']);
  assert.deepEqual(stroke, { move: 'blade_attack', frame: 2, frameSeconds: 0 });
  // Its frames played, a blow struck on the move walks on.
  assert.equal(shown({ ready: 'blade', pose: 'walk', speed: 4, blow: blow('down', 0.7) }).move, 'blade_walk');
  // Only a blade in hand strikes.
  assert.equal(shown({ ready: 'rifle', blow: blow('down', 0.2) }).move, 'rifle_ready');
});

test("the rifle's shot shows the forge's frame for the first person's, its walking twin on the move, then its reload", () => {
  assert.deepEqual(shown({ ready: 'rifle', shot: 1 }), { move: 'rifle_shot', frame: 2, frameSeconds: 0 });
  assert.deepEqual(shown({ ready: 'rifle', shot: 2 }), { move: 'rifle_shot', frame: 3, frameSeconds: 0 });
  assert.deepEqual(shown({ ready: 'rifle', shot: 5 }), { move: 'rifle_shot', frame: 1, frameSeconds: 0 });
  assert.equal(shown({ ready: 'rifle', shot: 1, pose: 'walk', speed: 3 }).move, 'rifle_shot_walk');
  assert.deepEqual(shown({ ready: 'rifle', reload: 0.55 }), { move: 'rifle_reload', frame: 5, frameSeconds: 0 });
});

test('aimed, the figure holds the frame before its shot leaves, walking in its twin, and its shots and reload play', () => {
  assert.deepEqual(shown({ ready: 'rifle', aimed: true }), { move: 'rifle_shot', frame: AIMED_FRAME, frameSeconds: 0 });
  assert.equal(shown({ ready: 'rifle', aimed: true, pose: 'walk', speed: 1 }).move, 'rifle_shot_walk');
  assert.deepEqual(shown({ ready: 'rifle', aimed: true, shot: 1 }).frame, 2);
  assert.equal(shown({ ready: 'rifle', aimed: true, reload: 0.5 }).move, 'rifle_reload');
});
