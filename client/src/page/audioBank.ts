// The game's sound bank. Files are addressed by hash, onsets by simulation event.
import { shapeTake } from './shapeTake.ts';
import { primeSfx, sfxBank, sfxBytes, sfxHere } from './sfx.ts';
import { passage, together } from './passage.ts';
import { clockedBuffer } from './clockedBuffer.ts';
import { mastiffSounds } from './mastiffSound.ts';
import { flickerSounds } from './flickerSound.ts';
import { fletcherSound } from './fletcherSound.ts';
import { pantherSound } from './pantherSound.ts';
import { ART, type ArtName } from '../platform/art.ts';
import { ArtNotLoaded, fetchArt } from '../platform/fetchArt.ts';
import type { Ground } from '../platform/planetMusic.ts';
import { gunReport, MUSIC, ofGun, ROOMS, selected, soundOf, SOUNDS, takesOf } from '../platform/soundSheet.ts';
import { STRIKE_SOUNDS } from '../platform/strikeSounds.ts';

export type LoadAudio = (name: ArtName) => Promise<ArrayBuffer>;
export async function fetchAudio(name: ArtName): Promise<ArrayBuffer> {
  return (await fetchArt(name)).arrayBuffer();
}
/** What the crossing and the survey play first: the mission's index, its effects, the title's music and its bridge's
 *  hum, the convoy's thruster and the full outdoor ambience. */
const EARLY = [
  'audio-v3/index',
  'audio-v3/effects',
  'album/title',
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
  for (const [name, bytes] of ahead) bytes.catch(() => ahead.delete(name));
  const first: LoadAudio = (name) => {
    const bytes = ahead.get(name);
    ahead.delete(name);
    return bytes ?? load(name);
  };
  if (early === EARLY) primeSfx(first, load);
  return first;
}

// The playback path retries a failed read or decode once with fresh bytes, but not a file of the art given up on,
// which has had its second try. Put the retry inside the shared promise so aliases and warm-up cannot each open a
// request.
export async function retryAudio<T>(read: () => Promise<T>, retry: boolean): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!retry || error instanceof ArtNotLoaded) throw error;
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
  readonly approved?: boolean;
  readonly buffer: AudioBuffer;
  readonly gain: number;
  /** A take's gain where it is used, apart from its file's level: a one-shot plays by the rule (`soundMeasure.ts`)
   *  and this, where a sound built of several plays by its `gain`. */
  readonly route?: number;
  readonly rate: number;
  /** A take built while one of its parts failed to load: it plays, and the next ask builds it again. */
  readonly partial?: boolean;
}

// The effects and rooms are the v3 mix's. The wreck's hull contacts, and the level and loop of the flight over Raum's
// room, come from the studio's index, and the music from files of its own.
/** The flight over Raum's room: the open air the owner picked for it alone, in the place of the studio's loop. */
export const SURVEY_ROOM = 'survey.room';
const OUTDOORS = 'orbit.room.flats';
/** The recordings the sheet's sounds play. One the owner picked on Freesound is a file of its own. */
const recordings = () => new Set(Object.values(SOUNDS).flatMap(takesOf));
/** Those every player hears. A strike's own are fetched by a mission it can be called in (`strikeSound.ts`), and a
 *  gun's once it is in play. */
const recordingsFor = (name: string, approved: boolean) => {
  const id = approved && selected(name);
  return id ? [id] : takesOf(soundOf(name));
};
const everyones = (approved: boolean, which: (name: string) => unknown = () => true) =>
  Object.keys(SOUNDS)
    .filter((name) => !STRIKE_SOUNDS.has(name) && !SOUNDS[name]!.on && which(name))
    .flatMap((name) => recordingsFor(name, approved))
    .filter((id) => !ofGun(id));
// The two original Axis transients are separate from the shared guns, blasts and debris.
const pickOf = (id: string) =>
  id === 'axis/pressure' || id === 'axis/front' || id.startsWith('air/') || ofGun(id) ? id : 'freesound/' + id;
const picked = (id: string) => Object.hasOwn(ART, pickOf(id)) && recordings().has(id);
/** The first sounds a run needs, whose recordings are readied before the long collapses, which would otherwise hold the
 *  decoders ahead of the first footfall; and what the flight over Raum passes, by its names in the mix. */
const FIRST = ['flyby', 'click', 'comm', 'convoy', 'step', 'rise', 'equip', 'buzz', 'auto', 'plasma', 'beam', 'gun'];
// prettier-ignore
const PASSED = [
  'orbit.convoy', 'panther.drive', 'panther.tyres', 'orbit.plasma', 'orbit.auto', 'orbit.blast', 'hull.wireSnap',
];
/** The menus' sounds play on their own context (`panelSound.ts`), and a Flicker's come in one sheet as it nears. */
const ELSEWHERE = /^(?:menu\.|court\.(?:buy|refuse)$|orbit\.flicker)/;
/** Whole-bar masters from the score pack. Their own sample boundaries give the loop. */
const COMPOSED = 'music/';
/** What may follow each cue, readied while it plays: the rooms, and the cues whose pieces they are. */
const NEXT: Readonly<Record<string, readonly [rooms: readonly string[], cues: readonly string[]]>> = {
  title: [[SURVEY_ROOM], ['survey']],
  survey: [['orbit.room.gallery'], ['wreck']],
  signal: [['orbit.room.vault'], ['hunt', 'pumps', 'quarantine']],
  triage: [['orbit.room.vault'], ['hunt', 'pumps', 'quarantine']],
  // A checkpoint can start immediately outside Quarantine.
  pumps: [[], ['quarantine']],
  mend: [[], ['depart', 'chase']],
  // The wash uses the planet's recordings of water. Each road checkpoint can be entered directly.
  depart: [
    ['air.rain', 'air.surf'],
    ['chase', 'tank'],
  ],
  chase: [
    ['air.rain', 'air.surf'],
    ['tank', 'axis'],
  ],
  tank: [['air.rain', 'air.surf'], ['axis']],
  axis: [['orbit.room.bridge'], ['elegy', 'vessel']],
  elegy: [[], ['vessel', 'terms']],
  terms: [[], ['vessel']],
};
/** The first album's tracks (tools/stargrim/derive_album.py), with the seconds each goes round in. */
// prettier-ignore
const ALBUM: Readonly<Record<string, number>> = {
  'album/title': 19.2, 'album/survey': 19.2, 'album/wreck': 19.2, 'album/identity': 38.4, 'album/signal': 19.2,
  'album/hunt': 38.4, 'album/bulwark': 38.4, 'album/release': 19.2, 'album/sky': 19.2, 'album/siege': 38.4,
};
/** The one track of the album still to be heard once the campaign's last film is over, and the cues from there on. */
const KEPT = 'album/title';
const AFTER = ['terms', 'vessel'];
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
  private readonly sheets = new Map<ArtName, Promise<void>>();
  private formation: Promise<Sample | undefined> | undefined;
  /** The bank of approved takes failed as the sounds were readied. */
  private lacking = false;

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
    const pick = pickOf(named === id ? route.slot : named);
    const chosen = Object.hasOwn(ART, pick);
    const key = chosen ? pick : from + ':' + route.slot;
    let pending = this.decoded.get(key);
    if (!pending) {
      pending = retryAudio(async () => {
        const bytes = await (chosen ? this.load(pick as ArtName) : this.bytes(slot, from));
        const pcm = await this.audio.decodeAudioData(bytes);
        return slot.loop ? clockedBuffer(pcm, slot.loop) : pcm;
      }, this.recover).catch((error: unknown) => {
        this.decoded.delete(key);
        throw error;
      });
      this.decoded.set(key, pending);
    }
    // Slot gain already includes the owner's dB adjustment; the music and the loops play by it, a one-shot by the rule
    // and its level in the sound sheet.
    const own = route.gain ?? 1;
    let sample: Sample = {
      buffer: await pending,
      gain: slot.gain * own,
      route: own,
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

  /** Retain just the landscape this mission needs. An old pending decode cannot reinsert itself
   *  after its promise has been removed. Held loops keep their own samples through the fade. */
  landscape(ground?: Ground): void {
    for (const key of this.decoded.keys()) {
      const prefix = key.startsWith('sfx/air.land.') ? 'sfx/air.land.' : 'air/';
      if (!key.startsWith(prefix) || key === prefix + ground) continue;
      this.decoded.delete(key);
      this.samples.delete(key);
    }
  }

  peek(id: string): Sample | undefined {
    return this.samples.get(id === 'sfx/bwDeathR' ? 'sfx/bwDeath' : id);
  }

  /** If only part of the gun has loaded, play a ready take of this very shot at its own level.
   * Keep warming the chosen take, without starting it late over a later shot. */
  take(name: string, selected: string | undefined, ids: readonly string[]): string | undefined {
    if (!selected || !gunReport(name) || this.peek(selected)) return selected;
    const warm = ids.find((id) => this.peek(id));
    if (!warm) return selected;
    void this.buffer(selected).catch(() => undefined);
    return warm;
  }

  /** Fetches and decodes the takes of the sounds `names`. One that fails is asked for again as it is to play. */
  ready(names: readonly string[]): void {
    for (const name of names) {
      const old = () => {
        for (const id of takesOf(soundOf(name))) void this.buffer(id).catch(() => undefined);
      };
      const id = selected(name);
      if (id) void this.approved(id).then((take) => take ?? old());
      else old();
    }
  }

  /** The approved take `id`, or nothing while its bank downloads or is offline: the old recording plays then. It is
   *  asked for all the same, for the next time. */
  async approved(id: string): Promise<Sample | undefined> {
    const take = this.buffer(id).catch(() => undefined);
    if (!(await sfxHere(this.load))) return undefined;
    // The bank is back. A held loop plays only what is in hand, so all its takes are readied, not just this one.
    if (this.lacking) void this.warm().catch(() => undefined);
    return take;
  }

  /** A room keeps its original bed until the new bank is in hand. Open country already has biome audio. */
  async room(name: string): Promise<Sample | undefined> {
    const id = ROOMS[name]?.sfx === undefined ? undefined : 'sfx/room.' + name;
    if (ROOMS[name]?.told) return id ? this.buffer(id).catch(() => undefined) : undefined;
    return (id && (await this.approved(id))) || this.buffer('orbit.room.' + name);
  }
  async buffer(id: string): Promise<Sample | undefined> {
    const sample = this.peek(id);
    if (sample && !sample.partial) return sample;
    if (id.startsWith('sfx/')) {
      const key = id === 'sfx/bwDeathR' ? 'sfx/bwDeath' : id;
      let pending = this.decoded.get(key);
      if (!pending) {
        pending = sfxBytes(this.load, key.slice(4))
          .then((bytes) => this.audio.decodeAudioData(bytes))
          .then((pcm) => shapeTake(this.audio, key.slice(4), pcm))
          .catch((error: unknown) => {
            if (this.decoded.get(key) === pending) this.decoded.delete(key);
            throw error;
          });
        this.decoded.set(key, pending);
      }
      const take = { buffer: await pending, gain: 1, rate: 1, approved: true };
      if (this.decoded.get(key) === pending) this.samples.set(key, take);
      return take;
    }
    const mech = id.startsWith('mastiff.');
    if (mech || id.startsWith('orbit.flicker')) {
      const name = mech ? 'mission/mastiff/voice' : 'mission/flicker/voice';
      const unpack = mech ? mastiffSounds : flickerSounds;
      // The entire sheet is one request. Concurrent takes wait on the same retry and publish together.
      if (!this.sheets.has(name)) {
        this.sheets.set(
          name,
          retryAudio(async () => {
            const calls = unpack(this.audio, await this.load(name));
            for (const [key, call] of calls) this.samples.set(key, call);
          }, this.recover).catch((error: unknown) => {
            this.sheets.delete(name);
            throw error;
          }),
        );
      }
      await this.sheets.get(name);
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
    const seconds = Object.hasOwn(ALBUM, id) ? ALBUM[id] : undefined;
    if (seconds) return this.own(id, id, seconds);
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
    if (picked(id)) return this.own(id, pickOf(id));
    if (id.startsWith(COMPOSED)) return this.own(id, id);
    const [mix, from] = await this.mixOf(id);
    return this.resolve(mix, from, id);
  }

  /** A file of its own, which needs no mix: the owner's pick for a sound, or music. A track of the album is cut to the
   *  `seconds` it goes round in, and a fight's plays with its drums, a second file. */
  private async own(id: string, name: string, seconds?: number): Promise<Sample | undefined> {
    if (!Object.hasOwn(ART, name)) return undefined;
    let pending = this.decoded.get(name);
    if (!pending) {
      const read = async (file: string) => this.audio.decodeAudioData(await this.load(file as ArtName));
      const parts = [name, name + '.drums'].filter((file) => Object.hasOwn(ART, file));
      pending = retryAudio(
        async () =>
          seconds
            ? together(await Promise.all(parts.map(async (part) => passage(this.audio, await read(part), seconds))))
            : read(name),
        this.recover,
      ).catch((error: unknown) => {
        if (this.decoded.get(name) === pending) this.decoded.delete(name);
        throw error;
      });
      this.decoded.set(name, pending);
    }
    const sample = { buffer: await pending, gain: 1, rate: 1 };
    // A skip can retire a film while it is still decoding, even start another visit before this one finishes.
    if (this.decoded.get(name) === pending) this.samples.set(id, sample);
    return sample;
  }

  /** Decode only the next shot's long takes while this one plays. Keep speculative failures out of the active scene
   *  and retry on demand. Music takes megabytes decoded, so a composed piece that neither plays now nor comes next is
   *  let go, and the album with it once the campaign is over. */
  ahead(cue: string, from: string): void {
    const [rooms, cues] = NEXT[cue] ?? [[], []];
    const pieces = cues.map((name) => MUSIC[name]?.piece);
    // The editor plays the deck theme between the two films. Keep the Foundries ready through it, then release
    // them after the pledge. An ordinary visit to the deck never needs their file.
    if (from === 'elegy' && cue === 'vessel') pieces.push(MUSIC.terms?.piece);
    const over = (key: string) =>
      key.startsWith(COMPOSED)
        ? key !== MUSIC[cue]?.piece && !pieces.includes(key)
        : AFTER.includes(cue) && Object.hasOwn(ALBUM, key) && key !== KEPT;
    for (const key of this.decoded.keys())
      if (over(key)) {
        this.decoded.delete(key);
        this.samples.delete(key);
      }
    for (const key of [...rooms, ...pieces]) {
      if (!key) continue;
      const read = key.startsWith('orbit.room.') ? this.room(key.slice(11)) : this.buffer(key);
      void read.catch(() => undefined);
    }
  }

  /** Warm just the mission effects. Music and room beds load as a scene asks for them. */
  async warm(): Promise<void> {
    this.lacking = false;
    // Keep the first footfall and gunfire independent of a slow or missing hull index.
    // Both manifests can arrive in parallel, with at most five decodes in flight.
    const failed: string[] = [];
    const request = (id: Index) =>
      this.manifest(id).then(
        () => true,
        () => {
          failed.push(id);
          return false;
        },
      );
    const hull = request('studio/index');
    const mix = request('audio-v3/index');
    const pack = sfxBank(this.load).then(
      () => true,
      () => false,
    );
    const mixed = await mix;
    const fill = async (ids: string[], from: boolean) => {
      const wanted = ids.filter((id) => from || picked(id) || id.startsWith('sfx/'));
      const next = async () => {
        for (let id = wanted.shift(); id; id = wanted.shift()) {
          const mine = id;
          await this.buffer(mine).catch(() => failed.push(mine));
        }
      };
      await Promise.all(Array.from({ length: 5 }, next));
    };
    const contact = (id: string) => id.startsWith('hull.');
    const readied = new Set<string>();
    const ready = async (ids: string[]) => {
      const fresh = [...new Set(ids)].filter((id) => !readied.has(id) && !ELSEWHERE.test(id.replace(/^sfx\//, '')));
      for (const id of fresh) readied.add(id);
      await fill(
        fresh.filter((id) => !contact(id)),
        mixed,
      );
      await fill(fresh.filter(contact), await hull);
    };
    // A slow bank download holds up neither the first footfall and gunfire nor a sound that has no take in it.
    const here = await sfxHere(this.load);
    const first = FIRST.flatMap((name) => recordingsFor(name, here));
    await ready([...first, ...PASSED, ...everyones(here, (name) => here || !selected(name))]);
    const approved = here || (await pack);
    this.lacking = !approved;
    if (!here) await ready(everyones(approved));
    if (failed.length) throw Error('Unavailable effects: ' + failed.join(', '));
  }
}
