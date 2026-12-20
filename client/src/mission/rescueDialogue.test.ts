import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OrbitDialogue } from './dialogue.ts';
import type { MissionState, RescueState } from '../rules/mission.ts';
import { rescueCamera } from './scene/rescueCamera.ts';
import type { Run } from './run.ts';

function scene(phase: RescueState['phase'], age: number): MissionState {
  return {
    step: 'search',
    age: 60 + age,
    t: 137 + age,
    rescue: { phase, age },
    p: { x: 1.2, z: 427.45, y: 1.61, pitch: 0, yaw: 0 },
    profile: { tags: 0, alias: 'Ray' },
    note: null,
  } as unknown as MissionState;
}

test('releasing the control returns to a silent prompt without playing the loss exchange', () => {
  const d = new OrbitDialogue();
  const beat = scene('revive', 1.6);
  assert.equal(d.read(beat, false).note?.text, 'Stay with me, Ben.');
  assert.equal(d.read(beat, false).say, '');
  assert.equal(d.read(scene('aid', 0.33), false).note, null);
  assert.equal(d.read(scene('aid', 4), false).note, null);
  assert.equal(d.read(scene('revive', 0.7), false).note, null);
  assert.equal(d.read(scene('loss', 1.4), false).note?.who, 'You');
  assert.equal(d.read(scene('loss', 3.8), false).note?.who, 'Venn');
  assert.equal(d.read(scene('loss', 5.1), false).note, null);
});

test('carrying uses the same heading as the controls and steady mode removes the blast kick', () => {
  const camera = (phase: RescueState['phase'], age: number, steady: boolean) =>
    rescueCamera(scene(phase, age) as unknown as Run, steady);
  const lift = camera('lift', 2.1, false)!;
  const shoulder = camera('carry', 0, false)!;
  for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'fov'] as const) assert.equal(lift[key], shoulder[key]);
  const turning = scene('carry', 1.1) as unknown as Run;
  turning.p.yaw = -2.3;
  turning.p.pitch = -0.42;
  assert.equal(rescueCamera(turning, false)?.yaw, -2.3);
  assert.equal(rescueCamera(turning, true)?.pitch, -0.42);
  assert.deepEqual(camera('blast', 0.43, true), camera('blast', 0.6, true));
  assert.notDeepEqual(camera('blast', 0.43, false), camera('blast', 0.6, false));
});

test('the normal player camera stays live on approach, while holding, and on completion', () => {
  for (const phase of ['aid', 'revive', 'loss', 'done'] as const) {
    for (const steady of [true, false]) {
      assert.equal(rescueCamera(scene(phase, 1.86) as unknown as Run, steady), undefined);
    }
  }
});
