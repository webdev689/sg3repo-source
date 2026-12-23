// Who stands on the vessel's four transmat pads, and the count from ready to the trip down. The soldiers are candidates
// from the game's own recruiting desk. Only the player's goes down in the prototype: the rest are stand-ins.
import { factions } from '../../client/src/platform/portrait/config.ts';
import { newRoster, preview } from '../../client/src/platform/recruitRoster.ts';
import { starfarerApplicant, type Starfarer } from '../../client/src/platform/starfarer.ts';

/** Seconds from ready to the transmat. */
export const count = 3;

/** Two candidates of each faction, a faction at a time, so four pads in a row show all four. */
export function recruits(): Starfarer[] {
  const desks = factions.map((faction) => {
    const owner = `Operations ${faction}`;
    return preview(newRoster(owner), faction, 0).candidates.map((person) => starfarerApplicant(person, owner)!);
  });
  return [0, 1].flatMap((i) => desks.map((desk) => desk[i]!));
}

export class Squad {
  readonly people: readonly Starfarer[];
  /** Who is on each pad, by their place in `people`. The player's is the first. */
  readonly pads: (number | undefined)[] = [0, 1, 2, 3];
  /** Seconds left of the count, or none while the player is not ready. */
  clock: number | undefined;

  constructor(people: readonly Starfarer[]) {
    this.people = people;
  }
  /** The next soldier who is on no pad. */
  private next(from: number, by: 1 | -1): number {
    const { length } = this.people;
    for (let i = 1; i < length; i++) {
      const at = (from + by * i + length) % length;
      if (!this.pads.includes(at)) return at;
    }
    return from;
  }
  /** Changes who is on a pad. Nobody moves once the player is ready. */
  turn(pad: number, by: 1 | -1) {
    const held = this.pads[pad];
    if (held !== undefined && this.clock === undefined) this.pads[pad] = this.next(held, by);
  }
  /** Puts a soldier on an empty pad, or takes one off. The player's is never empty. */
  fill(pad: number) {
    if (!pad || this.clock !== undefined) return;
    this.pads[pad] = this.pads[pad] === undefined ? this.next(pad - 1, 1) : undefined;
  }
  ready(on: boolean) {
    this.clock = on ? count : undefined;
  }
  /** Runs the count on. Whether it has just ended. */
  step(dt: number): boolean {
    if (this.clock === undefined || (this.clock -= dt) > 0) return false;
    this.clock = undefined;
    return true;
  }
}
