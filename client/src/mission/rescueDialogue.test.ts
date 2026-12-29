import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reading } from './crew/reading.ts';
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
    profile: { alias: 'Ray' },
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
  const loss = [1.4, 3, 5, 6.15].map((age) => d.read(scene('loss', age), false).note);
  assert.deepEqual(
    loss.map((note) => note && [note.who, note.text]),
    [
      ['You', 'We’re clear. Still no response.'],
      ['You', 'I really tried. He’s gone.'],
      ['Venn', 'I know, kid. We gotta keep moving.'],
      null,
    ],
  );
});

test('Venn answers the exhausted soldier in his usual radio voice after losing Hale', () => {
  const dialogue = new OrbitDialogue();
  const voices = [1.4, 3, 5].map((age) => {
    const run = scene('loss', age);
    const { note } = dialogue.read(run, false);
    assert.ok(note);
    const voice = reading(run, note);
    assert.ok(voice);
    return [voice.speaker, voice.channel, voice.mood];
  });
  assert.deepEqual(voices, [
    ['You', 'near', 'exhausted'],
    ['You', 'near', 'exhausted'],
    ['Venn', 'radio', 'relaxed'],
  ]);
});

test('the set-down leads into the blast’s first frame and steady mode removes its kick', () => {
  const camera = (phase: RescueState['phase'], age: number, steady: boolean) =>
    rescueCamera(scene(phase, age) as unknown as Run, steady);
  for (const phase of ['lift', 'carry'] as const) assert.equal(camera(phase, 1, false), undefined);
  assert.deepEqual(camera('lower', 1.4, false), camera('blast', 0, false));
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
