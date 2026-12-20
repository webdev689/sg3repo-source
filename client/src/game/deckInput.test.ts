import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deckSection, DECK_SECTIONS } from '../mission/keel/sections.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Platform } from '../platform/platform.ts';
import { deckTapped } from './homeRoute.ts';
import type { Shell } from './shell.ts';
import { controls, hear, Interaction } from './controls.ts';

test('section names follow the deck from the normal spawn to the hangar rail in both directions', () => {
  const z = [-6.15, 0, 10, 20.3];
  assert.deepEqual(z.map(deckSection), DECK_SECTIONS);
  assert.deepEqual(z.reverse().map(deckSection), [...DECK_SECTIONS].reverse());
});

function deck() {
  const actions: string[] = [];
  const shell = {
    initialized: true,
    locked: true,
    run: { step: 'orbit' },
    wrist: { active: false },
    pressed: new Set(),
    keyOf: new Map(),
    interaction: new Interaction(),
    bindings: [],
    playable: () => true,
    action: (key: string) => actions.push(key),
    togglePause: () => actions.push('pause'),
    resetInput(this: Shell) {
      this.pressed.clear();
      this.interaction.clear();
    },
  } as unknown as Shell;
  return { shell, actions };
}

test('the deck consumes only events through E and still hears the pointer unlock', () => {
  const { shell, actions } = deck();
  const keys = ['E', 'Escape', 'W'].map((key): InputEvent => ({
    kind: 'key',
    code: '',
    key,
    down: true,
    repeat: false,
  }));
  hear(shell, [...keys, { kind: 'lock', held: false }], { width: 960, height: 540, ratio: 1 }, () =>
    actions.includes('e'),
  );
  assert.deepEqual(actions, ['e']);
  assert.equal(shell.locked, false);
  assert.equal(shell.pressed.size, 0);
});

test('A and Start together transfer once and leave neither pause nor stick input on the deck', () => {
  const { shell, actions } = deck();
  const pad = {
    standard: true,
    buttons: [],
    pressed: Array.from({ length: 16 }, (_value, i) => i === 0 || i === 9),
    axes: [0, -1, 0, 0],
  };
  assert.equal(controls(shell, pad).z, 0);
  controls(shell, pad);
  assert.deepEqual(actions, ['e']);
});

test('the mobile deck target stays inside the safe area and clears the pause hit circle', () => {
  const screen = { width: 768, height: 432, safe: [12, 24, 0, 0] as const };
  const platform = { view: { width: 1280, height: 720, ratio: 2 } } as Platform;
  const tap = (x: number, y: number) =>
    deckTapped(screen, platform, { kind: 'pointer', phase: 'down', id: 1, button: 0, type: 'touch', x, y });
  assert.equal(tap(576, 11), false);
  assert.equal(tap(576, 12.5), true);
  assert.equal(tap(576, 56.5), true);
  assert.equal(tap(576, 57.5), false);
  assert.equal(tap(620, 32), false);
});
