// What the films of the intro's finale sound like, each on its own clock: the drive out of the yard, the Axis, and
// those aboard the vessel. The game's film follower (game/heldTrack.ts) tells the page.
import type { HeldSound } from '../../platform/strikeSounds.ts';
import type { MissionState } from '../../rules/mission.ts';
import type { VehicleState } from '../../rules/vehicles.ts';
import { axisSound } from './axisSound.ts';
import { departSound } from './departSound.ts';
import { boardingSound, foundriesSound, meetingSound } from './vesselSound.ts';

/** A sound of a film: its name, its side, from -1, left, to 1, and how much of its level. */
export type Heard = readonly [voice: string, pan: number, gain: number];
export type Ear = Readonly<Record<'x' | 'z' | 'yaw', number>>;
/** A vehicle heard rolling, from where, and whether from inside it. */
export type Rolling = readonly [car: VehicleState, ear: Ear, own: boolean];

export interface FilmSound {
  /** Each sound at its second. */
  readonly moments: readonly (readonly [at: number, ...heard: Heard])[];
  /** Whoever walks in it: their steps between two of its seconds. */
  readonly steps?: (from: number, to: number) => readonly Heard[];
  /** What goes on under it `u` seconds in. */
  readonly held?: (u: number) => HeldSound[];
  /** What rolls in it. */
  readonly rolling?: (run: Pick<MissionState, 'age' | 'p' | 'vehicles' | 'pursuit'>) => readonly Rolling[];
}

const films: Readonly<Record<string, FilmSound>> = {
  depart: departSound,
  axis: axisSound,
  boarding: boardingSound,
  foundries: foundriesSound,
  meeting: meetingSound,
};

/** How `step`'s film sounds, where it is one of these. */
export const filmSound = (step: string): FilmSound | undefined => films[step];

/** The film's sounds that begin after `from`, up to `to`. */
export const heardBetween = (film: FilmSound, from: number, to: number): readonly Heard[] => [
  ...film.moments.filter(([at]) => from < at && to >= at).map(([, ...heard]) => heard),
  ...(film.steps?.(from, to) ?? []),
];
