import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MissionState } from '../rules/mission.ts';
import { MissionMood } from './missionMood.ts';

const state = (t: number, diff: Partial<MissionState>) =>
  ({ p: { x: 0, z: 0 }, t, dead: false, ...diff }) as MissionState;

test('a mission to hold a place is tense while it is set up, then a fight, and at its height at the way out', () => {
  const mood = new MissionMood();
  const held = (t: number, phase: 'ready' | 'held' | 'done', exit = 'locked') =>
    state(t, { hold: { phase, exit: { phase: exit } } as NonNullable<MissionState['hold']> });
  assert.equal(mood.read(held(0, 'ready')), 'near');
  assert.equal(mood.read(held(60, 'held')), 'fight');
  assert.equal(mood.read(held(360, 'done', 'ready')), 'fight');
  assert.equal(mood.read(held(370, 'done', 'arriving')), 'last');
  assert.equal(mood.read(state(0, {})), undefined, 'the campaign is no mission');
});

test('open country is quiet, tense by a place that is held, a fight while hunted, and at its height at the end', () => {
  const mood = new MissionMood();
  const camps = [{ x: 100, z: 0, radius: 10, cleared: null }],
    jobs = [{ x: 0, z: 100, state: 'open' }];
  const out = (t: number, stood: { x: number; z: number }, more: object = {}, dead = false) =>
    state(t, {
      dead,
      p: stood as MissionState['p'],
      sortie: { hunted: false, outcome: null, exit: { phase: 'locked' }, camps, jobs, ...more } as never,
    });
  const [open, camp, job] = [
    { x: 0, z: 0 },
    { x: 55, z: 0 },
    { x: 0, z: 70 },
  ];
  assert.equal(mood.read(out(0, open)), 'calm');
  assert.equal(mood.read(out(5, camp)), 'near');
  assert.equal(mood.read(out(6, { x: 40, z: 0 })), 'near', 'it is farther to leave than to come');
  assert.equal(mood.read(out(8, open)), 'calm');
  assert.equal(mood.read(out(9, job)), 'near', 'a job is one too');
  assert.equal(mood.read(out(20, open, { hunted: true })), 'fight');
  assert.equal(mood.read(out(22, open)), 'fight', 'it breathes out');
  assert.equal(mood.read(out(26, open)), 'calm');
  assert.equal(mood.read(out(30, camp, { camps: [{ ...camps[0], cleared: 29 }] })), 'calm', 'one that fell');
  assert.equal(mood.read(out(32, open, { hunted: true })), 'fight');
  assert.equal(mood.read(out(33, open, {}, true)), 'calm', 'whoever has died is hunted no more');
  assert.equal(mood.read(out(34, open, { hunted: true })), 'fight');
  assert.equal(mood.read(out(4, open)), 'calm', 'and nobody is as the run starts over');
  assert.equal(mood.read(out(40, open, { exit: { phase: 'arriving' } })), 'last');
  assert.equal(mood.read(out(99, open, { exit: { phase: 'gone' }, outcome: 'out' })), 'calm');
});
