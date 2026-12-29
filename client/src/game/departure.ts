// The way down from the transmat pads: the player stands on one and is ready for the mission that was locked in at the
// galaxy console, and goes once everyone is. Online the room counts down for all of them; alone the page does.
import { type Planned, type Rally, sameAssignment, siteAt } from '../../../shared/rooms/rally.ts';
import { groundFor, survey } from '../mission/operations/missionAt.ts';
import { landing } from '../mission/operations/landings.ts';
import type { BriefingChoice } from '../platform/briefing.ts';
import type { Choice } from '../platform/messages.ts';
import type { Platform } from '../platform/platform.ts';
import type { SquadLink } from '../net/squadLink.ts';
import type { MissionFile } from '../rules/mission.ts';
import type { Briefing, Pads } from './briefing.ts';
import { cannotStart, waitsFor } from './companyCall.ts';
import type { Deployment } from './deployment.ts';
import type { MissionRoute } from './missionRoute.ts';
import { type Forces, type Named, same, type Site } from './missionPlan.ts';
import { together } from './sharedPlay.ts';

/** The room missions are flown from, as the way down uses it. */
export type Room = Pick<SquadLink, 'rally' | 'musters' | 'bound' | 'lands' | 'tick'>;
/** Puts the squad down on a mission, with what a mission is played with and the player's file. */
export type Begin = (route: Pick<MissionRoute, 'begin' | 'play'>, file: MissionFile | null) => Deployment;
type Gone = Extract<BriefingChoice, { action: 'go' }>;

interface Parts {
  readonly page: Pick<Platform, 'menus'>;
  readonly plan: Pick<Briefing, 'locked' | 'tells' | 'unlock'>;
  readonly pads: () => Pads<Room>;
  readonly armies: (forces: Forces) => Promise<unknown>;
  readonly down: (to: Site, begin: Begin, art?: Promise<unknown>) => void;
}

/** Seconds a player alone has to think again. */
export const COUNT = 3;

export class Departure {
  /** The player stands on a pad, ready to go. */
  active = false;
  private readonly parts: Parts;
  /** The mission they are ready for. */
  private named: Named | Planned | undefined;
  private heard: Rally | null | undefined;
  /** Seconds left for one who plays alone, and who goes down with them, as their crew is now. */
  private left = COUNT;
  private goers: Gone | undefined;
  private told = '';

  constructor(parts: Parts) {
    this.parts = parts;
  }

  /** Ready, for the mission locked in or the one whoever leads the player's Company did. */
  begin(): void {
    const { page, plan, pads } = this.parts,
      { room } = pads(),
      { locked } = plan;
    this.named = locked?.named ?? room?.rally?.planned ?? undefined;
    if (!this.named) return;
    [this.active, this.heard, this.left, this.goers, this.told] = [true, undefined, COUNT, undefined, ''];
    if (room) room.musters('pads', { ...plan.tells(room.rally), ready: true });
    else page.menus({ kind: 'briefing', said: { gather: locked!.squad } });
  }

  /** Not after all, and why, where that was not the player's own doing. */
  stop(why = ''): void {
    if (!this.active) return;
    this.active = false;
    const { page } = this.parts;
    page.menus({ kind: 'briefing', said: { count: 0 } });
    page.menus(why ? { kind: 'news', text: why } : { kind: 'announce', text: 'Not ready.' });
  }

  /** Each frame, with whether the player still stands on a pad. */
  frame(seconds: number, stands: boolean, choices: readonly Choice[]): void {
    if (!this.active) return;
    if (!stands) return this.stop();
    for (const choice of choices)
      if (choice.kind === 'briefing' && choice.asked.action === 'go') this.goers = choice.asked;
    const { room } = this.parts.pads();
    if (room) this.goesBy(room);
    else this.counts(seconds);
    if (this.active) this.reads();
  }

  /** Seconds until they go down, null before everyone is ready. */
  private get count(): number | null {
    const { room } = this.parts.pads();
    return room ? (room.rally?.count ?? null) : Math.ceil(this.left);
  }

  /** What the player waits for. */
  get waits(): string {
    const { count } = this,
      rally = this.parts.pads().room?.rally;
    if (count === 0 && rally) return 'Confirming front';
    if (count) return `Transmat in ${count}`;
    return rally && standing(rally) ? waitsFor(rally) : 'Connecting';
  }

  /** Has the page sound each second of the count, and read out what is waited for, as it changes. */
  private reads() {
    const { waits, count } = this,
      { page } = this.parts;
    if (waits === this.told) return;
    this.told = waits;
    page.menus({ kind: 'announce', text: count ? `${waits} second${count > 1 ? 's' : ''}.` : `Ready. ${waits}.` });
    if (count) page.menus({ kind: 'briefing', said: { count } });
  }

  private counts(seconds: number) {
    const { plan, down } = this.parts,
      { locked } = plan;
    if (!locked) return this.stop();
    this.left -= seconds;
    if (this.left > 0 || !this.goers) return;
    const { made, drop, site, squad: named } = locked,
      { squad, supplies } = this.goers,
      { province, shape } = landing(site.at)!;
    if (named.length && !squad.length) {
      plan.unlock();
      return this.stop('Nobody in your squad can go now. Plan the mission again.');
    }
    this.active = false;
    down(site, (route, file) =>
      route.begin(
        { province, shape, at: site.at, kind: made.kind, level: made.level, seed: made.seed },
        file && { ...file, supplies },
        groundFor(made, drop.asked),
        squad,
      ),
    );
  }

  /** Goes by what the room says. */
  private goesBy(room: Room) {
    const { rally } = room,
      { plan } = this.parts;
    if (rally === this.heard) return;
    this.heard = rally;
    if (!rally) return;
    if (rally.start) return rally.seat === null ? this.stop('Your Company went down without you.') : this.follows(room);
    // Until the room has heard the player, what it says is of before.
    const own = standing(rally);
    if (!own) return;
    const { planned, refused, locked } = rally,
      { leads } = own;
    const why = refused
      ? cannotStart(refused, leads)
      : !own.squad.length
        ? 'Nobody in your squad can go now. Check your crew.'
        : !planned || !locked || own.review
          ? 'The mission is being changed. The pads are closed.'
          : sameAssignment(this.named, planned)
            ? ''
            : 'The mission changed. Look at it on the galaxy map.';
    if (!why && planned) {
      if (this.named?.cause?.sides?.supply && !planned.cause?.sides?.supply)
        this.parts.page.menus({ kind: 'news', text: 'Flank unavailable. Landing at a regular post.' });
      this.named = planned;
      return;
    }
    if (leads) plan.unlock();
    this.stop(why);
  }

  /** Down with the Company, or after it, to the mission its room has begun. */
  follows(room: Room): void {
    const { start, seat } = room.rally!,
      { planned } = start!,
      { plan, armies, down } = this.parts,
      made = plan.locked && same(plan.locked.named, planned) ? plan.locked.made : undefined,
      forces = planned.cause?.sides ?? planned.cause?.field;
    room.bound(start!);
    this.active = false;
    down(
      siteAt(planned.at),
      (route, file) =>
        route.play(
          (_rules, shared) => together(room, shared!, start!, seat!, file),
          // Making it holds the page for a second or more, which the scan covers by now.
          groundFor(made ?? survey(planned), planned.drop),
        ),
      planned.kind !== 'expedition' && forces ? armies(forces) : undefined,
    );
  }
}

/** The player as the room has them, once it has heard that they are ready. */
const standing = ({ commanders, player }: Rally) =>
  commanders.find((each) => each.player === player && each.at === 'pads' && each.ready);
