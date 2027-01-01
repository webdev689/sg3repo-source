// The AI commander who leads the player's party, and the mission they plan: whom the deck follows, and when they take
// the vessel somewhere.
import type { Lead, Watch } from '../../../shared/commanders.ts';
import { siteAt } from '../../../shared/rooms/rally.ts';

export class PilotLead {
  private readonly watch: () => Watch | undefined;
  /** Who leads as the player last saw, and the plan they set the vessel's course by. They do so once for each: the
   *  player may take it elsewhere. */
  private leader = '';
  private steered = 0;
  /** What they had planned as the player last went down. The next is not known until they are read again. */
  private flown: Lead | undefined;

  constructor(watch: () => Watch | undefined = () => undefined) {
    this.watch = watch;
  }

  get plan(): Lead | undefined {
    const lead = this.watch()?.lead;
    return lead === this.flown ? undefined : lead;
  }

  get name(): string | undefined {
    const watch = this.watch();
    return watch?.party.find(({ id }) => id === watch.lead?.by)?.name;
  }

  /** The player goes down. */
  flies(): void {
    this.flown = this.watch()?.lead;
  }

  /** Whether the player has come to follow them since this was last asked. */
  joined(): boolean {
    const { party, lead } = this.watch()!,
      before = party.some(({ id }) => id === this.leader) ? this.leader : '';
    this.leader = lead!.by;
    return this.leader !== before;
  }

  /** The planet they take the vessel to from `planet`, once for each plan. */
  course(planet: string): string | null {
    const { at, made } = this.plan!,
      { world } = siteAt(at);
    if (made === this.steered) return null;
    this.steered = made;
    return world === planet ? null : world;
  }
}
