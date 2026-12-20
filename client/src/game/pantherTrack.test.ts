import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ScoreCommand } from '../platform/messages.ts';
import { pantherLine, pantherTail, passSpan, siegeSpan } from '../platform/panthers.ts';
import type { MissionState, Step } from '../rules/mission.ts';
import { PantherTrack } from './pantherTrack.ts';

function listener() {
  const cues: Extract<ScoreCommand, { kind: 'panthers' }>[] = [];
  const track = new PantherTrack((cue) => cues.push(cue));
  return (step: Step, age: number, yaw = 0, flags: Partial<MissionState> = {}) => {
    track.follow({ step, age, p: { x: 0, z: -101, yaw }, paused: false, dead: false, ...flags } as MissionState);
    return cues.splice(0);
  };
}

test('the siege owns the approach and the pass inherits the same uninterrupted clock', () => {
  const hear = listener();
  const lead = pantherLine[0].start;
  assert.deepEqual(hear('pad', lead), []);
  assert.deepEqual(hear('siege', lead - 0.01), []);
  assert.deepEqual(hear('siege', lead), [{ kind: 'panthers', offset: 0, pan: 0 }]);
  assert.deepEqual(hear('siege', lead + 0.03), []);
  assert.deepEqual(hear('siege', 18.5, Math.PI / 2, { paused: true }), []);
  assert.equal(hear('siege', 18.5, Math.PI / 2)[0]?.pan, -0.76);
  assert.equal(hear('siege', 22.65, -Math.PI / 2)[0]?.pan, 0.76);
  assert.equal(hear('strafe', 0)[0]?.offset, siegeSpan - lead);
  assert.equal(hear('strafe', 1.5)[0]?.offset, siegeSpan - lead + 1.5);
  assert.equal(hear('strafe', pantherTail - siegeSpan)[0]?.offset, pantherTail - lead);
  assert.equal(hear('strafe', 5.8)[0]?.offset, siegeSpan - lead + 5.8);
  assert.deepEqual(hear('strafe', passSpan), [{ kind: 'panthers', offset: null, pan: 0 }]);
  assert.deepEqual(hear('extract', 0), []);
});

test('a new listener joins at the current second and a retry, death or skip ends only that take', () => {
  const hear = listener();
  assert.equal(hear('siege', 17.2)[0]?.offset, 17.2 - pantherLine[0].start);
  assert.equal(hear('siege', 17.8, 0, { dead: true })[0]?.offset, null);
  assert.deepEqual(hear('siege', 17.8, 0, { dead: true }), []);
  assert.equal(hear('siege', 14)[0]?.offset, 1);
  assert.equal(hear('siege', 1)[0]?.offset, null);
  assert.equal(hear('strafe', 0.5)[0]?.offset, 10.5);
  assert.equal(hear('meeting', 0)[0]?.offset, null);
});

test('a turn to the rear flips the formation once and the launch update is never throttled', () => {
  const hear = listener();
  assert.equal(hear('siege', siegeSpan - 0.21, Math.PI)[0]?.rear, true);
  assert.equal(hear('siege', siegeSpan - 0.01, Math.PI / 2 - 0.01)[0]?.rear, true);
  assert.equal(hear('strafe', 0, 0)[0]?.offset, siegeSpan - pantherLine[0].start);
  assert.equal(hear('strafe', 0.21, 0)[0]?.rear, undefined);
});
