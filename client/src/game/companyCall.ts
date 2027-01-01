// What a Company is about at the galaxy console and its transmat pads, as one of them who is elsewhere hears it, aboard
// its vessel or down in Sol Court, and as one who stands ready on a pad reads it. The room tells everyone the same
// (`rally.ts`), so nobody goes down unnoticed.
import type { Foundry } from '../../../shared/armory.ts';
import { type Mustered, type Rally, siteAt, type Where } from '../../../shared/rooms/rally.ts';
import { difficulties } from '../platform/difficulty.ts';

/** Where a player hears it who neither plans a mission nor stands ready for one. */
export type Elsewhere = Exclude<Where, 'console' | 'pads'>;

/** The mission whoever leads the player's Company chooses. */
export interface Call {
  readonly by: string;
  /** Its region, and whether it is locked in, for the player to come to the pads for. */
  readonly at: string;
  readonly locked: boolean;
  readonly world: string;
  readonly site: string;
  readonly level: number;
  /** The faction whose commanders alone can fight there, where the player is of another. */
  readonly only: Foundry | null;
}

/** Null where no mission is chosen, or none that can begin, one is under way, or the player leads, who chose it: unless
 *  the AI commander `pilot` did, in whose party they are. */
export function callOf(rally: Rally | null, pilot?: string): Call | null {
  if (!rally?.planned || rally.refused || rally.start) return null;
  const { commanders, player, planned } = rally,
    leader = commanders.find(({ leads }) => leads);
  if (!leader || (leader.player === player && !pilot)) return null;
  const { world, site } = siteAt(planned.at),
    ours = planned.cause?.sides?.ours ?? null,
    own = commanders.find((each) => each.player === player)?.pledge;
  const only = ours === own ? null : ours;
  return {
    by: (leader.player === player && pilot) || leader.name,
    at: planned.at,
    locked: rally.locked,
    world,
    site,
    level: planned.level,
    only,
  };
}

const way: Readonly<Record<Elsewhere, string>> = {
  vessel: 'Go to a transmat pad to join.',
  city: 'Board your vessel to join.',
};
const looks: Readonly<Record<Elsewhere, string>> = {
  vessel: ' Mark a landing at the galaxy map.',
  city: '',
};

/** Why a mission locked in cannot begin, for whoever chose it or the rest. */
export const cannotStart = (refused: NonNullable<Rally['refused']>, leads: boolean): string =>
  ({
    ground: 'That mission did not start.',
    war: 'The front could not be checked. Try again.',
    quiet: 'No fighting there now.',
    sides: 'Everyone in your Company must be on the same side of that front.',
  })[refused] + (leads ? ' Plan another at the galaxy map.' : '');

const chief = ({ commanders }: Rally) => commanders.find(({ leads }) => leads);
const names = (those: readonly Mustered[]) =>
  those.length > 2 ? `${those.length} players` : those.map(({ name }) => name).join(' and ');

/** What a player ready on a pad waits for, in a few words. */
export function waitsFor(rally: Rally): string {
  const { commanders, player, wait } = rally,
    others = commanders.filter((each) => each.player !== player),
    late = others.filter(({ at, down, ready }) => at === 'pads' && !down && !ready),
    away = others.filter(({ at, down }) => at !== 'pads' || down),
    first = chief(rally);
  if (late.length) return `Waiting for ${names(late)}`;
  // Nobody goes without whoever leads, and the rest who are elsewhere are waited for a while.
  if (!first || away.includes(first)) return `Waiting for ${first?.name ?? 'your leader'}`;
  return wait !== null && away.length ? `Waiting ${wait} s for ${names(away)}` : 'Stand by';
}

/** What there is to tell the player, each thing once as it comes to be. */
export class CompanyNews {
  private told = '';
  /** The mission they were last called to: once, though those at the pads were ready for it and then were not. */
  private called = '';

  /** The words for what is new of `rally` to one who is `where`, or null; `lost` where their own squad is on the
   *  mission still, and they lost it; `pilot` as in `callOf`. */
  hears(rally: Rally | null, where: Elsewhere, lost = false, pilot?: string): string | null {
    if (!rally) return null;
    const [about, words] = this.reads(rally, where, lost, pilot);
    if (!about || about === this.told) return null;
    this.told = about;
    const { start } = rally,
      again = about === this.called;
    if (start || about.startsWith('call ')) this.called = start ? '' : about;
    return again ? null : words || null;
  }

  /** The player plans a mission, stands ready for one or is on it: whatever they hear after is new. */
  forget(): void {
    this.told = this.called = '';
  }

  /** What it is about, by which it is told once, and the words for it. */
  private reads(rally: Rally, where: Elsewhere, lost: boolean, pilot?: string): [about: string, words: string] {
    const { commanders, planned, wait, start, seat } = rally,
      call = callOf(rally, pilot),
      joins = way[where],
      how = call?.only ? `Only ${call.only} commanders can fight there.` : joins;
    if (start) {
      const { site } = siteAt(start.planned.at);
      if (rally.canRelieve)
        return [`relief ${start.number}`, `Take an AI's place at ${site} with borrowed kit and no pay. ${joins}`];
      if (lost) return [`lost ${start.number}`, `Your squad is still at ${site}. ${joins}`];
      return [`start ${start.number}`, seat === null ? `Your Company went down to ${site} without you.` : ''];
    }
    if (call && wait !== null)
      return [`wait ${planned!.at}`, `Your Company is ready and transmats in ${wait} seconds. ${how}`];
    if (call) {
      const { by, at, locked, site, world, level } = call;
      if (locked) return [`call ${at} ${level}`, `${by} chose ${site}, ${world}, on ${difficulties[level]}. ${how}`];
      return [`plan ${at}`, `${by} is planning a mission at ${site}, ${world}.${pilot ? '' : looks[where]}`];
    }
    const waits = planned ? undefined : commanders.find((each) => each.at === 'pads' && !each.down);
    const leads = commanders.some((each) => each.leads && each.player === rally.player);
    if (waits && leads) return [`waits ${waits.name}`, `${waits.name} is at the transmat pads, waiting for a mission.`];
    return ['', ''];
  }
}
