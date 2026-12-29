// What the game tells the page of a sound that goes on, and of a strike's; and the sheet's part that holds those.
import { gainOf } from './soundSheet.ts';
import sheet from './sounds.json' with { type: 'json' };

/** A sound that goes on for as long as what makes it, by the sheet's name `voice`; `id` tells it from others alike. */
export interface HeldSound {
  readonly id: string;
  /** Distant sounds follow ambience. The Axis uses the effects control without the motor's radio filter. */
  readonly bus?: 'ambience' | 'axis';
  readonly voice: string;
  /** How much of its own level, and how many times its own speed. */
  readonly gain: number;
  readonly rate: number;
  readonly pan: number;
  /** What is heard of it no higher than this, hertz: it is far off. */
  readonly cut?: number;
}

/** A strike's sound: a line of the sheet, or one the page builds of several (`page/strikeSound.ts`), `far` metres off
 *  and to the side `pan`, from -1, left, to 1. */
export interface StrikeSound {
  readonly voice: string;
  readonly far: number;
  readonly pan: number;
  readonly gain?: number;
  readonly rate?: number;
  /** The seconds until it is made; of a shell its fall, and of the jet until it is overhead. */
  readonly after?: number;
  /** The least time between two, seconds. */
  readonly gap?: number;
  /** At its own speed, never strayed from: something is timed to it. */
  readonly exact?: boolean;
}

const { sounds } = sheet;
const lines = [sounds['Airstrikes and orbital fire'], sounds['Ordnance weapons'], sounds['Called vehicles']].flatMap(
  Object.keys,
);
/** The sounds only a mission with ordnance needs. */
export const STRIKE_SOUNDS: ReadonlySet<string> = new Set(lines);
/** No sound of its own: it has the page fetch the Mastiff's, whose sheet is large and which few missions need. */
export const MASTIFF_SHEET: StrikeSound = { voice: 'mastiff.sheet', far: 0, pan: 0 };

/** The Fletcher's gun run: how many rounds it fires, and how many each second. */
export const GUN_RUN = { rounds: 156, rate: 65 } as const;
/** How much quieter what falls back is after a lesser blow than after a bomb. */
export const LESS = { orbital: gainOf(-2), beam: gainOf(-6) } as const;
