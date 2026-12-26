// One little-endian PCM bank serves every take of an actor. Decode the complete sheet before publishing any of it.
import type { Sample } from './audioBank.ts';

type Sheet = { rate: number; takes: Record<string, [first: number, count: number]> };

export function voiceSheet(
  audio: Pick<BaseAudioContext, 'createBuffer'>,
  bytes: ArrayBuffer,
  size: number,
  prefix: string,
  sampleRate: number,
  total: number,
): Map<string, Sample> {
  if (bytes.byteLength !== size || size < 5) throw Error('Incomplete voice sheet');
  const start = 4 + new DataView(bytes).getUint32(0, true);
  if (start > size) throw Error('Invalid voice data');
  const { rate, takes } = JSON.parse(new TextDecoder().decode(bytes.slice(4, start))) as Sheet;
  if (rate !== sampleRate || Object.keys(takes).length !== total) throw Error('Invalid voice index');
  const data = new DataView(bytes, start);
  const calls = new Map<string, Sample>();
  for (const [id, [first, count]] of Object.entries(takes)) {
    if (
      !id.startsWith(prefix) ||
      !Number.isInteger(first) ||
      !Number.isInteger(count) ||
      first < 0 ||
      count < 1 ||
      2 * (first + count) > data.byteLength
    )
      throw Error('Invalid voice take');
    const buffer = audio.createBuffer(1, count, rate);
    const pcm = buffer.getChannelData(0);
    for (let i = 0; i < count; i++) pcm[i] = data.getInt16(2 * (first + i), true) / 32768;
    calls.set(id, { buffer, gain: 1, rate: 1 });
  }
  return calls;
}
