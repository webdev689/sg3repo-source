import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent } from '../platform/input.ts';
import { IDLE } from '../rules/combat.ts';
import { Controls } from './controls.ts';

const key = (code: string, down = true, repeat = false): InputEvent => ({ kind: 'key', code, key: code, down, repeat });
const button = (number: number, down = true): InputEvent => ({ kind: 'button', button: number, down });
const LOCKED: InputEvent = { kind: 'lock', held: true };

test('the moving keys steer about the look, and the run, crouch and jump are held', () => {
  const controls = new Controls(1);
  controls.heard([key('KeyW'), key('KeyD'), key('ShiftLeft'), key('Space')], 0);
  assert.deepEqual(controls.held(), {
    forward: 1,
    sideways: 1,
    yaw: 1,
    run: true,
    crouch: false,
    jump: true,
    arms: IDLE,
  });
  controls.heard([key('KeyW', false), key('KeyS'), key('KeyC')], 0);
  assert.deepEqual(controls.held(), {
    forward: -1,
    sideways: 1,
    yaw: 1,
    run: true,
    crouch: true,
    jump: true,
    arms: IDLE,
  });
});

test('a press counts for the frame it came in, a held key or a repeat never again', () => {
  const controls = new Controls(0);
  controls.heard([key('Digit1')], 0);
  assert.ok(controls.wasPressed('blade'));
  assert.ok(!controls.wasPressed('rifle'));
  controls.heard([key('Digit1', true, true)], 0);
  assert.ok(!controls.wasPressed('blade'));
  assert.ok(controls.isHeld('blade'));
});

test('a click while the pointer is free asks for the lock and does nothing else; locked, it acts', () => {
  const controls = new Controls(0);
  assert.equal(controls.heard([button(0)], 0), true);
  assert.ok(!controls.wasPressed('fire'));
  assert.equal(controls.heard([LOCKED, button(0)], 0), false);
  assert.ok(controls.wasPressed('fire'));
  controls.heard([button(2), button(3)], 0);
  assert.ok(controls.wasPressed('swing') && controls.wasPressed('person'));
});

test('the mouse turns the look only while the pointer is locked, and the look never tips over', () => {
  const controls = new Controls(0);
  controls.heard([{ kind: 'move', x: 0, y: 0, dx: 400, dy: 0 }], 0);
  assert.equal(controls.yaw, 0);
  controls.heard([LOCKED, { kind: 'move', x: 0, y: 0, dx: 400, dy: 10_000 }], 0);
  assert.ok(Math.abs(controls.yaw - 1) < 1e-9);
  assert.equal(controls.pitch, 1.4);
});

test('the turning keys turn the look by the time held, and the wheel counts whole notches', () => {
  const controls = new Controls(0);
  controls.heard([key('ArrowRight')], 0.5);
  assert.ok(Math.abs(controls.yaw - 1) < 1e-9);
  controls.heard([{ kind: 'wheel', dx: 0, dy: 150 }], 0);
  assert.equal(controls.wheelNotches, 1);
  controls.heard([{ kind: 'wheel', dx: 0, dy: 60 }], 0);
  assert.equal(controls.wheelNotches, 1);
  controls.heard([], 0);
  assert.equal(controls.wheelNotches, 0);
});

test('losing the keyboard lets every key go', () => {
  const controls = new Controls(0);
  controls.heard([key('KeyW'), key('ShiftLeft')], 0);
  controls.heard([{ kind: 'blur' }], 0);
  assert.equal(controls.held().forward, 0);
  assert.ok(!controls.isHeld('run'));
});
