// The sound sheet (sounds.json) by name: every sound the game plays, once, with what the player hears it for, its
// recording, how loud it is, what it does to the sounds round it and what cuts it short. The game, the sound check
// (tools/sound) and the owner's sound board (tools/sound/board) all read it, so what is set there is what is heard.
import type { Ground, Mood } from './planetMusic.ts';
import sheet from './sounds.json' with { type: 'json' };

/** A level in the sheet, dB, as the gain it is. */
export const gainOf = (level: number): number => 10 ** (level / 20);

/** A row's notes to the tools: any of these on a sound, `use` alone on the rest. The game is built without them
 *  (`vite.config.ts`), so no type of a row below has one. */
export interface Note {
  /** What the player hears it for. */
  readonly use: string;
  /** How loud the ear hears it, alone in the game's mix, LUFS: what `level` is set to give. This and the two below are
   *  what the sound check holds its recording to (`tools/sound/figures.test.ts`), so another put in its place fits. */
  readonly heard?: number;
  /** The most seconds it may take to hit, where a slow swell suits it: any other hits at once. */
  readonly hits?: number;
  /** The most seconds it may last, where what it is heard with is over by then. */
  readonly lasts?: number;
  /** Its recording does not fit yet, and waits for the owner's pick on the sound board. */
  readonly waits?: boolean;
}

export interface Sound {
  /** Its recording: a gun's own (`guns/`), the owner's Freesound pick of that name, or else the take of that name in
   *  the mixes. None where code builds the sound of several. */
  readonly recording?: string;
  /** Where it has several takes, how much over `level` each plays, dB, so the ear hears them alike. The second's name
   *  is its recording's and `.2`, and so on. Each time another plays, and all of them before any again. */
  readonly takes?: readonly number[];
  /** The speed its recording runs at, where not its own. */
  readonly rate?: number;
  /** How loud, dB over the level the rule brings every recording to (`page/soundMeasure.ts`). */
  readonly level: number;
  /** Level of the approved SFX 01 take keyed by this event. The old recording, rate and takes remain its fallback. */
  readonly sfx?: number;
  /** The least time between two of it, seconds. */
  readonly gap?: number;
  /** How far its speed strays either way, at random, as a share of its own. */
  readonly stray?: number;
  /** Its standing once too many sound at once: a higher one takes the place of a lower. */
  readonly rank?: number;
  /** It lifts a fight's drums. */
  readonly lifts?: boolean;
  /** It lowers the music, for this many seconds. */
  readonly ducks?: number;
  /** It is a warning or a big thing, heard whole four times as far off. */
  readonly far?: boolean;
  /** The sounds that cut it short, each by name or by how its name begins (`fire*`). */
  readonly stoppedBy?: readonly string[];
  /** The grounds of the planets it is heard on, or `any` planet's: it is fetched only as a mission on one begins. */
  readonly on?: readonly Ground[] | 'any';
  /** The sound that plays where the planet's music, which it is made with, cannot be. */
  readonly standIn?: string;
}

/** `table` with no names but its own, so none such as `constructor` is found in it. */
const bare = <Row>(table: object) => ({ __proto__: null, ...table }) as unknown as Record<string, Row>;

/** Every sound, by the name the game asks for it by. A name ending in `.flats` is that sound outside, on the flats. */
export const SOUNDS = bare<Sound>(Object.fromEntries(Object.values(sheet.sounds).flatMap(Object.entries<object>)));

/** The approved take belongs to an event, even when two events used to play the same recording. */
export const selected = (name: string): string | undefined =>
  SOUNDS[name]?.sfx === undefined ? undefined : 'sfx/' + name;

/** The recordings a sound plays one of. */
export const takesOf = ({ recording, takes = [0] }: Pick<Sound, 'recording' | 'takes'>): readonly string[] =>
  recording ? [...takes.keys()].map((index) => recording + (index ? `.${index + 1}` : '')) : [];

/** The sounds only a mission on a planet of the ground `ground` needs, or on any planet. */
export const soundsOn = (ground?: Ground): string[] =>
  Object.keys(SOUNDS).filter((name) => {
    const { on } = SOUNDS[name]!;
    return on && (!ground || on === 'any' || on.includes(ground));
  });

/** What a sound the sheet does not name plays by. */
const PLAIN: Sound = { level: 4.82 };

/** The sheet's line for the sound `name`: a blade's has no maker there. */
export const soundOf = (name: string): Sound =>
  SOUNDS[name] ?? SOUNDS[name.replace(/(?:Crimson|Jovian|Saturnian|Dorset)$/, '')] ?? PLAIN;

/** Whether the recording `id` is one of a gun's, fetched only once such a gun is in play (`game/gunTrack.ts`). */
export const ofGun = (id: string): boolean => id.startsWith('guns/');

/** Single rounds, including the four starter guns and the handheld Gatling. Reloads, charge and
 * spin-down keep the regular effect clock. The firing clock is separate for each nearby shooter. */
const issueShots = new Set(['plasma', 'gun', 'beam', 'auto', 'gatling']);
export const gunReport = (name: string) =>
  issueShots.has(name) || (name.startsWith('fire') && !!SOUNDS[name]?.recording?.startsWith('guns/'));

/** A sound inside a recorder's or a radio's line, as its script asks for it. */
export interface Recorded {
  /** A `dialogue.` pick plays whole, at its own level. Any other is a short edit of the game's own sound. */
  readonly recording: string;
  /** Its length, seconds, which the caption's clock needs before the page fetches it. */
  readonly seconds: number;
  readonly level: number;
}
export type Take = keyof typeof sheet.recorded;
export const RECORDED: Readonly<Record<Take, Recorded>> = sheet.recorded;

/** A scene's music. */
export interface Cue {
  /** The room heard under it, of ROOMS. */
  readonly room: string;
  /** Change in the room level, in dB, for this scene alone. */
  readonly roomTrim?: number;
  /** How loud, dB. */
  readonly level?: number;
  /** The piece it plays: a track of the first album, or one the game's own code composes. */
  readonly piece?: string;
  /** It plays from its first bar: with its film's first frame, or on the next beat or bar line of the music it ends,
   *  so none is cut short. One without goes on from the bar the music before it had come to. */
  readonly starts?: 'film' | 'beat' | 'bar';
  /** It opens on a blow, which lands whole: only the music before it fades. */
  readonly whole?: boolean;
  /** It plays once through, not round and round. */
  readonly once?: boolean;
  /** `room`: no music, only the room. */
  readonly plays?: 'room';
  /** It is a fight, whose music lifts with the action. */
  readonly fight?: boolean;
  /** It is inside the wreck: moving between two of these keeps the same encounter's sounds. */
  readonly inside?: boolean;
  /** Its crossfade, seconds, where a cut has its own timing. */
  readonly fade?: number;
  /** The seconds from one of its beats to the next, where it does not keep the score's own time. */
  readonly beat?: number;
  /** The length of the loop and how far into it a mission brings the player back, in four-beat bars. */
  readonly returns?: { readonly bars: number; readonly 'mission.won': number; readonly 'mission.lost': number };
  /** On a mission, how the planet's own music (`music/`) plays there, and the cue whose piece stands in for it until
   *  it is made. */
  readonly mood?: Mood;
  readonly standIn?: string;
}
export const MUSIC = bare<Cue>(sheet.music);

/** A room's own sound, and how much of the effects it sends back as echoes. */
export interface Room {
  readonly sfx?: number;
  readonly level: number;
  readonly echo: number;
  /** It is under the open sky, where the feet and the guns have their outdoor sounds. */
  readonly outside?: boolean;
  /** It has no recording of its own: the game tells the page what is heard there. */
  readonly told?: boolean;
}
export const ROOMS = bare<Room>(sheet.rooms);
