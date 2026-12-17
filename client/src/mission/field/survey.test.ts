import assert from 'node:assert/strict';
import { test } from 'node:test';
import { survey } from './survey.ts';

test("the survey's rail is the reference's, to the last bit, between its stops", () => {
  // Each from ChatGPT's field.js, run in Node.
  assert.deepEqual(survey(1.3), {
    x: -21.3078656,
    y: 1.8608582400000002,
    z: -110.5071872,
    yaw: 0.1982432,
    pitch: 0.112958656,
    fov: 0.94049792,
  });
  assert.deepEqual(survey(6.1), {
    x: -4.077525000000002,
    y: 5.392871249999999,
    z: -116.2747375,
    yaw: 1.21108375,
    pitch: -0.07278849999999999,
    fov: 0.85918875,
  });
  assert.deepEqual(survey(12.25), {
    x: 58.18896484375,
    y: 18.89892578125,
    z: -92.181640625,
    yaw: 3.9223437499999996,
    pitch: -0.08982617187499999,
    fov: 0.9435937500000001,
  });
  assert.deepEqual(survey(17.5), {
    x: 16.75983796296297,
    y: 8.282337962962963,
    z: -47.12520254629629,
    yaw: 4.676304976851852,
    pitch: -0.05457754629629631,
    fov: 0.915318287037037,
  });
});

test('the rail passes through its stops and holds its ends outside 0 to 18 s', () => {
  const start = { x: -21.9, y: 1.32, z: -110, yaw: 0.025, pitch: 0.135, fov: 0.96 };
  const end = { x: 11, y: 7.96, z: -47, yaw: 4.705, pitch: -0.04, fov: 0.94 };
  assert.deepEqual(survey(-1), start);
  assert.deepEqual(survey(0), start);
  assert.deepEqual(survey(2.5), { x: -20, y: 2.43, z: -111.2, yaw: 0.38, pitch: 0.085, fov: 0.92 });
  assert.deepEqual(survey(16.8), { x: 24.6, y: 9, z: -47.93, yaw: 4.632, pitch: -0.078, fov: 0.89 });
  assert.deepEqual(survey(18), end);
  assert.deepEqual(survey(30), end);
});
