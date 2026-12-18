// The approved v3 mix. The index and samples come from the same pinned archive (derive_score.py).
// Resolve aliases before decoding so an entire family of weapons can share one recording.
import { ART, artAt, type ArtName } from '../platform/art.ts';

export type LoadAudio = (name: ArtName) => Promise<ArrayBuffer>;
export async function fetchAudio(name: ArtName): Promise<ArrayBuffer> {
  const answer = await fetch(artAt(name));
  if (!answer.ok) throw new Error(`${name} was not fetched: ${answer.status}`);
  return answer.arrayBuffer();
}

type Slot = { readonly gain: number } & (
  { readonly offset: number; readonly size: number } | { readonly file: ArtName }
);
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
}

function routeOf(mix: Mix, id: string): Route | undefined {
  if (Object.hasOwn(mix.routes, id)) return mix.routes[id];
  if (Object.hasOwn(mix.slots, id)) return { slot: id };
  return undefined;
}

/** One bank per page context. A failed load is retryable and unrelated sounds remain available. */
export class AudioBank {
  private readonly load: LoadAudio;
  private readonly audio: Pick<BaseAudioContext, 'decodeAudioData'>;
  private index: Promise<Mix> | undefined;
  private pack: Promise<ArrayBuffer> | undefined;
  private readonly decoded = new Map<string, Promise<AudioBuffer>>();
  private readonly samples = new Map<string, Sample>();

  constructor(audio: Pick<BaseAudioContext, 'decodeAudioData'>, load: LoadAudio) {
    this.audio = audio;
    this.load = load;
  }

  get count(): number {
    return this.decoded.size;
  }

  private manifest(): Promise<Mix> {
    return (this.index ??= this.load('audio-v3/index')
      .then((bytes) => {
        const mix = JSON.parse(new TextDecoder().decode(bytes)) as Mix;
        if (mix.revision !== 3 || !mix.slots || !mix.routes || !mix.sequences) throw Error('Expected the v3 mix');
        return mix;
      })
      .catch((error: unknown) => {
        this.index = undefined;
        throw error;
      }));
  }

  private async bytes(slot: Slot): Promise<ArrayBuffer> {
    if ('file' in slot) {
      if (!slot.file.startsWith('audio-v3/') || !Object.hasOwn(ART, slot.file) || !ART[slot.file][0].endsWith('.wav'))
        throw Error('Unknown audio file');
      return this.load(slot.file);
    }
    const pack = await (this.pack ??= this.load('audio-v3/effects')
      .then((bytes) => {
        if (bytes.byteLength !== ART['audio-v3/effects'][2]) throw Error('Incomplete audio pack');
        return bytes;
      })
      .catch((error: unknown) => {
        this.pack = undefined;
        throw error;
      }));
    // Web Audio takes ownership of the input. Give it only this complete WAV.
    return pack.slice(slot.offset, slot.offset + slot.size);
  }

  private async resolve(mix: Mix, id: string): Promise<Sample | undefined> {
    const route = routeOf(mix, id);
    if (!route?.slot) return;
    const key = route.slot;
    const slot = mix.slots[key];
    if (!slot || !Object.hasOwn(mix.slots, key)) throw Error(`Unknown audio slot ${key}`);
    let pending = this.decoded.get(key);
    if (!pending) {
      pending = this.bytes(slot)
        .then((bytes) => this.audio.decodeAudioData(bytes))
        .catch((error: unknown) => {
          this.decoded.delete(key);
          throw error;
        });
      this.decoded.set(key, pending);
    }
    // Slot gain already includes the owner's dB adjustment.
    const sample = { buffer: await pending, gain: slot.gain * (route.gain ?? 1), rate: route.rate ?? 1 };
    this.samples.set(id, sample);
    return sample;
  }

  peek(id: string): Sample | undefined {
    return this.samples.get(id);
  }

  async buffer(id: string): Promise<Sample | undefined> {
    return this.peek(id) ?? this.resolve(await this.manifest(), id);
  }

  /** Warm just the mission effects. Music and room beds load as a scene asks for them. */
  async warm(): Promise<void> {
    const mix = await this.manifest();
    const names = Object.keys(mix.routes).filter((id) => /^orbit\.[^.]+$/.test(id));
    await Promise.all([...names, 'magout'].map((id) => this.resolve(mix, id)));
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
