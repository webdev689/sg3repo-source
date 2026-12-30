import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshPrefs, readPrefs, withVolume } from './preferences.ts';
import { freshPrefs as freshField, readPrefs as readField } from './fieldPreferences.ts';

test('an older device record remains at the original defaults, newer device values round trip', () => {
  assert.deepEqual(readPrefs('{"volume":0.78}', false), freshPrefs(false));
  const all = {
    ...freshPrefs(true),
    music: 0,
    effects: 0.12,
    ambience: 0.65,
    speech: 1,
    volume: 0.54,
    invertY: true,
    adsSens: 1.4,
    padSens: 0.25,
    hitMarkers: false,
    damageNumbers: true,
    shake: 0,
    damageFlash: 0.7,
    blood: false,
    largeCaptions: true,
  };
  assert.deepEqual(readPrefs(JSON.stringify(all), false), all);
  const muted = withVolume(all);
  const restored = withVolume(readPrefs(JSON.stringify(muted), false));
  assert.equal(restored.volume, all.volume);
  assert.equal(restored.music, 0);
});

test('a volume slid down to nothing comes back as loud as it was before the slide', () => {
  let prefs = { ...freshPrefs(false), volume: 0.8 };
  for (const level of [0.41, 0.01, 0]) prefs = withVolume(prefs, level, 0.8);
  assert.equal(withVolume(prefs).volume, 0.8);
  assert.equal(withVolume(withVolume({ ...prefs, volume: 0.3 }, 0, 0)).volume, 0.3, 'a mute keeps the level it muted');
});

test('a partial or malformed local record cannot pass out-of-bounds values to the mixer or camera', () => {
  const prefs = readPrefs(
    JSON.stringify({
      volume: 1,
      music: 2,
      effects: -4,
      ambience: 88,
      adsSens: 9,
      padSens: -2,
      shake: 12,
      damageFlash: -5,
      hitMarkers: 0,
      damageNumbers: 'off',
      invertY: 'yes',
      largeCaptions: [],
      blood: '0',
      restoreVolume: -0.5,
    }),
    false,
  );
  assert.deepEqual(prefs, {
    ...freshPrefs(false),
    volume: 1,
    music: 1,
    effects: 0,
    ambience: 1,
    adsSens: 2,
    padSens: 0.25,
    shake: 1,
    damageFlash: 0,
  });
});

test('keyboard preset and ordnance mode persist independently and invalid values fall back safely', () => {
  for (const keyPreset of ['classic', 'standard', 'close']) {
    for (const ordnanceMode of ['hold', 'toggle']) {
      const prefs = { ...freshField(true), keyPreset, ordnanceMode, invertY: true, music: 0.3 };
      assert.deepEqual(readField(JSON.stringify(prefs), false), prefs);
    }
  }
  assert.deepEqual(readField('{"keyPreset":"close","ordnanceMode":"hold"}', true), freshField(true));
  const old = readField('{"volume":0.45,"sens":1.35,"assist":false}', false);
  assert.deepEqual(old, { ...freshField(false), volume: 0.45, sens: 1.35, assist: false });
  assert.equal(old.keyPreset, 'standard');
  assert.equal(old.ordnanceMode, 'toggle');
  assert.deepEqual(
    readField('{"volume":0.78,"keyPreset":"constructor","ordnanceMode":["hold"]}', false),
    freshField(false),
  );
  assert.equal(readField('{"volume":0.7,"keyPreset":"close","ordnanceMode":false}', false).keyPreset, 'close');
});
