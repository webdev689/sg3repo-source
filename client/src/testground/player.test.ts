import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type Held, standingAt, walkerFrom } from '../rules/walker.ts';
import { PLACEHOLDER_DRAW_FRAME_SECONDS } from './arms.ts';
import { Controls } from './controls.ts';
import { COURSE } from './course.ts';
import { ACT_FRAME_SECONDS, Player } from './player.ts';

const walker = walkerFrom(
  new WebAssembly.Module(readFileSync(new URL('../../../generated/wasm/walker.wasm', import.meta.url))),
);
walker.setCourse(COURSE);

const FRAMES: Readonly<Record<string, number>> = {
  idle: 1,
  walk: 4,
  run: 4,
  jump: 3,
  fall: 1,
  land: 1,
  mantle: 4,
  blade_idle: 1,
  blade_walk: 4,
  blade_draw: 4,
  blade_holster: 4,
  rifle_ready: 1,
  rifle_draw: 4,
  rifle_holster: 4,
};
const TICK = 1 / 60;
const STILL: Held = { forward: 0, sideways: 0, yaw: 0, run: false, crouch: false, jump: false };
const controls = new Controls(0);
const playerAt = (x: number, y: number) =>
  new Player(walker, standingAt(x, y, 0, 0), (_body, move) => FRAMES[move] ?? 0);

/** Runs `player` on for `seconds` with `held`, a tick a frame, answering every move it showed, in turn. */
function run(player: Player, seconds: number, held: Held = STILL): string[] {
  const shown: string[] = [];
  for (let frame = 0; frame < Math.round(seconds / TICK); frame++) {
    player.step(TICK, 1, held, controls);
    if (shown.at(-1) !== player.move.move) shown.push(player.move.move);
  }
  return shown;
}

test('held forward, the figure walks north at the walker’s pace, and its stride keeps count', () => {
  const player = playerAt(30, 8);
  assert.deepEqual(run(player, 1, { ...STILL, forward: 1 }), ['walk']);
  assert.ok(Math.abs(player.walked.y - (8 - 4.43)) < 0.1, `at ${player.walked.y}`);
  assert.ok(Math.abs(player.stride - 4.43) < 0.1);
  assert.deepEqual(run(player, 0.5), ['idle']);
});

test('at the chest-high block a held jump mantles onto its top, and the land follows', () => {
  const player = playerAt(-1, 0.5);
  const shown: string[] = [];
  let landed: number | null = null;
  for (let frame = 0; frame < 90; frame++) {
    player.step(TICK, 1, { ...STILL, forward: 1, jump: true }, controls);
    if (shown.at(-1) !== player.move.move) shown.push(player.move.move);
    if (player.move.move === 'land' && shown.includes('mantle')) landed ??= player.walked.z;
  }
  assert.equal(shown[0], 'jump');
  assert.ok(shown.indexOf('mantle') > 0 && shown.indexOf('land') > shown.indexOf('mantle'), shown.join());
  assert.equal(landed, 1.4);
});

test('a weapon asked for is drawn over its draw’s frames, and the next one waits for the holster', () => {
  const player = playerAt(30, 8);
  player.asked({ kind: 'arm', weapon: 'blade' });
  const draw = 4 * PLACEHOLDER_DRAW_FRAME_SECONDS;
  assert.deepEqual(run(player, draw + 0.1), ['blade_draw', 'blade_idle']);
  assert.deepEqual(
    player.figure.carried.map(({ weapon, carry }) => [weapon.held, carry]),
    [
      ['blade', 'held'],
      ['rifle', 'stowed'],
    ],
  );
  player.asked({ kind: 'arm', weapon: 'rifle' });
  assert.equal(player.shown.weapon, 'rifle');
  assert.deepEqual(run(player, 2 * draw + 0.1), ['blade_holster', 'rifle_draw', 'rifle_ready']);
});

test('a move the panel plays shows once where the figure stands, at its own pace, then the figure rests', () => {
  const player = playerAt(30, 8);
  player.asked({ kind: 'play', move: 'mantle' });
  const frames: number[] = [];
  for (let frame = 0; frame < Math.round((4 * ACT_FRAME_SECONDS + 0.1) / TICK); frame++) {
    player.step(TICK, 1, STILL, controls);
    if (player.move.move === 'mantle' && frames.at(-1) !== player.move.frame) frames.push(player.move.frame);
  }
  assert.deepEqual(frames, [0, 1, 2, 3]);
  assert.equal(player.move.move, 'idle');
  assert.equal(player.walked.z, 0);
});

test('the panel dresses the figure, each ask changing its own part, and its view', () => {
  const player = playerAt(30, 8);
  player.asked({ kind: 'dress', dress: { helmet: false } });
  player.asked({ kind: 'dress', dress: { body: 'woman' } });
  player.asked({ kind: 'person', first: true });
  assert.deepEqual(player.shown, {
    dress: { body: 'woman', skin: 'skin_mid', outfit: true, helmet: false },
    weapon: 'none',
    firstPerson: true,
  });
  assert.equal(player.figure.helmet, false);
});
