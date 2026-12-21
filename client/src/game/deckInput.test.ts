import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deckSection, DECK_SECTIONS } from '../mission/keel/sections.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Platform } from '../platform/platform.ts';
import { freshPrefs } from '../platform/preferences.ts';
import { deckTapped } from './homeRoute.ts';
import type { Shell } from './shell.ts';
import { BladeInput, controls, hear, Interaction } from './controls.ts';
import { fileOf, key, shellAt, VIEW } from './shellForTests.ts';

test('section names follow the deck from the normal spawn to the hangar rail in both directions', () => {
  const z = [-6.15, 0, 10, 20.3];
  assert.deepEqual(z.map(deckSection), DECK_SECTIONS);
  assert.deepEqual(z.reverse().map(deckSection), [...DECK_SECTIONS].reverse());
});

function deck() {
  const actions: string[] = [];
  const shell = {
    initialized: true,
    prefs: freshPrefs(false),
    locked: true,
    run: { step: 'orbit' },
    wrist: { active: false },
    pressed: new Set(),
    keyOf: new Map(),
    interaction: new Interaction(),
    bladeInput: new BladeInput(),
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

test('deck look settings affect only the camera stick, including before boarding', () => {
  const { shell } = deck();
  const pad = { standard: true, buttons: [], pressed: [], axes: [0, -1, 1, 1] };
  const baseline = controls(shell, pad);
  shell.prefs = { ...shell.prefs, padSens: 0.5, invertY: true };
  const changed = controls(shell, pad);
  assert.equal(baseline.turn, 1);
  assert.equal(changed.turn, 0.5);
  assert.equal(changed.tilt, -baseline.tilt * 0.5);
  assert.equal(changed.z, baseline.z);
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

test('Iron Vow keeps secured stock in debrief and ignores Starfarer inputs and stale equipment actions', () => {
  const bank = { credits: 407, alloy: 53, plate: [0, 0, 1, 0, 0], medkit: [1, 0, 0, 0, 0] };
  const field = { credits: 0, alloy: 0, plate: [0, 0, 0, 0, 0], medkit: [0, 0, 0, 0, 0] };
  const profile = fileOf({ save: 'orbit', cleared: true, haul: { bank, field, claims: [57] } });
  const { shell, said } = shellAt('orbit', { profile });
  hear(shell, [key('I'), key('F')], VIEW);
  shell.togglePause('utility');
  assert.equal(shell.route, '');
  assert.deepEqual(shell.take(), {});
  hear(shell, [key('P')], VIEW);
  assert.equal(shell.route, 'paused');
  const message = said.at(-1);
  assert.ok(message?.kind === 'menu' && message.menu?.kind === 'paused');
  assert.equal(message.menu.haul, undefined);
  shell.choose({ kind: 'packAction', action: 'reload' });
  assert.equal(shell.route, 'paused');
  assert.deepEqual(shell.take(), { acts: ['pause'] });
  shell.debrief();
  const end = said.at(-1);
  assert.ok(end?.kind === 'menu' && end.menu?.kind === 'complete');
  assert.deepEqual(end.menu.bank, bank);
});
