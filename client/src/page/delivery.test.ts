import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caption, resolveFx, timeline } from '../platform/directions.ts';
import { dialogueTakes } from '../platform/dialogueTakes.ts';
import type { BlurbLine } from '../platform/messages.ts';
import { blurbSamples, speechRate } from './blurbVoice.ts';
import { dialogueVoice } from './delivery.ts';

function line(script: string, alias = 'Kestrel', duration = 3.75): BlurbLine {
  return { script, alias, duration, text: caption(script, alias), speaker: 'Venn', channel: 'radio' };
}

test('a changed callsign changes only its own interval, with a local voice even for an unknown name', () => {
  const script = 'Search Four, come in. {call}, do you read?';
  const one = dialogueVoice(line(script, 'Rook'));
  const two = dialogueVoice(line(script, 'Wolf'));
  const beat = timeline(script, 'Rook', 3.75)[1]!;
  assert.equal(beat.kind, 'name');
  const start = Math.round(beat.start * speechRate);
  const stop = Math.round((beat.start + beat.seconds) * speechRate);
  assert.deepEqual(one.subarray(0, start), two.subarray(0, start));
  assert.notDeepEqual(one.subarray(start, stop), two.subarray(start, stop));
  assert.deepEqual(one.subarray(stop), two.subarray(stop));
  for (const alias of ['', '___', 'Iris_04', 'Zx9', 'Éloïse', '南', '*static*', 'LongName1234567890']) {
    const sample = dialogueVoice(line('{call}', alias, 1.7));
    assert.equal(sample.length, Math.round(1.7 * speechRate));
    assert.ok(sample.every((value) => Number.isFinite(value) && Math.abs(value) < 0.7));
    assert.ok(
      sample.some((value) => Math.abs(value) > 0.1),
      alias,
    );
  }
  assert.equal(caption('{player}', '***'), 'Four');
  assert.equal(caption('{call}', '*static*'), 'static');
});

test('only the words reach the voice bus, with silence reserved for both effects', () => {
  const script = '*static* Seek us. *screeching*';
  const sample = dialogueVoice(line(script));
  for (const beat of timeline(script, 'Kestrel', 3.75)) {
    const segment = sample.subarray(
      Math.round(beat.start * speechRate),
      Math.round((beat.start + beat.seconds) * speechRate),
    );
    assert.equal(
      segment.some((value) => value !== 0),
      beat.kind === 'speech',
    );
  }
  const ordinary = { speaker: 'Iles', text: 'Did you see that?', duration: 1.6, channel: 'radio' } as const;
  assert.deepEqual(dialogueVoice(ordinary), blurbSamples(ordinary));
});

test('the layered interruption is staggered and the whole timeline fits a short shot', () => {
  const script = 'Please *Lattice screeching and human scream*';
  const cue = resolveFx('Lattice screeching and human scream')!;
  assert.deepEqual(
    cue.hits?.map((hit) => [hit.id, hit.at]),
    [
      ['lattice', 0],
      ['scream', 0.18],
    ],
  );
  assert.equal(cue.span, 0.18 + dialogueTakes.scream.seconds);
  for (const duration of [0.8, 1.7, 4.6]) {
    const parts = timeline(script, 'Four', duration);
    assert.equal(parts.length, 2);
    assert.ok(parts.every((beat) => beat.seconds > 0));
    assert.ok(Math.abs(parts.reduce((sum, beat) => sum + beat.seconds, 0) - duration) < 1e-8);
  }
  assert.equal(resolveFx('static and unknown'), null);
  assert.equal(resolveFx('a+b+c+d+e'), null);
});
