import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Profile, Run } from '../run.ts';
import { setFrame, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { panelGun } from '../arms/weaponSlots.ts';
import { weaponState } from './weapon.ts';

const newFile = (): Profile => ({
  version: 3,
  seenVault: false,
  alias: '',
  look: { face: 0, skin: 2, hair: 1, beard: 1, color: 1, headset: 1, outfit: 0 },
  origin: 0,
  path: 0,
  starter: 'Crimson',
  pledge: null,
  planet: 'Raum',
  save: 'survey',
  cleared: false,
});

// Runs, the player's file, and what ChatGPT's `weaponState()` (`paint.js`) gives for them.
const states: [object, object, object][] = [
  [
    { gun: 'Crimson', ammo: { Crimson: 9 }, action: 'fire', act: 0.04, step: 'search' },
    {},
    {
      sprint: true,
      stepPhase: 0.6684507609859605,
      yaw: 0.3,
      gun: 'Crimson',
      ammo: 9,
      hp: 80,
      time: 30,
      action: 'fire',
      age: 0.04,
      walk: 0.6,
      aim: 0,
      steady: false,
      tone: 2,
      stamina: 70,
      lagHp: 90,
      secondary: null,
      secondaryAmmo: 0,
      hurt: 0,
    },
  ],
  [
    {
      gun: 'Gatling',
      ammo: { Crimson: 18, Gatling: 70 },
      action: 'reload',
      act: 1.2,
      step: 'inbound',
      age: 0.8,
      hitKind: 'kill',
      from: 1.2,
    },
    { steel: true, drill: true },
    {
      sprint: true,
      stepPhase: 0.6684507609859605,
      yaw: 0.3,
      gun: 'Gatling',
      ammo: 70,
      hp: 80,
      time: 30,
      action: 'reload',
      age: 1.2,
      walk: 0.6,
      aim: 0,
      steady: false,
      tone: 'Bionic',
      stamina: 70,
      lagHp: 90,
      secondary: 'Crimson',
      secondaryAmmo: 18,
      hurt: 0,
    },
  ],
  [
    { gun: 'Jovian', ammo: { Jovian: 0, Gatling: 12 }, action: 'idle', step: 'siege', hurt: 0.5 },
    { look: { skin: 4 } },
    {
      sprint: true,
      stepPhase: 0.6684507609859605,
      yaw: 0.3,
      gun: 'Jovian',
      ammo: 0,
      hp: 80,
      time: 30,
      action: 'idle',
      age: 0.5,
      walk: 0.6,
      aim: 0,
      steady: false,
      tone: 4,
      stamina: 70,
      lagHp: 90,
      secondary: 'Gatling',
      secondaryAmmo: 12,
      hurt: 0.5,
    },
  ],
  [
    { gun: null, ammo: {}, step: 'wake' },
    {},
    {
      sprint: true,
      stepPhase: 0.6684507609859605,
      yaw: 0.3,
      gun: null,
      ammo: 0,
      hp: 80,
      time: 30,
      action: 'idle',
      age: 0.5,
      walk: 0.6,
      aim: 0,
      steady: false,
      tone: 2,
      stamina: 70,
      lagHp: 90,
      secondary: null,
      secondaryAmmo: 0,
      hurt: 0,
    },
  ],
];

test('the arms are drawn from the run as ChatGPT built it', () => {
  for (const [fields, file, want] of states) {
    const run = {
      step: 'search',
      t: 30,
      age: 2,
      act: 0.5,
      action: 'idle',
      aim: 0,
      shake: 0,
      recoil: 0,
      p: {
        x: 0.4,
        z: -12,
        y: 1.61,
        yaw: 0.3,
        pitch: -0.05,
        hp: 80,
        lag: 90,
        stam: 70,
        vx: 0,
        vz: 0,
        bob: 4.2,
      },
      sprint: true,
      walk: 0.6,
      hitKind: '',
      hurt: 0,
      ...fields,
    } as unknown as Run;
    setFrame({
      run,
      profile: { ...newFile(), ...file },
      prefs: { steady: false },
      screen: REF_SCREEN,
    } as unknown as Frame);
    assert.deepEqual(weaponState(), want, JSON.stringify(fields));
  }
});

test('hands follow the projected lip only during a mantle or climb', () => {
  const to = [21, 1.84, -40] as const;
  const grip = { x: 380, y: 241, depth: 1.2, k: 316 };
  for (const kind of ['ground', 'mantle', 'climb', 'boost']) {
    const run = { p: { motion: { kind, to } }, ammo: {}, gun: 'Crimson' };
    setFrame({
      run,
      profile: newFile(),
      prefs: { steady: true },
      screen: REF_SCREEN,
      g: {
        project(...target: number[]) {
          assert.deepEqual(target, to);
          return grip;
        },
      },
    } as unknown as Frame);
    assert.equal(weaponState().gripPoint, kind === 'climb' || kind === 'mantle' ? grip : undefined);
  }
});

test('the field HUD stays winded during recovery until the sprint latch clears', () => {
  const run = { p: { stam: 12, tired: true }, ammo: {}, gun: 'Crimson' };
  setFrame({ run, profile: newFile(), prefs: { steady: true }, screen: REF_SCREEN } as unknown as Frame);
  assert.equal(weaponState().tired, true);
  run.p.tired = false;
  assert.equal(weaponState().tired, false);
});

test('the ordnance painter receives the world lamp unless steady mode is on', () => {
  const spill = [0, 0.1, 0.2];
  for (const steady of [false, true]) {
    const run = {
      p: { x: 0, y: 1.6, z: 0, pitch: 0, yaw: 0, vx: 0, vz: 0, bob: 0 },
      gun: 'Gatling',
      ammo: { Gatling: 3 },
      heavy: { press: 0 },
    };
    setFrame({ run, prefs: { steady }, profile: newFile(), g: { spill }, screen: REF_SCREEN } as unknown as Frame);
    assert.equal(weaponState().spill, steady ? undefined : spill);
  }
});

test('identical models keep the rounds, sights and finish of the copy in each slot', () => {
  const first = { foundry: 'Dorset', variant: 0, weapon: 'Sentry', mag: 36, rounds: 7, reserve: 60, sight: 1 };
  const second = { ...first, rounds: 30, reserve: 81, sight: 2, skin: 'dusk' };
  for (const [armory, otherArmory] of [
    [first, second],
    [{ ...second, secondaryActive: true }, first],
  ] as const) {
    const run = { p: {}, ammo: { Dorset: armory.rounds }, gun: 'Dorset', armory, otherArmory };
    setFrame({ run, profile: newFile(), prefs: { steady: true }, screen: REF_SCREEN } as unknown as Frame);
    const state = weaponState();
    assert.equal(state.ammo, armory.rounds);
    assert.equal(state.secondaryAmmo, otherArmory.rounds);
    assert.equal(panelGun(state.gun, state.armory)?.fitted, armory);
    assert.equal(panelGun(state.secondary, state.secondaryArmory)?.fitted, otherArmory);
  }
});

test('the stowed row follows the switch order when a support weapon joins a pair', () => {
  const first = { foundry: 'Dorset', rounds: 18 };
  const second = { foundry: 'Jovian', rounds: 4 };
  const selected = { ...second, secondaryActive: true };
  for (const [gun, armory, otherArmory, next, rounds] of [
    ['Dorset', first, second, 'Jovian', 4],
    ['Jovian', selected, first, 'Gatling', 90],
    ['Gatling', selected, first, 'Dorset', 18],
    ['Gatling', first, second, 'Dorset', 18],
  ] as const) {
    const run = { p: {}, gun, armory, otherArmory, ammo: { [armory.foundry]: armory.rounds, Gatling: 90 } };
    setFrame({ run, profile: newFile(), prefs: { steady: true }, screen: REF_SCREEN } as unknown as Frame);
    const state = weaponState();
    assert.equal(state.secondary, next);
    assert.equal(state.secondaryAmmo, rounds);
    assert.equal(state.secondaryArmory?.foundry, next === 'Gatling' ? undefined : next);
  }
});
