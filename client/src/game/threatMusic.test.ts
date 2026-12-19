import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MissionEnemy, MissionState } from '../rules/mission.ts';
import { ThreatMusic } from './threatMusic.ts';

const enemy = (diff: Partial<MissionEnemy>) =>
  ({ x: 0, z: 287, t: 1.5, hp: 33, status: 'walk', appearance: 1, ...diff }) as MissionEnemy;
const state = (t: number, diff: Partial<MissionState> = {}) =>
  ({ p: { x: 0, z: 294 }, step: 'breach', t, host: [], dead: false, walls: [], ...diff }) as MissionState;

test('an empty room, scouts, delayed spawns and dead enemies leave the tension bed intact', () => {
  const music = new ThreatMusic();
  music.update(state(0));
  assert.equal(music.scene('breach'), 'signal');
  for (const foe of [
    enemy({ contact: 'scout' }),
    enemy({ t: -0.01 }),
    enemy({ hp: 0 }),
    enemy({ status: 'death' }),
    enemy({ appearance: 0 }),
    enemy({ z: 314 }),
  ])
    assert.equal(music.update(state(1, { host: [foe] })), undefined);
  assert.equal(music.update(state(2, { host: [enemy({})] })), 'hunt');
  assert.equal(music.update(state(4, { step: 'survivors' })), undefined);
  assert.equal(music.update(state(5.26, { step: 'survivors' })), 'signal');
  assert.equal(music.update(state(9, { step: 'survivors' })), undefined);
});

test('the pressure sequence holds its breath through the vents, then follows the rush', () => {
  const music = new ThreatMusic();
  music.update(state(0, { contactClosed: true }));
  assert.equal(music.update(state(3, { contactClosed: true, host: [enemy({ contact: 'vent' })] })), undefined);
  assert.equal(music.scene('breach'), 'signal');
  assert.equal(music.update(state(9.6, { host: [enemy({ contact: 'rush' })] })), 'hunt');
});

test('a locked bulkhead and an angled corridor hide contacts, but a breach reveals them', () => {
  const music = new ThreatMusic();
  music.update(state(0));
  const wall = { x: 0, z: 290, d: 0.45, w: 4, high: 4.7, kind: 'frag', broken: -1 } as const;
  const foe = enemy({});
  assert.equal(music.update(state(1, { host: [foe], walls: [wall] })), undefined);
  // The bend at z=274 is out of view from the opposite leg at z=266.
  assert.equal(
    music.update(state(2, { p: { x: 0, z: 277 } as MissionState['p'], host: [enemy({ x: 9, z: 266 })] })),
    undefined,
  );
  assert.equal(music.update(state(3, { host: [foe], walls: [{ ...wall, broken: 3 }] })), 'hunt');
  assert.equal(music.update(state(4, { host: [foe], dead: true })), 'signal');
});

test('the music follows battle distance with hysteresis and relinquishes control at boss arrival', () => {
  const music = new ThreatMusic();
  music.update(state(0));
  assert.equal(music.update(state(1, { host: [enemy({})] })), 'hunt');
  assert.equal(music.update(state(3, { host: [enemy({ z: 278 })] })), undefined);
  assert.equal(music.update(state(6)), undefined);
  assert.equal(music.update(state(6.1, { step: 'awaken' })), 'bulwark');
  assert.equal(music.update(state(6.2, { step: 'boss' })), undefined);
  assert.equal(music.update(state(0, { step: 'vault' })), 'signal');
});

test('the wreck goes quiet on foot, holds the combat tail, and can be retraced', () => {
  const music = new ThreatMusic();
  const walk = (t: number, z: number, step: MissionState['step'], host: MissionEnemy[] = []) => {
    music.update(state(t, { p: { x: 0, z } as MissionState['p'], step, host }));
    return music.scene(step);
  };
  assert.equal(walk(0, 430, 'search'), 'triage');
  assert.equal(walk(2, 303, 'search'), 'signal');
  assert.equal(walk(4, 210, 'breach'), 'pumps');
  assert.equal(walk(5, 201, 'breach', [enemy({ x: 1, z: 201 })]), 'hunt');
  assert.equal(walk(7, 190, 'survivors'), 'hunt');
  assert.equal(walk(9, 171, 'survivors'), 'quarantine');
  assert.equal(walk(11, 30, 'survivors'), 'ossuary');
  assert.equal(walk(12, 82, 'survivors'), 'quarantine');
  assert.equal(walk(13, -49, 'throw'), 'signal');
});
