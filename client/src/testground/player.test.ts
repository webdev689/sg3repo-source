import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { type Held, standingAt, walkerFrom } from '../rules/walker.ts';
import { PLACEHOLDER_DRAW_FRAME_SECONDS } from './arms.ts';
import type { InputEvent } from '../platform/input.ts';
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
  player.asked({ kind: 'dress', dress: { skin: 'skin_deep' } });
  player.asked({ kind: 'dress', dress: { hair: 'long' } });
  player.asked({ kind: 'person', first: true });
  assert.deepEqual(player.shown, {
    dress: { body: 'unisex', skin: 'skin_deep', hair: 'long', outfit: 'usc_patrol', helmet: false },
    weapon: 'none',
    firstPerson: true,
    sight: 'iron',
  });
  assert.equal(player.figure.helmet, false);
  assert.equal(player.figure.hair, 'long');
});

const button = (number: number, down = true): InputEvent => ({ kind: 'button', button: number, down });

/** Controls with the pointer locked, `events` heard this frame. */
function clicking(events: readonly InputEvent[], held: Controls = new Controls(0)): Controls {
  held.heard([{ kind: 'lock', held: true }, ...events], 0);
  return held;
}

test('a click with the hands empty draws the last weapon, and a click kept through the draw swings as it arrives', () => {
  const player = playerAt(30, 8);
  player.step(TICK, 1, STILL, clicking([button(2), button(2, false)]));
  assert.equal(player.shown.weapon, 'blade');
  assert.equal(player.blade.striking, null);
  run(player, 4 * PLACEHOLDER_DRAW_FRAME_SECONDS + TICK);
  assert.equal(player.blade.striking, 'left');
});

test('held, the rifle fires again only as it is ready; the trigger kicks as a round goes, and aimed it faces ahead', () => {
  const player = playerAt(30, 8);
  player.asked({ kind: 'arm', weapon: 'rifle' });
  run(player, 4 * PLACEHOLDER_DRAW_FRAME_SECONDS + TICK);
  const held = clicking([button(0)]);
  player.step(TICK, 1, STILL, held);
  assert.ok(player.pulledTrigger);
  held.heard([], TICK);
  const pulls: number[] = [];
  for (let frame = 1; frame <= 60; frame++) {
    player.step(TICK, 1, STILL, held);
    if (player.pulledTrigger) pulls.push(frame);
  }
  // A round's frames settle five twelfths of a second after it leaves, and the held button fires the next.
  assert.deepEqual(pulls, [25, 50]);
  held.heard([button(0, false), button(2)], TICK);
  for (let frame = 0; frame < 30; frame++) player.step(TICK, 1, STILL, held);
  assert.ok(player.aim.holding);
  assert.equal(player.facing(1.2), 1.2);
});

test('in first person the rifle tips down in the air and at a wall, off the sights, and a shot brings it back up', () => {
  const player = playerAt(30, 8);
  player.firstPerson = true;
  player.asked({ kind: 'arm', weapon: 'rifle' });
  run(player, 4 * PLACEHOLDER_DRAW_FRAME_SECONDS + TICK);
  const lowered = () => player.firstPersonState(0, false, () => true).rifle.lowered;
  assert.equal(lowered(), null);
  for (let frame = 0; frame < 6; frame++) player.step(TICK, 1, { ...STILL, jump: true }, controls);
  assert.ok(player.walked.pose === 'jump' && player.lowered.weight > 0, player.walked.pose);
  run(player, 2);
  assert.equal(lowered(), null);
  const held = clicking([button(2)]);
  for (let frame = 0; frame < 30; frame++) player.step(TICK, 1, STILL, held, true);
  assert.equal(lowered(), 3);
  assert.equal(player.aim.raised, 0);
  held.heard([button(0)], TICK);
  for (let frame = 0; frame < 12; frame++) player.step(TICK, 1, STILL, held, true);
  assert.ok(player.rifle.firing);
  assert.equal(lowered(), null);
});
