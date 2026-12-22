// The owner's recordings laid into a sound the code prints: one side of each, at its own rate.
import type { ArtName } from '../platform/art.ts';
import { type LoadAudio, retryAudio } from './audioBank.ts';

export interface Clip {
  readonly wave: Float32Array;
  readonly rate: number;
}

/** Decodes each `freesound/<id>`. One that fails twice is left out, and its print goes on without it. */
export async function decodeClips<Id extends string>(
  audio: Pick<BaseAudioContext, 'decodeAudioData'>,
  load: LoadAudio,
  ids: readonly Id[],
): Promise<Partial<Record<Id, Clip>>> {
  const clips: Partial<Record<Id, Clip>> = {};
  await Promise.all(
    ids.map(async (id) => {
      const read = async () => audio.decodeAudioData(await load(`freesound/${id}` as ArtName));
      const pcm = await retryAudio(read, true).catch(() => undefined);
      if (pcm) clips[id] = { wave: pcm.getChannelData(0), rate: pcm.sampleRate };
    }),
  );
  return clips;
}

/** Adds `clip` to `wave`, which runs at `rate`, from its sample `start`. */
export function lay(wave: Float32Array, rate: number, clip: Clip, start: number, gain: number, pitch = 1): void {
  const step = (clip.rate * pitch) / rate;
  const count = Math.min(wave.length - start, Math.floor(clip.wave.length / step));
  for (let i = 0; i < count; i++) {
    // Between two samples, halfway where two make one, so what the lower rate cannot hold does not fold back.
    const place = Math.max(0, (i + 0.5) * step - 0.5);
    const [first, second] = [clip.wave[Math.floor(place)]!, clip.wave[Math.floor(place) + 1] ?? 0];
    wave[start + i]! += (first + (second - first) * (place % 1)) * gain;
  }
}
