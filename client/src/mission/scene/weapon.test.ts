import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Profile, Run } from '../run.ts';
import { setFrame, setOutsideView, type Frame } from './frame.ts';
import { REF_SCREEN } from './screen.ts';
import { weaponState } from './weapon.ts';

const newFile = (): Profile => ({
  version: 3,
  seenVault: false,
  tags: 0,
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
      ordnanceAge: 0,
      gun: 'Crimson',
      ammo: 9,
      hp: 80,
      time: 30,
      action: 'fire',
      age: 0.04,
      walk: 0.6,
      aim: 0,
      hit: 0,
      fatal: false,
      steady: false,
      tone: 2,
      ordnance: 'locked',
      hud: true,
      stamina: 70,
      lagHp: 90,
      secondary: null,
      secondaryAmmo: 0,
      hurt: 0,
      fromAngle: 0,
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
      hit: 0.3,
      from: 1.2,
    },
    { steel: true, drill: true },
    {
      sprint: true,
      stepPhase: 0.6684507609859605,
      yaw: 0.3,
      ordnanceAge: 0.8,
      gun: 'Gatling',
      ammo: 70,
      hp: 80,
      time: 30,
      action: 'reload',
      age: 1.2,
      walk: 0.6,
      aim: 0,
      hit: 0.3,
      fatal: true,
      steady: false,
      tone: 'Bionic',
      ordnance: 'locked',
      hud: true,
      stamina: 70,
      lagHp: 90,
      secondary: 'Crimson',
      secondaryAmmo: 18,
      hurt: 0,
      fromAngle: 1.2,
    },
  ],
  [
    { gun: 'Jovian', ammo: { Jovian: 0, Gatling: 12 }, action: 'idle', step: 'siege', hurt: 0.5 },
    { look: { skin: 4 } },
    {
      sprint: true,
      stepPhase: 0.6684507609859605,
      yaw: 0.3,
      ordnanceAge: 0,
      gun: 'Jovian',
      ammo: 0,
      hp: 80,
      time: 30,
      action: 'idle',
      age: 0.5,
      walk: 0.6,
      aim: 0,
      hit: 0,
      fatal: false,
      steady: false,
      tone: 4,
      ordnance: 'locked',
      hud: true,
      stamina: 70,
      lagHp: 90,
      secondary: 'Gatling',
      secondaryAmmo: 12,
      hurt: 0.5,
      fromAngle: 0,
    },
  ],
  [
    { gun: null, ammo: {}, step: 'wake' },
    {},
    {
      sprint: true,
      stepPhase: 0.6684507609859605,
      yaw: 0.3,
      ordnanceAge: 0,
      gun: null,
      ammo: 0,
      hp: 80,
      time: 30,
      action: 'idle',
      age: 0.5,
      walk: 0.6,
      aim: 0,
      hit: 0,
      fatal: false,
      steady: false,
      tone: 2,
      ordnance: 'locked',
      hud: true,
      stamina: 70,
      lagHp: 90,
      secondary: null,
      secondaryAmmo: 0,
      hurt: 0,
      fromAngle: 0,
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
        regen: 0,
        stam: 70,
        vx: 0,
        vz: 0,
        bob: 4.2,
      },
      sprint: true,
      walk: 0.6,
      hit: 0,
      hitKind: '',
      hurt: 0,
      ordnance: 'locked',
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
    setOutsideView(true);
    assert.equal(weaponState().outsideView, true);
    assert.equal(weaponState().gripPoint, undefined);
    setOutsideView(false);
    assert.equal(weaponState().outsideView, undefined);
  }
});

test('the field HUD stays winded during recovery until the sprint latch clears', () => {
  const run = { p: { stam: 12, tired: true }, ammo: {}, gun: 'Crimson' };
  setFrame({ run, profile: newFile(), prefs: { steady: true }, screen: REF_SCREEN } as unknown as Frame);
  assert.equal(weaponState().tired, true);
  run.p.tired = false;
  assert.equal(weaponState().tired, false);
});
