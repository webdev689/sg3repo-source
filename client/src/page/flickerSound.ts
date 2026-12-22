// Original V3 takes packed once at build time by derive_flicker_voice.py. Preserve the 52/60 s lock in the
// charge, the full 69/60 s wind-up and both shift contacts at the exact sample rate of the synthesizer.
import { ART } from '../platform/art.ts';
import type { Sample } from './audioBank.ts';

type Sheet = { rate: number; takes: Record<string, [first: number, count: number]> };

export function flickerSounds(audio: Pick<BaseAudioContext, 'createBuffer'>, bytes: ArrayBuffer): Map<string, Sample> {
  if (bytes.byteLength !== ART['mission/flicker/voice'][2]) throw Error('Incomplete Flicker voice');
  const start = 4 + new DataView(bytes).getUint32(0, true);
  const { rate, takes } = JSON.parse(new TextDecoder().decode(bytes.slice(4, start))) as Sheet;
  if (rate !== 44100 || Object.keys(takes).length !== 7) throw Error('Invalid Flicker voice');
  const data = new DataView(bytes, start);
  const calls = new Map<string, Sample>();
  for (const [id, [first, count]] of Object.entries(takes)) {
    if (!id.startsWith('orbit.flicker') || first < 0 || count < 1 || 2 * (first + count) > data.byteLength)
      throw Error('Invalid Flicker take');
    const buffer = audio.createBuffer(1, count, rate);
    const pcm = buffer.getChannelData(0);
    for (let i = 0; i < count; i++) pcm[i] = data.getInt16(2 * (first + i), true) / 32768;
    calls.set(id, { buffer, gain: 1, rate: 1 });
  }
  return calls;
}
