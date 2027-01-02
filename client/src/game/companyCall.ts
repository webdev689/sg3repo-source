// What a Company is about at the galaxy console and its transmat pads, as one of them who is elsewhere hears it, aboard
// its vessel or down in Sol Court, and as one who stands ready on a pad reads it. The room tells everyone the same
// (`rally.ts`), so nobody goes down unnoticed.
import type { Pilot } from '../../../shared/commanders.ts';
import type { Foundry } from '../../../shared/armory.ts';
import { type Mustered, type Rally, siteAt, type Where } from '../../../shared/rooms/rally.ts';
import type { MissionNews } from '../platform/playerNews.ts';
import { difficulties } from '../platform/difficulty.ts';

/** Where a player hears it who neither plans a mission nor stands ready for one. */
export type Elsewhere = Exclude<Where, 'console' | 'pads'>;

/** The mission whoever leads the player's Company chooses. */
export interface Call {
  readonly pilot?: string;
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
export function callOf(rally: Rally | null, pilot?: Pick<Pilot, 'id' | 'name'>): Call | null {
  if (!rally?.planned || rally.refused || rally.start) return null;
  const { commanders, player, planned } = rally,
    leader = commanders.find(({ leads }) => leads);
  if (!leader || (leader.player === player && !pilot)) return null;
  const { world, site } = siteAt(planned.at),
    ours = planned.cause?.sides?.ours ?? null,
    own = commanders.find((each) => each.player === player)?.pledge;
  const only = ours === own ? null : ours;
  return {
    by: (leader.player === player && pilot?.name) || leader.name,
    ...(leader.player === player && pilot && { pilot: pilot.id }),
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

type Report = [about: string, words: string, card: MissionNews | null];

/** What there is to tell the player, each thing once as it comes to be. */
export class CompanyNews {
  private told = '';
  private called = '';
  private current: MissionNews | null = null;
  private readonly amend?: (card: MissionNews | null) => void;
  private last?: {
    rally: Rally | null;
    where: Elsewhere;
    lost: boolean;
    pilot: Pick<Pilot, 'id' | 'name'> | undefined;
  };

  constructor(amend?: (card: MissionNews | null) => void) {
    if (amend) this.amend = amend;
  }

  get card() {
    return this.current;
  }

  /** A new call speaks once. The room can change its clock, destination details or instructions in place. */
  hears(rally: Rally | null, where: Elsewhere, lost = false, pilot?: Pick<Pilot, 'id' | 'name'>): string | null {
    const last = this.last;
    if (last?.rally === rally && last.where === where && last.lost === lost && last.pilot === pilot) return null;
    this.last = { rally, where, lost, pilot };
    const [about, words, card] = rally ? this.reads(rally, where, lost, pilot) : ['', '', null];
    const before = this.current;
    this.current = card;
    // A dropped room withdraws the active card. Restore a live plan or countdown on reconnect, but
    // do not repeat the one-time call to an already locked mission when its leader rejoins.
    const resumed = !before && (card?.phase === 'ready' || card?.phase === 'departing' || card?.phase === 'planning');
    const fresh = resumed || (about && about !== this.told && about !== this.called);
    if (about) this.told = about;
    if (rally?.start || about.startsWith('call ')) this.called = rally?.start ? '' : about;
    if (fresh && words) return words;
    // A withdrawn plan must disappear even while its announcement waits behind a warning.
    if (JSON.stringify(before) !== JSON.stringify(card)) this.amend?.(card);
    return null;
  }

  /** The player plans a mission, stands ready for one or is on it. */
  forget(): void {
    this.told = this.called = '';
    delete this.last;
    if (this.current) this.amend?.(null);
    this.current = null;
  }

  private reads(rally: Rally, where: Elsewhere, lost: boolean, pilot?: Pick<Pilot, 'id' | 'name'>): Report {
    const { commanders, planned, wait, count, start, seat } = rally,
      call = callOf(rally, pilot),
      joins = way[where],
      how = call?.only ? `Only ${call.only} commanders can fight there.` : joins;
    if (start) {
      const { site, world } = siteAt(start.planned.at);
      // A replacement room can reuse a flight number. A reconnect keeps the same receipt.
      const flight = start.receipt ?? `${start.number} ${start.seed}`;
      const details = {
        kind: 'mission',
        by: chief(rally)?.name ?? '',
        site,
        world,
        mode: start.planned.kind,
        level: start.planned.level,
        seconds: null,
      } as const;
      if (rally.canRelieve)
        return [
          `relief ${flight}`,
          `Take a place at ${site} with borrowed kit and no pay. ${joins}`,
          { ...details, phase: 'relief', hint: `Borrowed kit · No pay. ${joins}` },
        ];
      if (lost)
        return [
          `lost ${flight}`,
          `Your squad is still at ${site}. ${joins}`,
          { ...details, phase: 'rejoin', hint: joins },
        ];
      return seat === null
        ? [
            `start ${flight}`,
            `Your Company went down to ${site} without you.`,
            { ...details, phase: 'away', hint: 'Your Company deployed without you.' },
          ]
        : [`start ${flight}`, '', null];
    }
    if (call && planned) {
      const { by, at, locked, site, world, level } = call;
      const details = {
        kind: 'mission',
        by,
        ...(call.pilot && { pilot: call.pilot }),
        site,
        world,
        mode: planned.kind,
        level,
        seconds: null,
      } as const;
      if (typeof count === 'number')
        return [
          `depart ${at}`,
          'Your Company is deploying.',
          { ...details, phase: 'departing', seconds: count, hint: '' },
        ];
      if (typeof wait === 'number')
        return [
          `wait ${at}`,
          `Your Company is ready and transmats in ${wait} seconds. ${how}`,
          { ...details, phase: 'ready', seconds: wait, hint: how },
        ];
      if (locked)
        return [
          `call ${at} ${level} ${planned.kind} ${call.pilot ?? ''} ${by}`,
          `${by} chose ${site}, ${world}, on ${difficulties[level]}. ${how}`,
          { ...details, phase: 'locked', hint: how },
        ];
      const hint = call.pilot ? '' : looks[where];
      return [
        `plan ${at}`,
        `${by} is planning a mission at ${site}, ${world}.${hint}`,
        { ...details, phase: 'planning', hint: call.only ? how : hint.trim() },
      ];
    }
    const waits = planned
      ? undefined
      : commanders.find((each) => each.at === 'pads' && !each.down && each.player !== rally.player);
    const leads = commanders.some((each) => each.leads && each.player === rally.player);
    if (waits && leads)
      return [
        `waits ${waits.name}`,
        `${waits.name} is at the transmat pads, waiting for a mission.`,
        { kind: 'mission', phase: 'pads', by: waits.name },
      ];
    return ['', '', null];
  }
}
