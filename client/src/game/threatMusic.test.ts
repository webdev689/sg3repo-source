import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARK } from '../mission/scene/axisClock.ts';
import { MUSIC } from '../platform/soundSheet.ts';
import type { MissionEnemy } from '../rules/enemies.ts';
import type { MissionState } from '../rules/mission.ts';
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

test('the relay reveal stays clear until a real lock or impact, then the fight rides through reloads', () => {
  const music = new ThreatMusic();
  const patrol = (diff: Partial<MissionEnemy>) => enemy({ kind: 'soldier', z: -109, ...diff });
  const pad = (t: number, host: MissionEnemy[], dead = false) => music.update(state(t, { step: 'pad', host, dead }));
  pad(0, [patrol({})]);
  assert.equal(music.scene('pad'), 'sky');
  assert.equal(
    pad(4, [
      patrol({ t: -1, status: 'attack', age: 1 }),
      patrol({ status: 'attack', age: 0.24 }),
      patrol({ hp: 0, downAt: 2, hurt: 0.1 }),
      enemy({ status: 'attack', age: 1 }),
    ]),
    undefined,
  );
  assert.equal(pad(4.1, [patrol({ status: 'attack', age: 0.3 })]), 'siege');
  assert.equal(pad(8, []), undefined);
  assert.equal(pad(10.6, []), 'sky');
  assert.equal(pad(12, [patrol({ hurt: 0.12 })]), 'siege');
  assert.equal(pad(12.1, [], true), 'sky');
  pad(13, [patrol({ hp: 0, downAt: 13 })]);
  assert.equal(music.scene('pad'), 'siege');
  assert.equal(pad(0, []), 'sky');
  assert.equal(music.update(state(1, { step: 'siege' })), 'siege');
  assert.equal(music.update(state(10, { step: 'strafe' })), undefined);
  assert.equal(music.update(state(12, { step: 'repair' })), 'sky');
  assert.equal(music.update(state(40, { step: 'chase' })), 'siege');
  assert.equal(music.update(state(90, { step: 'tank' })), 'meerkat');
});

test('the music stops as the sky goes dark, and nothing plays under the Axis', () => {
  const music = new ThreatMusic();
  const film = (age: number) => music.update(state(200 + age, { step: 'axis', age }));
  assert.equal(film(0), undefined);
  assert.equal(music.scene('axis'), 'sky');
  assert.equal(film(MARK.dims - 0.1), undefined);
  assert.equal(film(MARK.dims), 'axis');
  assert.equal(film(50), undefined);
  assert.equal(MUSIC['axis']?.plays, 'room');
});

test('the field wake and bridge editor keep the music and ambience of the room they are in', () => {
  const music = new ThreatMusic();
  const profile = { intro: { seed: 3, commander: false, livery: 0, vessel: 'Wake' } } as MissionState['profile'];
  for (const [step, cue] of [
    ['wake', 'wreck'],
    ['eyes', 'wreck'],
    ['radio', 'signal'],
    ['transit', 'arrival'],
    ['commission', 'arrival'],
    ['boarding', 'vessel'],
    ['create', 'vessel'],
    ['history', 'vessel'],
    ['create', 'vessel'],
    ['meeting', 'aftermath'],
  ] as const) {
    music.update(state(0, { step, profile }));
    assert.equal(music.scene(step), cue);
  }
  music.update(state(0, { step: 'create' }));
  assert.equal(music.scene('create'), 'identity');
});

test('a mission to hold a place is tense while it is set up, then a fight, and at its height at the way out', () => {
  const music = new ThreatMusic();
  const held = (t: number, phase: 'ready' | 'held' | 'done', exit = 'locked') =>
    state(t, { step: 'operation', hold: { phase, exit: { phase: exit } } as NonNullable<MissionState['hold']> });
  music.update(held(0, 'ready'));
  assert.equal(music.scene('operation'), 'planet.near');
  assert.equal(music.update(held(60, 'held')), 'planet.fight');
  assert.equal(music.update(held(360, 'done', 'ready')), undefined);
  assert.equal(music.update(held(370, 'done', 'arriving')), 'planet.last');
});

test('open country is quiet, tense by a place that is held, a fight while hunted, and at its height at the end', () => {
  const music = new ThreatMusic();
  const camps = [{ x: 100, z: 0, radius: 10, cleared: null }],
    jobs = [{ x: 0, z: 100, state: 'open' }];
  const out = (t: number, stood: { x: number; z: number }, more: object = {}) =>
    state(t, {
      step: 'operation',
      p: { ...state(0).p, ...stood },
      sortie: { hunted: false, outcome: null, exit: { phase: 'locked' }, camps, jobs, ...more } as never,
    });
  const [open, camp, job] = [
    { x: 0, z: 0 },
    { x: 55, z: 0 },
    { x: 0, z: 70 },
  ];
  music.update(out(0, open));
  assert.equal(music.scene('operation'), 'planet.calm');
  assert.equal(music.update(out(5, camp)), 'planet.near');
  assert.equal(music.update(out(6, { x: 40, z: 0 })), undefined, 'it is farther to leave than to come');
  assert.equal(music.update(out(8, open)), 'planet.calm');
  assert.equal(music.update(out(9, job)), 'planet.near', 'a job is one too');
  assert.equal(music.update(out(20, open, { hunted: true })), 'planet.fight');
  assert.equal(music.update(out(22, open)), undefined, 'it breathes out');
  assert.equal(music.update(out(26, open)), 'planet.calm');
  assert.equal(music.update(out(30, camp, { camps: [{ ...camps[0], cleared: 29 }] })), undefined, 'one that fell');
  assert.equal(music.update(out(40, open, { exit: { phase: 'arriving' } })), 'planet.last');
  assert.equal(music.update(out(99, open, { exit: { phase: 'gone' }, outcome: 'out' })), 'planet.calm');
});
