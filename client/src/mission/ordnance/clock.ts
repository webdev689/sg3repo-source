// When each call does what it does, on the clock of its throw. The picture, the readout and the sound all read it here;
// the rules say the same (`crates/mission/src/ordnance`).
import { mastiffs } from '../../../../shared/crew/hangar.ts';
import { GUN_RUN } from '../../platform/strikeSounds.ts';
import type { StrikeWork } from '../../rules/ordnance.ts';
import type { MastiffArms } from '../../rules/vehicles.ts';
import type { V } from './kit.ts';

/** The hand lets go, the beacon locks, and what the intro calls down arrives. */
export const callClock = { release: 0.66, land: 1.39, impact: 2.39 } as const;
/** The pieces' places in the rules' own list (`ordnance.rs`). */
export const PIECE = {
  boost: 4,
  ...{ artillery: 5, strafe: 6, beam: 7, barrage: 8, walking: 9, railcannon: 10 },
  ...{ flamethrower: 11, lobber: 12, pack: 13 },
  ...{ mastiff: 19, mastiffAuto: 20, mastiffCannon: 21, mastiffLauncher: 22 },
} as const;
export const mastiffArmFor = (slot: number): MastiffArms | undefined => mastiffs[slot - PIECE.mastiff]?.arms;
/** Whether the strikes' own picture shows this piece, in place of the intro's marks on the ground. */
export const strikes = (slot: number): boolean => slot >= PIECE.artillery && slot <= PIECE.railcannon;

/** The Artillery Strike: the bomb hits, and the jet is over the beacon a little before. */
export const BOMB = { hits: 3.4, over: 3.4 - 0.72, falls: 0.98 } as const;
/** Whether a bomb is still to hit. A jet that keeps it, to spare a friend below, flies on with no `release`. */
export const bombDue = ({ age, bomber }: StrikeWork) => age < BOMB.hits && (!bomber || !!bomber.release);
/** The Strafing Run: when the guns open, how long they fire and their lane, metres. */
export const PASS = {
  opens: 2.6,
  fires: GUN_RUN.rounds / GUN_RUN.rate,
  rounds: GUN_RUN.rounds,
  long: 36,
  half: 3.5,
} as const;
/** A high flight keeps rounds in the air longer. Audio, lane paint and warnings all use the same count. */
export const resolvedRounds = (work: StrikeWork) => Math.max(0, (work.fired ?? 0) - (work.shots?.length ?? 0));
export const laneLive = (work: StrikeWork) =>
  work.fired === undefined ? work.age < PASS.opens + PASS.fires : resolvedRounds(work) < PASS.rounds;

/** When the vessel fires its beam, and how long that burns. */
export const FIRES = 3.4;
export const BURNS = 8;
/** When each of its guns' calls opens. */
export const OPENS: Readonly<Record<number, number>> = {
  [PIECE.barrage]: callClock.land + 8.45,
  [PIECE.walking]: callClock.land + 5.45,
  [PIECE.railcannon]: callClock.land + 1.25,
};
/** How a barrage is fired: its salvos at its first ranks, the shells of each, a second apart, and the seconds from
 *  salvo to salvo. */
export const SALVOS = 5;
export const SHELLS = 3;
export const EVERY: Readonly<Record<number, number>> = { [PIECE.barrage]: 4.5, [PIECE.walking]: 5 };
/** The seconds a shell takes to come down. */
export const FALL = 1.15;

/** Where the beam burning nearest a place stands: a Company can have several down at once. */
export function beamBy(works: readonly StrikeWork[] | undefined, { x, z }: { x: number; z: number }) {
  const feet = (works ?? []).flatMap(({ slot, foot }) => (slot === PIECE.beam && foot ? [foot] : []));
  const far = ([east, , south]: (typeof feet)[number]) => Math.hypot(east - x, south - z);
  return feet.sort((a, b) => far(a) - far(b))[0];
}

/** Where empty cases have come down since they were last heard: the gun run's, and a grenade's `whole` one. */
export const cased: { at: V; whole: boolean }[] = [];
