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

/** A figure standing at (x, y), and a frame of it: a tick of the walker with `held` held, the figure moved to the body
 *  it steps to as the room's link predicts it, then everything else a tick on with `keys`, `walled` or not. */
function playerAt(x: number, y: number) {
  let body = standingAt(x, y, 0, 0);
  const player = new Player(body, (_body, move) => FRAMES[move] ?? 0);
  const frame = (held: Held, keys: Controls = controls, walled = false): void => {
    body = walker.step(body, held);
    player.moved(body);
    player.step(TICK, keys, walled);
  };
  return { player, frame };
}

/** Runs a figure on for `seconds` with `held`, a tick a frame, answering every move it showed, in turn. */
function run({ player, frame }: ReturnType<typeof playerAt>, seconds: number, held: Held = STILL): string[] {
  const shown: string[] = [];
  for (let tick = 0; tick < Math.round(seconds / TICK); tick++) {
    frame(held);
    if (shown.at(-1) !== player.move.move) shown.push(player.move.move);
  }
  return shown;
}

test('held forward, the figure walks north at the walker’s pace, and its stride keeps count', () => {
  const figure = playerAt(30, 8);
  const { player } = figure;
  assert.deepEqual(run(figure, 1, { ...STILL, forward: 1 }), ['walk']);
  assert.ok(Math.abs(player.walked.y - (8 - 4.43)) < 0.1, `at ${player.walked.y}`);
  assert.ok(Math.abs(player.stride - 4.43) < 0.1);
  assert.deepEqual(run(figure, 0.5), ['idle']);
});

test('a tick that moved nothing, the same body handed again or none, leaves the figure where it stood', () => {
  const body = walker.step(walker.step(standingAt(30, 8, 0, 0), { ...STILL, forward: 1 }), { ...STILL, forward: 1 });
  const player = new Player(standingAt(30, 8, 0, 0), () => 1);
  player.moved(body);
  const [stride, walked] = [player.stride, player.walked];
  player.moved(body);
  player.moved(null);
  assert.deepEqual([player.stride, player.walked], [stride, walked]);
});

test('at the chest-high block a held jump mantles onto its top, and the land follows', () => {
  const { player, frame } = playerAt(-1, 0.5);
  const shown: string[] = [];
  let landed: number | null = null;
  for (let tick = 0; tick < 90; tick++) {
    frame({ ...STILL, forward: 1, jump: true });
    if (shown.at(-1) !== player.move.move) shown.push(player.move.move);
    if (player.move.move === 'land' && shown.includes('mantle')) landed ??= player.walked.z;
  }
  assert.equal(shown[0], 'jump');
  assert.ok(shown.indexOf('mantle') > 0 && shown.indexOf('land') > shown.indexOf('mantle'), shown.join());
  assert.equal(landed, 1.4);
});

test('a weapon asked for is drawn over its draw’s frames, and the next one waits for the holster', () => {
  const figure = playerAt(30, 8);
  const { player } = figure;
  player.asked({ kind: 'arm', weapon: 'blade' });
  const draw = 4 * PLACEHOLDER_DRAW_FRAME_SECONDS;
  assert.deepEqual(run(figure, draw + 0.1), ['blade_draw', 'blade_idle']);
  assert.deepEqual(
    player.figure.carried.map(({ weapon, carry }) => [weapon.held, carry]),
    [
      ['blade', 'held'],
      ['rifle', 'stowed'],
    ],
  );
  player.asked({ kind: 'arm', weapon: 'rifle' });
  assert.equal(player.shown.weapon, 'rifle');
  assert.deepEqual(run(figure, 2 * draw + 0.1), ['blade_holster', 'rifle_draw', 'rifle_ready']);
});

test('a move the panel plays shows once where the figure stands, at its own pace, then the figure rests', () => {
  const { player, frame } = playerAt(30, 8);
  player.asked({ kind: 'play', move: 'mantle' });
  const frames: number[] = [];
  for (let tick = 0; tick < Math.round((4 * ACT_FRAME_SECONDS + 0.1) / TICK); tick++) {
    frame(STILL);
    if (player.move.move === 'mantle' && frames.at(-1) !== player.move.frame) frames.push(player.move.frame);
  }
  assert.deepEqual(frames, [0, 1, 2, 3]);
  assert.equal(player.move.move, 'idle');
  assert.equal(player.walked.z, 0);
});

test('the panel dresses the figure, each ask changing its own part, and its view', () => {
  const { player } = playerAt(30, 8);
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
  const figure = playerAt(30, 8);
  const { player, frame } = figure;
  frame(STILL, clicking([button(2), button(2, false)]));
  assert.equal(player.shown.weapon, 'blade');
  assert.equal(player.blade.striking, null);
  run(figure, 4 * PLACEHOLDER_DRAW_FRAME_SECONDS + TICK);
  assert.equal(player.blade.striking, 'left');
});

test('held, the rifle fires again only as it is ready; the trigger kicks as a round goes, and aimed it faces ahead', () => {
  const figure = playerAt(30, 8);
  const { player, frame } = figure;
  player.asked({ kind: 'arm', weapon: 'rifle' });
  run(figure, 4 * PLACEHOLDER_DRAW_FRAME_SECONDS + TICK);
  const held = clicking([button(0)]);
  frame(STILL, held);
  assert.ok(player.pulledTrigger);
  held.heard([], TICK);
  const pulls: number[] = [];
  for (let tick = 1; tick <= 60; tick++) {
    frame(STILL, held);
    if (player.pulledTrigger) pulls.push(tick);
  }
  // A round's frames settle five twelfths of a second after it leaves, and the held button fires the next.
  assert.deepEqual(pulls, [25, 50]);
  held.heard([button(0, false), button(2)], TICK);
  for (let tick = 0; tick < 30; tick++) frame(STILL, held);
  assert.ok(player.aim.holding);
  assert.equal(player.facing(1.2), 1.2);
});

test('in first person the rifle tips down in the air and at a wall, off the sights, and a shot brings it back up', () => {
  const figure = playerAt(30, 8);
  const { player } = figure;
  player.firstPerson = true;
  player.asked({ kind: 'arm', weapon: 'rifle' });
  run(figure, 4 * PLACEHOLDER_DRAW_FRAME_SECONDS + TICK);
  const lowered = () => player.firstPersonState(0, false, () => true).rifle.lowered;
  assert.equal(lowered(), null);
  for (let frame = 0; frame < 6; frame++) figure.frame({ ...STILL, jump: true });
  assert.ok(player.walked.pose === 'jump' && player.lowered.weight > 0, player.walked.pose);
  run(figure, 2);
  assert.equal(lowered(), null);
  const held = clicking([button(2)]);
  for (let frame = 0; frame < 30; frame++) figure.frame(STILL, held, true);
  assert.equal(lowered(), 3);
  assert.equal(player.aim.raised, 0);
  held.heard([button(0)], TICK);
  for (let frame = 0; frame < 12; frame++) figure.frame(STILL, held, true);
  assert.ok(player.rifle.firing);
  assert.equal(lowered(), null);
});
