import type { Ear } from '../platform/messages.ts';
import type { MissionState } from '../rules/mission.ts';

type Run = Pick<MissionState, 't' | 'p'>;

/** Longer than any enemy's sound, seconds: a soldier's long fall is 7. */
const LONGEST_S = 8;

/** Where the player hears from, told while an enemy's sound may still play, so it stays at the enemy as they turn. */
export class EarTrack {
  /** When the last enemy's sound began, on the run's clock. */
  private opened = Infinity;
  private last: Ear | null = null;
  private readonly send: (ear: Ear) => void;

  constructor(send: (ear: Ear) => void) {
    this.send = send;
  }

  /** An enemy's sound begins. */
  open(run: Run): void {
    this.opened = run.t;
    this.follow(run);
  }

  follow({ t, p: { x, z, yaw } }: Run): void {
    // A run made again starts its clock over: what played before it is long gone.
    if (t < this.opened || t > this.opened + LONGEST_S) return void (this.opened = Infinity);
    if (this.last?.x === x && this.last.z === z && this.last.yaw === yaw) return;
    this.last = { x, z, yaw };
    this.send(this.last);
  }
}
