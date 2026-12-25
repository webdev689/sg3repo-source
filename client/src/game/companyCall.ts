// What a Company is about at its transmat pads, as one of them who is elsewhere hears it: aboard its vessel, or down in
// Sol Court. The room tells everyone the same (`rally.ts`), so nobody goes down unnoticed.
import type { Foundry } from '../../../shared/armory.ts';
import { type Rally, siteAt, type Where } from '../../../shared/rooms/rally.ts';
import { difficulties } from '../platform/difficulty.ts';

/** Where a player hears it who is not at the pads. */
export type Elsewhere = Exclude<Where, 'pads'>;

/** The mission whoever leads the player's Company has chosen, for the player to come to the pads for. */
export interface Call {
  readonly by: string;
  readonly world: string;
  readonly site: string;
  readonly level: number;
  /** The faction whose commanders alone can fight there, where the player is of another. */
  readonly only: Foundry | null;
}

/** Null where no mission is chosen, or none that can begin, one is under way, or the player leads, who chose it. */
export function callOf(rally: Rally | null): Call | null {
  if (!rally?.planned || rally.refused || rally.start) return null;
  const { commanders, player, planned } = rally,
    leader = commanders.find(({ leads }) => leads);
  if (!leader || leader.player === player) return null;
  const { world, site } = siteAt(planned.at),
    ours = planned.cause?.sides?.ours ?? null,
    own = commanders.find((each) => each.player === player)?.pledge;
  return { by: leader.name, world, site, level: planned.level, only: ours === own ? null : ours };
}

const way: Readonly<Record<Elsewhere, string>> = {
  vessel: 'Go to a transmat pad to join.',
  city: 'Board your vessel to join.',
};

/** What there is to tell the player, each thing once as it comes to be. */
export class CompanyNews {
  private told = '';
  /** The mission they were last called to: once, though those at the pads were ready for it and then were not. */
  private called = '';

  /** The words for what is new of `rally` to one who is `where`, or null; `lost` where their own squad is on the
   *  mission still, and they lost it. */
  hears(rally: Rally | null, where: Elsewhere, lost = false): string | null {
    if (!rally) return null;
    const [about, words] = this.reads(rally, way[where], lost);
    if (!about || about === this.told) return null;
    this.told = about;
    const { start } = rally,
      again = about === this.called;
    if (start || about.startsWith('call ')) this.called = start ? '' : about;
    return again ? null : words || null;
  }

  /** The player is at the pads or on a mission: whatever they hear after is new. */
  forget(): void {
    this.told = this.called = '';
  }

  /** What it is about, by which it is told once, and the words for it. */
  private reads(rally: Rally, joins: string, lost: boolean): [about: string, words: string] {
    const { commanders, planned, wait, start, seat } = rally,
      call = callOf(rally),
      how = call?.only ? `Only ${call.only} commanders can fight there.` : joins;
    if (start) {
      const { site } = siteAt(start.planned.at);
      if (lost) return [`lost ${start.number}`, `Your squad is still at ${site}. ${joins}`];
      return [`start ${start.number}`, seat === null ? `Your Company went down to ${site} without you.` : ''];
    }
    if (call && wait !== null)
      return [`wait ${planned!.at}`, `Your Company is ready and transmats in ${wait} seconds. ${how}`];
    if (call) {
      const { by, site, world, level } = call;
      return [`call ${planned!.at} ${level}`, `${by} chose ${site}, ${world}, on ${difficulties[level]}. ${how}`];
    }
    const waits = planned ? undefined : commanders.find((each) => each.at === 'pads' && !each.down);
    const leads = commanders.some((each) => each.leads && each.player === rally.player);
    if (waits && leads) return [`waits ${waits.name}`, `${waits.name} is at the transmat pads, waiting for a mission.`];
    return ['', ''];
  }
}
