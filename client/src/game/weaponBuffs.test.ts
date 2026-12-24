import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MISSION_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { buffTiles } from '../mission/arms/weaponBuffs.ts';
import { setFrame, type Frame } from '../mission/scene/frame.ts';
import { edges, REF_SCREEN } from '../mission/scene/screen.ts';
import type { Paused } from '../platform/messages.ts';
import type { WeaponEffectSnapshot } from '../platform/weaponEffects.ts';
import { missionFrom } from '../rules/mission.ts';
import { hear } from './controls.ts';
import { pausedOf } from './menuState.ts';
import { Shell } from './shell.ts';
import { noCommanders } from './shellForTests.ts';

const snapshot: WeaponEffectSnapshot = {
  weapon: 'Crimson',
  effects: [{ name: 'Momentum', value: 'Reduced spread', tag: 'Active', icon: 'pulse', ms: 1200 }],
};
const gun = { name: 'Claret', icon: 5, mag: 24, feed: 'Fused rounds' };
const kit = {
  guns: { Crimson: gun, Jovian: gun, Dorset: gun, Saturnian: gun, Gatling: gun, Flamethrower: gun, Lobber: gun },
  options: { outfit: [] },
};
const played = { touch: false, pad: false, storable: true };
const options = { assist: true, steady: false, story: false };

function armed(deployed = true) {
  const mission = missionFrom(MISSION_WASM);
  mission.make({ version: 3, alias: 'Kestrel', save: 'breach', starter: 'Crimson' }, options, 1847);
  mission.tick({ acts: ['begin'] });
  for (let i = 0; i < 180 && mission.state()?.step === 'crossing'; i++) mission.tick();
  return {
    ...mission.state()!,
    ...(deployed && { context: 'deployment' as const }),
    gun: 'Crimson' as const,
    ammo: { Crimson: 14, Gatling: 0 },
  };
}

test('pause only associates live effects with the active gun, including an empty support gun', () => {
  const run = armed();
  const read = (gun: 'Crimson' | 'Gatling', weaponEffects?: WeaponEffectSnapshot) =>
    pausedOf(kit, { ...run, gun, ...(weaponEffects && { weaponEffects }) }, run.profile, played);
  assert.equal(read('Crimson').primary?.effects, undefined);
  assert.equal(read('Crimson', snapshot).primary?.effects, snapshot.effects);
  assert.equal(read('Crimson', snapshot).support?.effects, undefined);
  assert.equal(read('Gatling', snapshot).primary?.effects, undefined);
  assert.equal(read('Gatling', snapshot).support?.effects, undefined);
  assert.equal(read('Gatling', { ...snapshot, weapon: 'Gatling' }).support?.effects, snapshot.effects);
});

function press(touch: boolean, locked: boolean, weaponEffects: WeaponEffectSnapshot, deployed = true) {
  const menus: Paused[] = [];
  const shell = new Shell(
    {
      menus(msg) {
        if (msg.kind === 'menu' && msg.menu?.kind === 'paused') menus.push(msg.menu);
      },
      score() {},
      lock() {},
      film() {},
      portrait() {},
      pauseActor() {},
      commanders: noCommanders,
      account: null,
      rejoin() {},
      settled: () => true,
      arms() {},
    },
    { ...options, volume: 0.78, sens: 1, saver: false },
    kit,
  );
  shell.made({ ...armed(deployed), weaponEffects }, []);
  shell.initialized = true;
  shell.locked = locked;
  setFrame({ run: shell.run, screen: REF_SCREEN, touchMode: touch, padMode: false } as unknown as Frame);
  const { x, y } = buffTiles(edges(REF_SCREEN), touch, true, 1)[0]!;
  hear(
    shell,
    [{ kind: 'pointer', phase: 'down', type: touch ? 'touch' : 'mouse', id: 1, x: x + 10, y: y + 10, button: 0 }],
    { width: 768, height: 432, ratio: 1 },
  );
  return { shell, menus };
}

test('tap and unlocked click inspect a visible icon without firing or changing the next ordinary pause', () => {
  for (const touch of [true, false]) {
    const { shell, menus } = press(touch, false, snapshot);
    assert.equal(menus[0]?.inspectBuffs, true);
    assert.equal(menus[0].primary?.effects, snapshot.effects);
    assert.equal(shell.held, false);
    assert.equal(shell.touches.size, 0);
    shell.togglePause();
    shell.togglePause();
    assert.equal(menus.length, 2);
    assert.equal(menus[1]?.inspectBuffs, undefined);
    assert.deepEqual(shell.take(), { acts: ['pause', 'pause', 'pause'] });
  }
});

test('intro buff icons cannot open Starfarer or fire the weapon', () => {
  for (const touch of [true, false]) {
    const { shell, menus } = press(touch, false, snapshot, false);
    assert.equal(menus.length, 0);
    assert.equal(shell.held, false);
    assert.equal(shell.touches.size, 0);
    assert.deepEqual(shell.take(), {});
  }
});

test('a locked mouse or a stale snapshot leaves the same click available to fire', () => {
  for (const { shell, menus } of [
    press(false, true, snapshot),
    press(false, false, { ...snapshot, weapon: 'Gatling' }),
  ]) {
    assert.equal(menus.length, 0);
    assert.equal(shell.held, true);
    assert.equal(shell.take().fire, true);
  }
});
