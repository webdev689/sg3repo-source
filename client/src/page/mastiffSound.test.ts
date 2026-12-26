import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART } from '../platform/art.ts';
import { SOUNDS, takesOf } from '../platform/soundSheet.ts';
import { MASTIFF_SHEET } from '../platform/strikeSounds.ts';
import { AudioBank } from './audioBank.ts';
import { Score } from './score.ts';
import { manifest, studio } from './scoreForTests.ts';

const names = Object.values(SOUNDS)
  .flatMap(takesOf)
  .filter((id) => id.startsWith('mastiff.'));
function bankBytes(broken = false) {
  const takes = Object.fromEntries(names.map((id, i) => [id, [2 * i, 2]]));
  if (broken) takes[names.at(-1)!] = [2000000, 1];
  const index = new Uint8Array(manifest({ rate: 24000, takes }));
  const data = new DataView(new ArrayBuffer(ART['mission/mastiff/voice'][2]));
  data.setUint32(0, index.length, true);
  new Uint8Array(data.buffer, 4).set(index);
  for (let i = 0; i < names.length; i++) data.setInt16(4 + index.length + 4 * i, -1024 * (i + 1), true);
  return data.buffer;
}
test('Mastiff effects use a single sheet, reject a damaged take atomically and recover on demand', async () => {
  const { audio } = studio();
  audio.createBuffer = (numberOfChannels, length, sampleRate) => {
    const pcm = new Float32Array(length);
    return { numberOfChannels, length, sampleRate, getChannelData: () => pcm } as unknown as AudioBuffer;
  };
  let reads = 0;
  const bank = new AudioBank(audio, (id) => {
    assert.equal(id, 'mission/mastiff/voice');
    return Promise.resolve(bankBytes(++reads === 1));
  });
  assert.equal(takesOf(SOUNDS.mastiffShot!).length, 4);
  assert.equal(takesOf(SOUNDS['mastiff.step']!).length, 3);
  await assert.rejects(bank.buffer('mastiff.shot'), /Invalid voice take/);
  assert.equal(bank.peek('mastiff.shot'), undefined);
  const loaded = await Promise.all(names.map((id) => bank.buffer(id)));
  assert.equal(reads, 2);
  for (const [i, sample] of loaded.entries()) {
    assert.equal(sample?.buffer.sampleRate, 24000);
    assert.equal(sample?.buffer.getChannelData(0)[0], -(i + 1) / 32);
  }
});

test('a mission with a Mastiff warms the voices before its round, a step and the drive play on their own paths', async () => {
  const { audio, voices, load } = studio();
  let reads = 0;
  const score = new Score((name) => {
    if (name !== 'mission/mastiff/voice') return load(name);
    reads++;
    return Promise.resolve(bankBytes());
  });
  score.unlock(audio);
  const settled = () => new Promise<void>((resolve) => setImmediate(resolve));
  score.strike('prepare');
  await score.ready();
  await settled();
  assert.equal(reads, 0, 'a mission without one never asks for them');
  score.strike(MASTIFF_SHEET);
  await settled();
  assert.equal(reads, 1);
  const start = voices.length;
  score.fx('mastiffShot');
  assert.equal(voices.length, start + 1);
  score.strike({ voice: 'mastiff.step', far: 0, pan: 0 });
  assert.equal(voices.length, start + 2);
  score.held([{ voice: 'mastiff.drive', id: 'turbine1', rate: 1, gain: 0.8, pan: 0 }]);
  assert.equal(voices.length, start + 3);
  assert.equal(reads, 1);
});
