// The game's sound bank. Files are addressed by hash, onsets by simulation event.
import { passage } from './passage.ts';
import { clockedBuffer } from './clockedBuffer.ts';
import { flickerSounds } from './flickerSound.ts';
import { fletcherSound } from './fletcherSound.ts';
import { pantherSound } from './pantherSound.ts';
import { ART, artAt, type ArtName } from '../platform/art.ts';
import { TURNED_DOWN } from './scoreTables.ts';

export type LoadAudio = (name: ArtName) => Promise<ArrayBuffer>;
export async function fetchAudio(name: ArtName): Promise<ArrayBuffer> {
  // A stalled connection must not pin a failed slot or one of the five prefetch lanes; a big file is given the time to
  // arrive at 400 kbit/s (50 bytes a millisecond), as a phone's link may give.
  const timeout = 12_000 + ART[name][2] / 50;
  const signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeout) : undefined;
  const answer = await fetch(artAt(name), signal ? { signal } : undefined);
  if (!answer.ok) throw new Error(`${name} was not fetched: ${answer.status}`);
  return answer.arrayBuffer();
}
/** What the crossing and the survey play first: the mission's index, its effects, the title's theme and its bridge's
 *  hum, the convoy's thruster and the full outdoor ambience. */
const EARLY = [
  'audio-v3/index',
  'audio-v3/effects',
  'audio-v3/theme-title',
  'freesound/hum',
  'audio-v3/thruster',
  'studio/index',
  'freesound/survey.room',
] as const;
/** A loader whose first sounds, `early`, start downloading now, as the page opens, not at the title's start, which the
 *  crossing's flyby comes with: an effect arriving after its moment is dropped, and the effects are 2 MB. */
export function loadEarly(load: LoadAudio = fetchAudio, early: readonly ArtName[] = EARLY): LoadAudio {
  const ahead = new Map<ArtName, Promise<ArrayBuffer>>(early.map((name) => [name, load(name)]));
  // A failed download is fetched again when it is asked for.
  for (const bytes of ahead.values()) bytes.catch(() => undefined);
  return (name) => {
    const bytes = ahead.get(name);
    ahead.delete(name);
    return bytes ?? load(name);
  };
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

type Slot = { readonly gain: number; readonly loop?: number } & (
  { readonly offset: number; readonly size: number } | { readonly file: ArtName }
);
interface Route {
  readonly slot: string | null;
  readonly gain?: number;
  readonly rate?: number;
}
interface Mix {
  readonly revision: number;
  readonly slots: Readonly<Record<string, Slot>>;
  readonly routes: Readonly<Record<string, Route>>;
}
export interface Sample {
  readonly buffer: AudioBuffer;
  readonly gain: number;
  /** A take's gain where it is used, apart from its file's level: a one-shot plays by the rule (`soundMeasure.ts`)
   *  and this, where a sound built of several plays by its `gain`. */
  readonly route?: number;
  /** The rule's level for it where its own recording does not set it: a fall's, from all its directions. */
  readonly level?: number;
  readonly rate: number;
  /** A take built while one of its parts failed to load: it plays, and the next ask builds it again. */
  readonly partial?: boolean;
}

// First Lights and the picked effects share the v3 index. The flight over Raum's outdoor loop and
// the wreck's hull contacts come from the studio, independently of the music routes.
/** The flight over Raum's room: the open air the owner picked for it alone, in the place of the studio's loop. */
export const SURVEY_ROOM = 'survey.room';
const OUTDOORS = 'orbit.room.flats';
/** The moments the game tells the score of that no rule sends a sound for. */
export const MOMENT = /^(?:court\.(?:hold|step|ward)$|(?:fight|foe|loot|move)\.)/;
/** The Iron Vow's own theme, composed as the game is deployed (tools/stargrim/derive_vessel.py). */
const VESSEL = 'orbit.score.vessel.0';
const INDEXES = { 'audio-v3/index': 3, 'studio/index': 15 } as const;
type Index = keyof typeof INDEXES;
type Decoder = Pick<BaseAudioContext, 'decodeAudioData' | 'createBuffer'>;
const FROM = { 'audio-v3/index': 'audio-v3/', 'studio/index': 'studio/' } as const;

function routeOf(mix: Mix, id: string): Route | undefined {
  if (Object.hasOwn(mix.routes, id)) return mix.routes[id];
  if (Object.hasOwn(mix.slots, id)) return { slot: id };
  return undefined;
}

/** One bank per page context. A failed load is retryable and unrelated sounds remain available. */
export class AudioBank {
  private readonly load: LoadAudio;
  private readonly recover: boolean;
  private readonly audio: Decoder;
  private readonly indexes = new Map<Index, Promise<Mix>>();
  private pack: Promise<ArrayBuffer> | undefined;
  private readonly decoded = new Map<string, Promise<AudioBuffer>>();
  private readonly samples = new Map<string, Sample>();
  private assembling: Promise<Sample> | undefined;
  private flicker: Promise<void> | undefined;
  private formation: Promise<Sample | undefined> | undefined;

  constructor(audio: Decoder, load: LoadAudio, recover = false) {
    this.audio = audio;
    this.load = load;
    this.recover = recover;
  }

  get count(): number {
    return this.decoded.size;
  }

  private manifest(name: Index = 'audio-v3/index'): Promise<Mix> {
    let index = this.indexes.get(name);
    if (!index) {
      index = retryAudio(() => this.load(name), this.recover).then((bytes) => {
        const mix = JSON.parse(new TextDecoder().decode(bytes)) as Mix;
        if (mix.revision !== INDEXES[name] || !mix.slots || !mix.routes)
          throw Error(`Expected the v${INDEXES[name]} mix`);
        return mix;
      });
      const mine = index;
      void mine.catch(() => {
        if (this.indexes.get(name) === mine) this.indexes.delete(name);
      });
      this.indexes.set(name, index);
    }
    return index;
  }

  /** The mix that has `id`: the v3 mix, or for a hull contact it has no take for, the v15 studio's. */
  private async mixOf(id: string): Promise<readonly [Mix, Index]> {
    const owner = await this.manifest();
    if (routeOf(owner, id) || !id.startsWith('hull.')) return [owner, 'audio-v3/index'];
    return [await this.manifest('studio/index'), 'studio/index'];
  }

  private async bytes(slot: Slot, from: Index): Promise<ArrayBuffer> {
    if ('file' in slot) {
      if (!slot.file.startsWith(FROM[from]) || !Object.hasOwn(ART, slot.file)) throw Error('Unknown audio file');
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

  /** `named` names the sample when its route is shared, as the flight over Raum's room is with the sky's. */
  private async resolve(mix: Mix, from: Index, id: string, named = id): Promise<Sample | undefined> {
    const route = routeOf(mix, id);
    if (!route?.slot) return;
    const slot = mix.slots[route.slot];
    if (!slot || !Object.hasOwn(mix.slots, route.slot)) throw Error(`Unknown audio slot ${route.slot}`);
    // The owner's Freesound pick for a slot plays in its take's place, cut to the take's loudness.
    const pick = 'freesound/' + (named === id ? route.slot : named);
    const picked = Object.hasOwn(ART, pick);
    const key = picked ? pick : from + ':' + route.slot;
    let pending = this.decoded.get(key);
    if (!pending) {
      pending = retryAudio(async () => {
        const bytes = await (picked ? this.load(pick as ArtName) : this.bytes(slot, from));
        const pcm = await this.audio.decodeAudioData(bytes);
        return slot.loop ? clockedBuffer(pcm, slot.loop) : pcm;
      }, this.recover).catch((error: unknown) => {
        this.decoded.delete(key);
        throw error;
      });
      this.decoded.set(key, pending);
    }
    // Slot gain already includes the owner's dB adjustment; the music and the loops play by it, a one-shot by the rule
    // and those of the owner's turn-downs that still hold.
    const own = route.gain ?? 1;
    const down =
      from === 'audio-v3/index' && !/^orbit\.(?:reload|bwWindup$)/.test(id) && Object.hasOwn(TURNED_DOWN, route.slot)
        ? TURNED_DOWN[route.slot]!
        : 0;
    let sample: Sample = {
      buffer: await pending,
      gain: slot.gain * own,
      route: own * 10 ** (down / 20),
      rate: route.rate ?? 1,
    };
    if (id === 'orbit.strafe') {
      this.assembling ??= fletcherSound(this.audio, this, sample).catch((error: unknown) => {
        this.assembling = undefined;
        throw error;
      });
      sample = await this.assembling;
      if (sample.partial) this.assembling = undefined;
    }
    this.samples.set(named, sample);
    return sample;
  }

  peek(id: string): Sample | undefined {
    return this.samples.get(id);
  }

  async buffer(id: string): Promise<Sample | undefined> {
    const sample = this.peek(id);
    if (sample && !sample.partial) return sample;
    if (id.startsWith('orbit.flicker')) {
      // One sheet for the whole encounter. Share the pending fetch and publish only complete takes.
      this.flicker ??= retryAudio(async () => {
        const calls = flickerSounds(this.audio, await this.load('mission/flicker/voice'));
        for (const [key, call] of calls) this.samples.set(key, call);
      }, this.recover).catch((error: unknown) => {
        this.flicker = undefined;
        throw error;
      });
      await this.flicker;
      return this.peek(id);
    }
    if (id === 'orbit.panthers') {
      this.formation ??= pantherSound(this.audio, this)
        .then((take) => {
          if (take) this.samples.set(id, take);
          if (!take || take.partial) this.formation = undefined;
          return take;
        })
        .catch((error: unknown) => {
          this.formation = undefined;
          throw error;
        });
      return this.formation;
    }
    if (id === 'v6/signal' || id === 'v6/wreck') {
      let pending = this.decoded.get(id);
      if (!pending) {
        pending = retryAudio(
          async () => passage(this.audio, await this.audio.decodeAudioData(await this.load(id))),
          this.recover,
        ).catch((error: unknown) => {
          this.decoded.delete(id);
          throw error;
        });
        this.decoded.set(id, pending);
      }
      const take = { buffer: await pending, gain: 1, rate: 1 };
      this.samples.set(id, take);
      return take;
    }
    // A failed download leaves the v3 outdoor room while the next gesture retries the pick.
    if (id === SURVEY_ROOM) {
      try {
        const room = await this.resolve(await this.manifest('studio/index'), 'studio/index', OUTDOORS, id);
        if (room) return room;
      } catch (error) {
        const fallback = await this.resolve(await this.manifest(), 'audio-v3/index', OUTDOORS);
        if (!fallback) throw error;
        const partial = { ...fallback, partial: true };
        this.samples.set(id, partial);
        return partial;
      }
    }
    if (MOMENT.test(id)) return this.own(id, 'freesound/' + id);
    if (id === VESSEL) return this.own(id, 'music/vessel');
    const [mix, from] = await this.mixOf(id);
    return this.resolve(mix, from, id);
  }

  /** A file of its own the mix has no take or level for: the owner's pick for a moment that had no sound before it,
   *  or the vessel's theme. */
  private async own(id: string, name: string): Promise<Sample | undefined> {
    if (!Object.hasOwn(ART, name)) return undefined;
    let pending = this.decoded.get(name);
    if (!pending) {
      pending = retryAudio(
        async () => this.audio.decodeAudioData(await this.load(name as ArtName)),
        this.recover,
      ).catch((error: unknown) => {
        this.decoded.delete(name);
        throw error;
      });
      this.decoded.set(name, pending);
    }
    const sample = { buffer: await pending, gain: 1, rate: 1 };
    this.samples.set(id, sample);
    return sample;
  }

  /** Decode only the next shot's long takes while this one plays. Keep speculative failures
   *  out of the active scene and retry on demand. */
  ahead(cue: string): void {
    const next =
      cue === 'title'
        ? [SURVEY_ROOM, 'orbit.score.survey.0']
        : cue === 'survey'
          ? ['orbit.room.gallery', 'orbit.score.wreck.0']
          : cue === 'signal' || cue === 'triage'
            ? ['orbit.room.vault', 'orbit.score.hunt.0', 'orbit.score.hunt.1', 'v6/signal', 'v6/wreck']
            : // A checkpoint can start immediately outside Quarantine.
              cue === 'pumps'
              ? ['v6/wreck']
              : cue === 'arrival'
                ? [VESSEL]
                : [];
    for (const key of next) void this.buffer(key).catch(() => undefined);
  }

  /** Warm just the mission effects. Music and room beds load as a scene asks for them. */
  async warm(): Promise<void> {
    // Keep the first footfall and gunfire independent of a slow or missing hull index.
    // Both manifests can arrive in parallel, with at most five decodes in flight.
    const failed: string[] = [];
    const request = (id: Index) =>
      this.manifest(id).catch(() => {
        failed.push(id);
        return undefined;
      });
    const hull = request('studio/index');
    const mix = await request('audio-v3/index');
    const fill = async (source: Mix, from: Index, ids: string[]) => {
      await Promise.all(
        Array.from({ length: 5 }, async () => {
          let id: string | undefined;
          while ((id = ids.shift())) {
            try {
              await this.resolve(source, from, id);
            } catch {
              failed.push(id);
            }
          }
        }),
      );
    };
    if (mix) {
      // First-frame interactions take priority over all of the long collapse
      // sounds, which otherwise occupy the decoders ahead of the first footfall.
      const early = [
        'orbit.flyby',
        'orbit.click',
        'orbit.comm',
        'orbit.convoy',
        'panther.drive',
        'panther.tyres',
        'orbit.metal',
        'orbit.rise',
        'orbit.equip',
        'orbit.buzz',
      ];
      const later = [
        'orbit.auto',
        'orbit.plasma',
        'orbit.beam',
        'orbit.gun',
        'magout',
        'scrape',
        'landing',
        'cloth',
        'boot',
      ];
      const oneShots = Object.keys(mix.routes).filter((id) => /^orbit\.[^.]+$/.test(id));
      const names = [...new Set([...early, ...later, ...oneShots])].filter((id) => routeOf(mix, id));
      // The longer stitched airstrike is prepared only at the exterior reveal.
      await fill(
        mix,
        'audio-v3/index',
        names.filter((id) => id !== 'orbit.strafe'),
      );
    }
    const moments = Object.keys(ART).map((name) => name.replace('freesound/', ''));
    await Promise.all(
      moments.filter((id) => MOMENT.test(id)).map((id) => this.own(id, 'freesound/' + id).catch(() => failed.push(id))),
    );
    const studio = await hull;
    if (studio)
      await fill(
        studio,
        'studio/index',
        Object.keys(studio.slots).filter((id) => id.startsWith('hull.')),
      );
    if (failed.length) throw Error('Unavailable effects: ' + failed.join(', '));
  }
}
