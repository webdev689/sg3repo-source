// Plays what the composer writes: every note on its instrument, each layer in the hall by itself and as loud as the ear
// should hear it, so the game can mix the layers as the fight goes.
import { part } from './arrange.ts';
import { BARS, type Layer, LAYERS, type Note, partBeats } from './compose.ts';
import { Hall, TAIL } from './hall.ts';
import { type SectionName, section, SECTIONS } from './sections.ts';
import { chanceOf, filter, heard, hertz, RATE, seedOf, silence, type Stereo, strength } from './sound.ts';
import { isBody, isDrum, strike, type StruckName } from './struck.ts';
import type { Theme } from './theme.ts';

/** How much of each player the hall hears. */
// prettier-ignore
const SENDS: Readonly<Record<SectionName | StruckName, number>> = {
  strings: 0.67, horn: 0.87, choir: 1.08, brass: 0.74, bow: 0.43, sub: 0.043, cello: 0.49, breath: 0.82, piano: 0.88,
  bell: 0.9, glass: 1.1, bar: 0.62, harp: 0.72, gong: 0.8, war: 0.63, tom: 0.72, rim: 0.72, kick: 0.18, pin: 0.43,
  march: 0.72, bass: 0.7, skin: 0.6, impact: 0.415, wash: 1.22, crash: 1.22, roll: 1.22, air: 1.22,
};
// Early reflections stay close on dry ground. The sea caves and the ice shelf carry the long return.
const ROOM: Readonly<Record<Theme['ground'], number>> = {
  spore: 0.36,
  frost: 0.52,
  cinder: 0.33,
  ocean: 0.51,
  desert: 0.32,
  crystal: 0.57,
  storm: 0.4,
};
/** How loud the ear hears each layer's loudest second, dB, before the game mixes them. */
const HEARD: Readonly<Record<Layer, number>> = { bed: -27, tune: -24.5, pulse: -26, fight: -20.5, last: -24 };
/** How far that may move a layer, dB, either way: a bar with one soft note in it stays soft. */
const MOVES = 5;

const isSection = (player: string): player is SectionName => Object.hasOwn(SECTIONS, player);
/** Notes kept once made, oldest first: a drum or a run's note comes back many times. No more than this many samples,
 *  32 MB of them: with fewer, most are made again for every part. */
const KEPT = 8_000_000;
const WAYS = 3;
class Shelf {
  private readonly made = new Map<string, Stereo>();
  private size = 0;

  get(key: string, make: () => Stereo): Stereo {
    const known = this.made.get(key);
    if (known) {
      this.made.delete(key);
      this.made.set(key, known);
      return known;
    }
    const sound = make();
    this.made.set(key, sound);
    this.size += 2 * sound[0].length;
    for (const [oldest, each] of this.made) {
      if (this.size <= KEPT || oldest === key) break;
      this.made.delete(oldest);
      this.size -= 2 * each[0].length;
    }
    return sound;
  }
}

/** One layer's sound, or silence where nobody plays in it. */
export type Layers = Readonly<Record<Layer, Stereo | null>>;
export interface Part {
  readonly index: number;
  /** Seconds until the next part comes in, under this one's ringing. */
  readonly seconds: number;
  readonly layers: Layers;
}

/** Adds `sound` to `to` from the sample `from`, at `level`. */
function lay(to: Stereo, sound: Stereo, from: number, level: number): void {
  for (const side of [0, 1] as const) {
    const [into, made] = [to[side], sound[side]],
      upTo = Math.min(made.length, into.length - from);
    for (let i = Math.max(0, -from); i < upTo; i++) into[from + i]! += made[i]! * level;
  }
}

/** The lowest notes of `sound` brought to stand in the middle. */
function centred([left, right]: Stereo): void {
  const wide = left.map((value, i) => (value - right[i]!) / 2);
  filter(filter(wide, 128), 128);
  for (let i = 0; i < wide.length; i++) {
    left[i]! -= wide[i]!;
    right[i]! += wide[i]!;
  }
}

/** A slow hand on what is louder than the rest of `sound`, which it turns down by a third of what it is over. It is for
 *  music that goes on: a short piece would lose its blow. */
function levelled(sound: Stereo): Stereo {
  const block = RATE / 100,
    count = Math.ceil(sound[0].length / block),
    loud = Array.from({ length: count }, (_none, k) =>
      strength(sound.map((side) => side.subarray(k * block, (k + 1) * block))),
    ),
    // What rings on after the last bar is no part of how loud the music is.
    whole = Math.sqrt(loud.reduce((sum, each) => sum + each ** 3, 0) / loud.reduce((sum, each) => sum + each, 1e-9)),
    hand = loud.map((_none, k) => {
      let [sum, weights] = [0, 0];
      for (let j = Math.max(-40, -k); j <= Math.min(40, count - 1 - k); j++) {
        const weight = 0.5 + 0.5 * Math.cos((Math.PI * j) / 41);
        sum += weight * loud[k + j]!;
        weights += weight;
      }
      return Math.max(sum / weights / (whole + 1e-9), 1.03) ** -0.32;
    });
  for (const side of sound)
    for (let i = 0; i < side.length; i++) {
      const k = Math.floor(i / block),
        next = hand[k + 1] ?? hand[k]!;
      side[i]! *= hand[k]! + ((next - hand[k]!) * (i - k * block)) / block;
    }
  return sound;
}

/** The master every sound of the music goes through, the soundtrack's own (tools/stargrim/scoreKit.cjs.in): no rumble,
 *  a top as open as the album's, the lowest notes in the middle and a soft ceiling. */
export function mastered(sound: Stereo, wanted: number, most = MOVES): Stereo {
  for (const side of sound) {
    filter(side, 27, true);
    const top = filter(side.slice(), 1200, true);
    for (let i = 0; i < side.length; i++) side[i]! += 0.58 * top[i]!;
  }
  centred(sound);
  const gain = 10 ** (Math.min(most, Math.max(-60, wanted - heard(sound))) / 20);
  for (const side of sound) for (let i = 0; i < side.length; i++) side[i] = 0.72 * Math.tanh((side[i]! * gain) / 0.72);
  return sound;
}

export class Renderer {
  private readonly shelf = new Shelf();
  private hall: Hall | undefined;
  private room = 0;

  /** A note as its player plays it. What is short and struck is kept in three takes, so none is heard twice running. */
  private play({ player, note, beats, pan, swell, fromPitch }: Note, beat: number, take: number): Stereo {
    const held = beats * beat,
      make = (seed: number) => {
        const chance = chanceOf(seedOf(seed, player));
        for (let i = 0; i < 4; i++) chance();
        return isSection(player)
          ? section(player, hertz(note), held, swell, pan, chance, fromPitch)
          : strike(player, hertz(note), held, pan, chance);
      };
    if (isDrum(player) || player === 'bow' || player === 'piano' || isBody(player)) {
      // Cache exact articulation. The first staccato or a bent pickup must never colour a later note.
      const way = take % WAYS,
        place = pan,
        pitched = isDrum(player) ? String(note) : `${note}:${held}:${swell}:${fromPitch ?? 'new'}`;
      return this.shelf.get(`${player}:${pitched}:${place}:${way}`, () => make(way * 104729 + note));
    }
    return make(take * 7919 + note);
  }

  /** `notes` played over `beats` of `beat` seconds, in the hall, with nothing done to their loudness. */
  sound(notes: readonly Note[], beat: number, beats: number, seed: number, wet = 0.4): Stereo {
    const rings = notes.reduce((most, note) => Math.max(most, note.at + note.beats), beats) * beat,
      count = Math.ceil((rings + 0.9 + TAIL) * RATE),
      [dry, sent] = [silence(count), silence(count)],
      chance = chanceOf(seed);
    for (const [i, note] of notes.entries()) {
      const sound = this.play(note, beat, i),
        // Nobody is exactly on the beat, and nobody is exactly as loud as they were.
        stray = isDrum(note.player) ? 0.004 : 0.009,
        from = Math.max(0, Math.round((note.at * beat + stray * (2 * chance() - 1)) * RATE)),
        level = note.level * (0.94 + 0.12 * chance());
      lay(dry, sound, from, level);
      lay(sent, sound, from, level * SENDS[note.player]);
    }
    if (!this.hall || this.room < count) [this.hall, this.room] = [new Hall(count), 2 ** Math.ceil(Math.log2(count))];
    this.hall.into(dry, sent, wet);
    return dry;
  }

  /** The part `index` of a mission's music, `last` with what the way out adds. */
  part(theme: Theme, seed: number, index: number, last = false): Part {
    const notes = part(theme, seed, index, last);
    const layers = Object.fromEntries(
      LAYERS.map((layer) => {
        const own = notes.filter((note) => note.layer === layer);
        if (!own.length) return [layer, null];
        return [
          layer,
          mastered(levelled(this.sound(own, theme.beat, partBeats, seed + index, ROOM[theme.ground])), HEARD[layer]),
        ];
      }),
    ) as Record<Layer, Stereo | null>;
    return { index, seconds: 4 * BARS * theme.beat, layers };
  }
}
