// One compact Deaths v2 bank. Keep the raw samples lossless and expand only the
// actors that actually fall, at the source rate. Web Audio resamples on playback.
import type { FallSound } from '../platform/messages.ts';
import { retryAudio, type LoadAudio } from './audioBank.ts';
import { levelOf } from './soundMeasure.ts';

// Only the hostile patrol, Panthers and airstrike fade out on a field reset. The player's shots and
// reload share these samples but travel on separate effect clocks.
export const fieldSound = (effect: string) =>
  effect === 'dorsetShot' ||
  effect === 'dorsetReload' ||
  effect === 'soldierFall' ||
  effect === 'strafe' ||
  effect === 'panthers';

const SAMPLE_RATE = 44_100;
type Takes = Record<string, number[]>;

async function unpack(data: ArrayBuffer) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'));
  const raw = await new Response(stream).arrayBuffer();
  const size = new DataView(raw).getUint32(0, true);
  const table = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))) as Takes;
  const pcm = new Int16Array(raw, 4 + size);
  for (const row of Object.values(table)) {
    const count = row[0]!;
    if (
      row.length !== 9 ||
      !Number.isInteger(count) ||
      count <= 0 ||
      count > SAMPLE_RATE * 8 ||
      row.slice(1).some((offset) => !Number.isInteger(offset) || offset < 0 || offset + count > pcm.length)
    )
      throw new Error('Invalid Dorset foley range');
  }
  return { table, pcm };
}

/** The take of `row` facing the direction stored at `offset`: alternate takes store just the changed bits against the
 *  south-facing track. */
function wave(pcm: Int16Array, row: readonly number[], offset: number): Float32Array {
  const first = row[1]!;
  return Float32Array.from({ length: row[0]! }, (_unused, i) =>
    offset === first ? pcm[offset + i]! / 32768 : (pcm[offset + i]! ^ pcm[first + i]!) / 32768,
  );
}

export class FoleyBank {
  private pending: ReturnType<typeof unpack> | null = null;
  private readonly samples = new Map<number, AudioBuffer>();
  private readonly levels = new Map<string, number>();
  private readonly pendingHits = new Map<number, FallSound>();

  async hit(audio: BaseAudioContext, load: LoadAudio, cue: FallSound) {
    const start = audio.currentTime;
    this.pendingHits.set(cue.actor, cue);
    try {
      const [buffer, level] = await Promise.all([this.take(audio, load, cue), this.level(load, cue.take)]);
      const late = audio.currentTime - start;
      if (this.pendingHits.get(cue.actor) !== cue || late > 0.18 || late >= buffer.duration) return;
      return { buffer, gain: cue.gain, level, rate: 1, actor: cue.actor, offset: late, start };
    } finally {
      if (this.pendingHits.get(cue.actor) === cue) this.pendingHits.delete(cue.actor);
    }
  }

  prepare(load: LoadAudio) {
    return (this.pending ??= retryAudio(async () => unpack(await load('mission/aftermath/foley')), true).catch(
      (error: unknown) => {
        this.pending = null;
        throw error;
      },
    ));
  }

  async take(
    audio: Pick<BaseAudioContext, 'createBuffer'>,
    load: LoadAudio,
    { take, direction }: FallSound,
  ): Promise<AudioBuffer> {
    const { table, pcm } = await this.prepare(load);
    const row = table[take];
    const offset = row?.[direction + 1];
    if (!Object.hasOwn(table, take) || !row || offset === undefined || direction < 0)
      throw new Error('Unknown Dorset foley take');
    const cached = this.samples.get(offset);
    if (cached) return cached;
    const buffer = audio.createBuffer(1, row[0]!, SAMPLE_RATE);
    buffer.getChannelData(0).set(wave(pcm, row, offset));
    if (this.samples.size >= 8) this.samples.delete(this.samples.keys().next().value!);
    this.samples.set(offset, buffer);
    return buffer;
  }

  /** One level for every direction of `take`, by the loudest of them, so a fall heard from behind stays as much
   *  quieter as it was recorded. */
  async level(load: LoadAudio, take: string): Promise<number> {
    const known = this.levels.get(take);
    if (known !== undefined) return known;
    const { table, pcm } = await this.prepare(load);
    const row = table[take]!;
    const directions = row.slice(1).map((offset) => wave(pcm, row, offset));
    const level = levelOf({
      length: row[0]!,
      sampleRate: SAMPLE_RATE,
      numberOfChannels: directions.length,
      getChannelData: (direction: number) => directions[direction]!,
    } as unknown as AudioBuffer);
    this.levels.set(take, level);
    return level;
  }
}
