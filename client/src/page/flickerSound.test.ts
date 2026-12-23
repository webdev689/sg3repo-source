import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ART } from '../platform/art.ts';
import { AudioBank } from './audioBank.ts';
import { Score } from './score.ts';
import { manifest, studio } from './scoreForTests.ts';

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));
const calls = ['Idle', 'Charge', 'Fire', 'Shift', 'Hurt', 'Stun', 'Death'];

/** A pair of signed samples per call, each starting at a different level. The real takes have a separate bake test. */
function sheet() {
  const takes = Object.fromEntries(calls.map((name, i) => ['orbit.flicker' + name, [2 * i, 2]]));
  const index = new Uint8Array(manifest({ rate: 44100, takes }));
  const data = new DataView(new ArrayBuffer(ART['mission/flicker/voice'][2]));
  data.setUint32(0, index.length, true);
  new Uint8Array(data.buffer, 4).set(index);
  for (const [i] of calls.entries()) data.setInt16(4 + index.length + 4 * i, -2048 * (i + 1), true);
  return data.buffer;
}

function mixer() {
  const fixture = studio();
  const buffers: Float32Array[] = [];
  fixture.audio.createBuffer = (numberOfChannels, length, sampleRate) => {
    const samples = new Float32Array(length);
    // The calls keep their own rate; the music is cut at the mixer's.
    if (sampleRate === 44100) buffers.push(samples);
    return { numberOfChannels, length, sampleRate, getChannelData: () => samples } as unknown as AudioBuffer;
  };
  return { ...fixture, buffers };
}

test('the whole gallery shares one download, recovers after a short sheet and plays each take at its native rate', async () => {
  const { audio, buffers } = mixer();
  let reads = 0;
  const bank = new AudioBank(audio, () => Promise.resolve(++reads === 1 ? new ArrayBuffer(2) : sheet()));
  await assert.rejects(bank.buffer('orbit.flickerCharge'), /Incomplete Flicker/);
  assert.equal(bank.peek('orbit.flickerCharge'), undefined);
  const sounds = await Promise.all(calls.map((name) => bank.buffer('orbit.flicker' + name)));
  for (const [i, take] of sounds.entries()) {
    assert.equal(take?.buffer.sampleRate, 44100);
    assert.equal(take?.buffer.numberOfChannels, 1);
    assert.equal(take?.rate, 1);
    assert.equal(take?.buffer.getChannelData(0)[0], -(i + 1) / 16);
  }
  assert.equal(buffers.length, calls.length);
  assert.equal(reads, 2);
});

test('fire, stun and death retire a live charge without cutting the player or ducking the hunt', async () => {
  for (const end of ['flickerFire', 'flickerStun', 'flickerDeath']) {
    const { audio, load, voices, context, buffers } = mixer();
    const score = new Score((name) => (name === 'mission/flicker/voice' ? Promise.resolve(sheet()) : load(name)));
    score.unlock(audio);
    score.cue('hunt');
    await score.ready();
    assert.equal(buffers.length, calls.length, 'warm before contact');
    score.fx('auto');
    const shot = voices.at(-1)!;
    score.fx('flickerCharge', -0.74);
    const charge = voices.at(-1)!;
    assert.equal(charge.next?.pan.value, -0.74);
    assert.equal(charge.playbackRate.value, 1);
    context.currentTime += 0.42;
    score.fx('flickerHurt');
    score.fx('flickerHurt');
    assert.equal(score.state().effects, 3, 'hurt cannot stack or cancel the lock');
    assert.equal(charge.stopTime, undefined);
    score.fx(end, 0.63);
    assert.ok(charge.stopTime && charge.stopTime <= context.currentTime + 0.06);
    assert.equal(shot.stopTime, undefined);
    assert.equal(voices.at(-1)?.next?.pan.value, 0.63);
    assert.equal(voices[0]?.stopTime, undefined);
    assert.deepEqual(voices[0]!.next!.next!.gain.targets, [], 'music gain stays put');
  }
});

/** The charge's own recording, which arrives only once `arrive` is called. The score is unlocked, not ready. */
function coldCharge() {
  const fixture = mixer();
  let arrive!: () => void;
  const waiting = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  const score = new Score((name) => {
    if (name === 'mission/flicker/voice') return Promise.resolve(sheet());
    return name === 'freesound/flickerCharge' ? waiting.then(() => fixture.load(name)) : fixture.load(name);
  });
  score.unlock(fixture.audio);
  return { ...fixture, score, arrive };
}

test('a cold charge cannot sound after an interruption, a pause or the lock deadline', async () => {
  for (const stop of ['flickerDeath', 'flickerStun', 'flickerFire', 'pause', 'late']) {
    const { context, voices, score, arrive } = coldCharge();
    score.fx('flickerCharge', -1);
    if (stop === 'pause') score.pause(true);
    else if (stop === 'late') context.currentTime += 0.2;
    else score.fx(stop, 1);
    arrive();
    await score.ready();
    await settle();
    assert.deepEqual(
      voices.map((voice) => voice.next?.pan.value),
      stop.startsWith('flicker') ? [1] : [],
    );
  }
});

test('a take arriving just in time seeks forward so tick 52 still falls on the visual lock', async () => {
  const { context, voices, score, arrive } = coldCharge();
  score.fx('flickerCharge');
  const due = context.currentTime + 0.004;
  context.currentTime += 0.085;
  arrive();
  await score.ready();
  await settle();
  const charge = voices[0]!;
  assert.ok(charge.offset! > 0.08);
  assert.ok(Math.abs(charge.startTime! - charge.offset! - due) < 1e-6);
});
