// The commands the player's buttons and forms ask of the run, kept in order until a tick takes them.
import { ACTS_MOST } from '../../../generated/messages/ts/rules.ts';
import type { MissionAct } from '../rules/mission.ts';

export class ActQueue {
  private acts: MissionAct[] = [];

  add(act: MissionAct): void {
    this.acts.push(act);
  }

  /** Puts `act` before the rest, for one that holds two ticks together even if others fill the room's budget. */
  first(act: MissionAct): void {
    this.acts.unshift(act);
  }

  clear(): void {
    this.acts = [];
  }

  /** Whether `act` is asked for and not yet taken. */
  asks(act: MissionAct): boolean {
    return this.acts.includes(act);
  }

  /** Whether the pauses asked and not yet taken turn the run's pause over. */
  get turnsPause(): boolean {
    return this.acts.filter((act) => act === 'pause').length % 2 === 1;
  }

  /** The clothes last asked for and not yet taken. */
  get wardrobe() {
    return this.acts.findLast((act) => typeof act === 'object' && 'wardrobe' in act)?.wardrobe;
  }

  /** Asks for `wardrobe`, in place of clothes asked for just before it. */
  dress(wardrobe: NonNullable<ActQueue['wardrobe']>): void {
    const last = this.acts.at(-1);
    if (typeof last === 'object' && 'wardrobe' in last) this.acts.pop();
    this.add({ wardrobe });
  }

  /** What the next tick takes. Acts past what the room takes in one tick wait for the next, the first always taken, so
   *  none waits for good. */
  take(): MissionAct[] {
    const fits = (count: number) =>
      new TextEncoder().encode(JSON.stringify(this.acts.slice(0, count))).length <= ACTS_MOST;
    let count = 1;
    while (count < this.acts.length && fits(count + 1)) count++;
    return this.acts.splice(0, count);
  }
}
