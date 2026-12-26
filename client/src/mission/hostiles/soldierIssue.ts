// Each class's weapon as the room issues it (`crates/mission/src/rank.rs`), with its own strips' exposures in
// milliseconds. The rifles' names in the pack are the Sentry, the Bulwark and the Longwatch.
import type { SoldierClass } from '../../rules/enemies.ts';

export interface Issue {
  /** Seconds of warning before the first shot, between the shots of a burst, and to reload. */
  readonly ready: number;
  readonly interval: number;
  readonly burst: number;
  readonly reload: number;
  /** How wide a burst brackets its line. */
  readonly spread: number;
  readonly shot: readonly number[];
  readonly magazine: readonly number[];
}

const recoil = [20, 20, 20, 20, 30, 30, 40, 40, 40, 60] as const;

export const issues: Readonly<Record<SoldierClass, Issue>> = {
  light: {
    ready: 0.68,
    interval: 0.32,
    burst: 3,
    reload: 1.56,
    spread: 1,
    shot: recoil,
    magazine: [
      94, 36, 36, 54, 44, 34, 34, 34, 34, 32, 30, 30, 30, 32, 52, 52, 40, 42, 40, 40, 40, 40, 40, 44, 44, 36, 44, 34,
      36, 50, 56, 28, 40, 46, 62, 100,
    ],
  },
  heavy: {
    ready: 0.95,
    interval: 0.2,
    burst: 9,
    reload: 2.1,
    spread: 1,
    shot: recoil,
    magazine: [
      119, 46, 46, 97, 56, 43, 43, 43, 43, 41, 38, 38, 38, 41, 66, 66, 51, 53, 51, 51, 79, 51, 51, 56, 84, 46, 56, 43,
      46, 64, 71, 36, 51, 58, 79, 127,
    ],
  },
  scout: {
    ready: 1.4,
    interval: 0.32,
    burst: 1,
    reload: 1.88,
    spread: 0,
    shot: [20, 20, 20, 30, 30, 40, 60, 80, 100, 120],
    magazine: [
      107, 41, 41, 62, 50, 39, 39, 39, 39, 36, 34, 34, 34, 36, 59, 59, 46, 48, 46, 46, 46, 46, 46, 50, 50, 41, 50, 39,
      41, 57, 164, 32, 46, 52, 71, 114,
    ],
  },
};

/** The Honorblade's twelve poses: raised and held as the warning, across on the blow at 0.85 s, then recovered. */
export const swing = [70, 70, 70, 80, 80, 80, 330, 70, 60, 80, 200, 160] as const;
/** Seconds from the draw to the blow, and how far it reaches (`crates/mission/src/faction/swing.rs`). */
export const STRIKE = 0.85;
export const REACH = 2.3;

/** Seconds to the end of an actual rifle trace, including the readable minimum at point blank. */
export const rifleTravel = (length: number) => Math.min(0.154, Math.max(0.065, length / 285));
