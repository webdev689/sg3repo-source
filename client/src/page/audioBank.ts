import { clockedBuffer } from './clockedBuffer.ts';
// Stargrim studio bank. Files are addressed by hash, onsets by simulation event.
import { ART, artAt, type ArtName } from '../platform/art.ts';

export type LoadAudio = (name: ArtName) => Promise<ArrayBuffer>;
export async function fetchAudio(name: ArtName): Promise<ArrayBuffer> {
  // A stalled connection must not pin a failed slot or one of the five prefetch lanes.
  // Allow the complete 168-second title more time than a short effect on mobile links.
  const timeout = name === 'opening/score' ? 45_000 : 12_000;
  const signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeout) : undefined;
  const answer = await fetch(artAt(name), signal ? { signal } : undefined);
  if (!answer.ok) throw new Error(`${name} was not fetched: ${answer.status}`);
  return answer.arrayBuffer();
}

// The playback path retries a failed read or decode once with fresh bytes. Put the
// retry inside the shared promise so aliases and warm-up cannot each open a request.
export async function retryAudio<T>(read: () => Promise<T>, retry: boolean): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!retry) throw error;
    return read();
  }
}

type Slot = { readonly gain: number; readonly file: ArtName; readonly loop?: number };
interface Route {
  readonly slot: string | null;
  readonly gain?: number;
  readonly rate?: number;
  readonly sequence?: string;
}
interface Strike {
  readonly id: string;
  readonly atMs: number;
}
interface Mix {
  readonly revision: number;
  readonly slots: Readonly<Record<string, Slot>>;
  readonly routes: Readonly<Record<string, Route>>;
  readonly sequences: Readonly<Record<string, { readonly cues: readonly Strike[] }>>;
}
export interface Sample {
  readonly buffer: AudioBuffer;
  readonly gain: number;
  readonly rate: number;
  readonly loop?: number;
}

function routeOf(mix: Mix, id: string): Route | undefined {
  if (Object.hasOwn(mix.routes, id)) return mix.routes[id];
  if (Object.hasOwn(mix.slots, id)) return { slot: id };
  return undefined;
}

/** One bank per page context. A failed load is retryable and unrelated sounds remain available. */
export class AudioBank {
  private readonly load: LoadAudio;
  private readonly recover: boolean;
  private readonly audio: Pick<BaseAudioContext, 'decodeAudioData'>;
  private index: Promise<Mix> | undefined;
  private readonly recent = new Map<string, boolean>();
  private readonly decoded = new Map<string, Promise<AudioBuffer>>();
  private readonly samples = new Map<string, Sample>();

  constructor(audio: Pick<BaseAudioContext, 'decodeAudioData'>, load: LoadAudio, recover = false) {
    this.audio = audio;
    this.load = load;
    this.recover = recover;
  }

  get count(): number {
    return this.decoded.size;
  }

  private manifest(): Promise<Mix> {
    return (this.index ??= retryAudio(() => this.load('studio/index'), this.recover)
      .then((bytes) => {
        const mix = JSON.parse(new TextDecoder().decode(bytes)) as Mix;
        if (mix.revision !== 15 || !mix.slots || !mix.routes || !mix.sequences) throw Error('Expected the v15 mix');
        return mix;
      })
      .catch((error: unknown) => {
        this.index = undefined;
        throw error;
      }));
  }

  private async bytes(slot: Slot): Promise<ArrayBuffer> {
    if (!slot.file.startsWith('studio/') || !Object.hasOwn(ART, slot.file)) throw Error('Unknown studio sound');
    return this.load(slot.file);
  }

  // Keep a bounded set of decoded stereo loops. Audio nodes still own any tails in flight.
  private touch(key: string, mix: Mix): void {
    this.recent.delete(key);
    this.recent.set(key, true);
    while (this.recent.size > 7) {
      const first = this.recent.keys().next().value;
      if (!first) return;
      this.recent.delete(first);
      this.decoded.delete(first);
      for (const name of this.samples.keys()) if (routeOf(mix, name)?.slot === first) this.samples.delete(name);
    }
  }

  private async resolve(mix: Mix, id: string): Promise<Sample | undefined> {
    const route = routeOf(mix, id);
    if (!route?.slot) return;
    const key = route.slot;
    const slot = mix.slots[key];
    if (!slot || !Object.hasOwn(mix.slots, key)) throw Error(`Unknown audio slot ${key}`);
    let pending = this.decoded.get(key);
    if (!pending) {
      pending = retryAudio(async () => {
        const bytes = await this.bytes(slot);
        const pcm = await this.audio.decodeAudioData(bytes);
        return slot.loop ? clockedBuffer(pcm, slot.loop) : pcm;
      }, this.recover).catch((error: unknown) => {
        this.decoded.delete(key);
        throw error;
      });
      this.decoded.set(key, pending);
    }
    const buffer = await pending;
    if (slot.loop) this.touch(key, mix);
    const sample = {
      buffer,
      ...(slot.loop ? { loop: slot.loop } : {}),
      gain: slot.gain * (route.gain ?? 1),
      rate: route.rate ?? 1,
    };
    this.samples.set(id, sample);
    return sample;
  }

  peek(id: string): Sample | undefined {
    return this.samples.get(id);
  }

  async buffer(id: string): Promise<Sample | undefined> {
    const sample = this.peek(id);
    if (sample && !sample.loop) return sample;
    return this.resolve(await this.manifest(), id);
  }

  /** Warm just the mission effects. Music and room beds load as a scene asks for them. */
  async warm(): Promise<void> {
    const mix = await this.manifest();
    // First-frame interactions take priority over all of the long collapse
    // sounds, which otherwise occupy the decoders ahead of the first footfall.
    const early = [
      'orbit.click',
      'orbit.comm',
      'orbit.convoy',
      'orbit.metal0',
      'orbit.rise',
      'orbit.equip',
      'orbit.buzz',
      'orbit.auto',
      'orbit.plasma',
      'orbit.beam',
      'orbit.gun',
      'orbit.metal1',
      'orbit.metal3',
      'orbit.metal2',
      'magout',
      'scrape',
      'landing',
      'cloth',
      'boot',
    ];
    const oneShots = Object.keys(mix.slots).filter((id) => /^(orbit|hull)\.[^.]+$/.test(id));
    const names = [...new Set([...early, ...oneShots])].filter((id) => Object.hasOwn(mix.slots, id));
    // A bounded queue leaves room for the incoming music cue on a cold start.
    const failed: string[] = [];
    await Promise.all(
      Array.from({ length: 5 }, async () => {
        let id: string | undefined;
        while ((id = names.shift())) {
          try {
            await this.resolve(mix, id);
          } catch {
            failed.push(id);
          }
        }
      }),
    );
    if (failed.length) throw Error('Unavailable effects: ' + failed.join(', '));
  }

  /** Scheduled one-shots use the same bank. Expand only an explicit aggregate event, once. */
  async strikes(id: string): Promise<readonly Strike[]> {
    const mix = await this.manifest();
    const route = routeOf(mix, id);
    if (!route?.slot) return [];
    if (route.sequence) return mix.sequences[route.sequence]?.cues ?? [];
    return [{ id, atMs: 0 }];
  }
}
