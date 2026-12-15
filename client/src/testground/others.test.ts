import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMBAT_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { Loop } from '../forge/views.ts';
import { type Held, IDLE, armed, combatFrom } from '../rules/combat.ts';
import { readBody, standingAt } from '../rules/walker.ts';
import { otherMove } from './others.ts';

const walker = combatFrom(COMBAT_WASM);
const STILL: Held = { forward: 0, sideways: 0, yaw: 0, run: false, crouch: false, jump: false, arms: IDLE };
const FRAMES: Readonly<Record<string, number>> = { idle: 1, walk: 4, jump: 3, land: 2, blade_idle: 1 };
const frames = (move: string) => FRAMES[move] ?? 0;

test("another player's body shows its pose's own move, rising or falling as its body does, no weapon in hand", () => {
  const leapt = walker.step(armed(standingAt(0, 0, 0, 0)), { ...STILL, jump: true });
  assert.deepEqual(otherMove(leapt, 0, frames, new Loop(), 0), { move: 'jump', frame: 0 });
  let body = leapt;
  while (readBody(body).pose === 'jump') body = walker.step(body, STILL);
  while (readBody(body).pose !== 'land') body = walker.step(body, STILL);
  assert.deepEqual(otherMove(body, 0.06, frames, new Loop(), 0), { move: 'land', frame: 1 }, 'landing by its time');
  const loop = new Loop();
  const walking = walker.step(armed(standingAt(0, 0, 0, 0)), { ...STILL, forward: 1 });
  assert.equal(otherMove(walking, 0, frames, loop, 0).move, 'walk');
  const looped = Array.from({ length: 20 }, () => otherMove(walking, 0, frames, loop, 0.05).frame);
  assert.ok(new Set(looped).size > 1, `and a walk loops on: ${looped.join()}`);
});
