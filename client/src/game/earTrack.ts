import type { Ear } from '../platform/messages.ts';
import type { MissionState } from '../rules/mission.ts';

type Run = Pick<MissionState, 't' | 'p'>;

/** Longer than any enemy's sound, seconds: a soldier's long fall is 7. */
const LONGEST_S = 8;

/** Where the player hears from, told while an enemy's sound may still play, so it stays at the enemy as they turn. */
export class EarTrack {
  private until = -Infinity;
  private last: Ear | null = null;
  private readonly send: (ear: Ear) => void;

  constructor(send: (ear: Ear) => void) {
    this.send = send;
  }

  /** An enemy's sound begins. */
  open(run: Run): void {
    this.until = run.t + LONGEST_S;
    this.follow(run);
  }

  follow({ t, p: { x, z, yaw } }: Run): void {
    if (t > this.until || (this.last?.x === x && this.last.z === z && this.last.yaw === yaw)) return;
    this.last = { x, z, yaw };
    this.send(this.last);
  }
}
