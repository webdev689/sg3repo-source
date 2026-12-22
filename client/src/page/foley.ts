// One compact Deaths v2 bank. Keep the raw samples lossless and expand only the
// actors that actually fall, at the source rate. Web Audio resamples on playback.
// Its bodies, knees, hands, dragging and drips are the owner's recordings, laid in where the kit timed each.
import type { FallSound } from '../platform/messages.ts';
import { retryAudio, type LoadAudio } from './audioBank.ts';
import { type Clip, decodeClips, lay } from './clips.ts';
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
/** Where a recording is laid, its sample; which kind it is; and how loud its loudest 30 ms stands. */
type Contact = readonly [start: number, kind: string, level: number];

const RECORDINGS = ['body.knee', 'body.hand', 'body.drag', 'body.drip'] as const;
/** Each kind's recording, its pitch, and the gain that brings its loudest 30 ms to 1. A body is a knee, slower. */
const KINDS: Readonly<Record<string, readonly [clip: (typeof RECORDINGS)[number], pitch: number, gain: number]>> = {
  body: ['body.knee', 0.72, 3.333],
  bounce: ['body.knee', 0.9, 3.697],
  knee: ['body.knee', 1, 3.879],
  hand: ['body.hand', 1, 6.182],
  drip: ['body.drip', 1, 5.067],
  pool: ['body.drip', 0.8, 4.701],
};
/** The strokes a drag takes in turn from the one long recording: where each starts, seconds, and its gain. */
const STROKES = [
  [0.25, 16.985],
  [1.05, 23.068],
  [1.85, 20.978],
] as const;
const STROKE_S = 0.59;

/** One stroke of a drag, eased in and out. */
function stroke({ wave, rate }: Clip, from: number): Clip {
  const start = Math.round(from * rate);
  const cut = wave.slice(start, start + Math.round(STROKE_S * rate));
  return {
    rate,
    wave: cut.map((value, i) => value * Math.max(0, Math.min(1, i / (0.06 * rate), (STROKE_S - i / rate) / 0.19))),
  };
}

async function unpack(data: ArrayBuffer) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'));
  const raw = await new Response(stream).arrayBuffer();
  const size = new DataView(raw).getUint32(0, true);
  const { takes: table, contacts } = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))) as {
    takes: Takes;
    contacts: Record<string, Contact[][]>;
  };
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
  return { table, contacts, pcm };
}
type Bank = Awaited<ReturnType<typeof unpack>> & { clips: Awaited<ReturnType<typeof decodeClips>> };

/** `take` facing `direction`: alternate takes store just the changed bits against the south-facing track. */
function wave({ table, contacts, pcm, clips }: Bank, take: string, direction: number): Float32Array {
  const [count, first, ...others] = table[take] as [number, number, ...number[]];
  const offset = direction ? others[direction - 1]! : first;
  const samples = Float32Array.from({ length: count }, (_unused, i) =>
    offset === first ? pcm[offset + i]! / 32768 : (pcm[offset + i]! ^ pcm[first + i]!) / 32768,
  );
  for (const [index, [start, kind, level]] of (contacts[take]?.[direction] ?? []).entries()) {
    // No two alike in a row: five steps of pitch, up to 9% either way.
    const pitch = 1 + 0.045 * (((index * 7) % 5) - 2);
    if (kind === 'drag') {
      const [from, gain] = STROKES[index % STROKES.length]!;
      if (clips['body.drag']) lay(samples, SAMPLE_RATE, stroke(clips['body.drag'], from), start, level * gain, pitch);
      continue;
    }
    const [id, base, gain] = KINDS[kind]!;
    if (clips[id]) lay(samples, SAMPLE_RATE, clips[id], start, level * gain, base * pitch);
  }
  return samples;
}

export class FoleyBank {
  private pending: Promise<Bank> | null = null;
  private readonly samples = new Map<string, AudioBuffer>();
  private readonly levels = new Map<string, number>();
  private readonly pendingHits = new Map<number, FallSound>();

  async hit(audio: BaseAudioContext, load: LoadAudio, cue: FallSound) {
    const start = audio.currentTime;
    this.pendingHits.set(cue.actor, cue);
    try {
      const [buffer, level] = await Promise.all([this.take(audio, load, cue), this.level(audio, load, cue.take)]);
      const late = audio.currentTime - start;
      if (this.pendingHits.get(cue.actor) !== cue || late > 0.18 || late >= buffer.duration) return;
      return { buffer, gain: cue.gain, level, rate: 1, actor: cue.actor, offset: late, start };
    } finally {
      if (this.pendingHits.get(cue.actor) === cue) this.pendingHits.delete(cue.actor);
    }
  }

  prepare(audio: Pick<BaseAudioContext, 'decodeAudioData'>, load: LoadAudio) {
    return (this.pending ??= Promise.all([
      retryAudio(async () => unpack(await load('mission/aftermath/foley')), true),
      decodeClips(audio, load, RECORDINGS),
    ])
      .then(([bank, clips]) => ({ ...bank, clips }))
      .catch((error: unknown) => {
        this.pending = null;
        throw error;
      }));
  }

  async take(
    audio: Pick<BaseAudioContext, 'createBuffer' | 'decodeAudioData'>,
    load: LoadAudio,
    { take, direction }: FallSound,
  ): Promise<AudioBuffer> {
    const bank = await this.prepare(audio, load);
    const row = bank.table[take];
    const offset = row?.[direction + 1];
    if (!Object.hasOwn(bank.table, take) || !row || offset === undefined || direction < 0)
      throw new Error('Unknown Dorset foley take');
    // Two directions can share a track and still lay their drips apart. Equal ones share one buffer.
    const key = `${offset} ${JSON.stringify(bank.contacts[take]?.[direction])}`;
    const cached = this.samples.get(key);
    if (cached) return cached;
    const buffer = audio.createBuffer(1, row[0]!, SAMPLE_RATE);
    buffer.getChannelData(0).set(wave(bank, take, direction));
    if (this.samples.size >= 8) this.samples.delete(this.samples.keys().next().value!);
    this.samples.set(key, buffer);
    return buffer;
  }

  /** One level for every direction of `take`, by the loudest of them, so a fall heard from behind stays as much
   *  quieter as it was recorded. */
  async level(audio: Pick<BaseAudioContext, 'decodeAudioData'>, load: LoadAudio, take: string): Promise<number> {
    const known = this.levels.get(take);
    if (known !== undefined) return known;
    const bank = await this.prepare(audio, load);
    const directions = Array.from({ length: 8 }, (_unused, direction) => wave(bank, take, direction));
    const level = levelOf({
      length: directions[0]!.length,
      sampleRate: SAMPLE_RATE,
      numberOfChannels: directions.length,
      getChannelData: (direction: number) => directions[direction]!,
    } as unknown as AudioBuffer);
    this.levels.set(take, level);
    return level;
  }
}
