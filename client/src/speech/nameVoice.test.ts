import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nameVoice } from './nameVoice.ts';

const peak = (samples: Float32Array) => samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);

test('a callsign of digits is said, as a callsign of letters is', () => {
  for (const name of ['007', '1234', 'Kestrel']) assert.ok(peak(nameVoice(name, 'Venn', 48000, 1.2)) > 0.1, name);
});
