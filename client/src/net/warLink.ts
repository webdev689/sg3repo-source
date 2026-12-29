// The accounts send the war when a player arrives, every minute on deck or on a mission, and again
// once a mission of theirs has moved it. The map and the briefing go by this and never by a guess: until it is heard,
// or for a page that plays alone, there is no war to show.
import type { Clock } from '../../../shared/rooms/clock.ts';
import { validAftermath } from '../../../shared/war/aftermath.ts';
import { validField } from '../../../shared/war/battlefield.ts';
import { hasGround } from '../../../shared/war/galaxy.ts';
import { COUNCIL_HOURS } from '../../../shared/war/council.ts';
import { groundReport } from './warReport.ts';
import type { War } from '../../../shared/war/war.ts';
import type { AccountLink } from './accounts.ts';
import { fleetReply } from './fleetReply.ts';
import { type Ballot, councilReply } from './councilReply.ts';

const ASKS_MS = 60_000;

/** The war, all but which missions it has counted, which no page is told. */
export type Reported = Omit<War, 'counted'> & { readonly ballot?: Ballot };
type Accounts = Pick<AccountLink, 'war'> & Partial<Pick<AccountLink, 'council' | 'revision'>>;

export interface CouncilActions {
  readonly busy: boolean;
  readonly error?: string;
  readonly back: (opened: number, region: string) => void;
}

/** The accounts' answer as a war, or null for what is none: a page older or newer than they are shows no war rather
 *  than half of one. */
export function warOf(body: Readonly<Record<string, unknown>>): Reported | null {
  const ground = groundReport(body);
  if (!ground) return null;
  const { battlefields, aftermath } = body as Partial<War>;
  const intact =
    battlefields &&
    typeof battlefields === 'object' &&
    !Array.isArray(battlefields) &&
    Object.entries(battlefields).every(([region, field]) => hasGround(region) && validField(field, ground.hour));
  return {
    ...ground,
    ...(intact && { battlefields }),
    ...(aftermath && validAftermath(aftermath, ground.hour) && { aftermath }),
    ...fleetReply(body, ground.hour, ground.fronts),
    ...councilReply(body, ground.hour),
  };
}

export class WarLink implements CouncilActions {
  /** As last heard, kept while the player is off the deck; null before that. */
  private last: Reported | null = null;
  private readonly accounts: Accounts;
  private readonly slot: () => number;
  private revision: number | undefined;
  private version: number | undefined;
  private request = 0;
  private uncertain: { opened: number; region: string } | null = null;
  busy = false;
  error?: string;
  private readonly clock: Clock;
  private readonly today: () => number;
  private askedAt = -Infinity;
  /** The least and the most hours to add to the device's time, by which every answer since its clock was last set came
   *  in the hour it names. */
  private agree: readonly [least: number, most: number] = [-Infinity, Infinity];

  constructor(accounts: Accounts, clock: Clock, today = Date.now, slot: () => number = () => 0) {
    [this.accounts, this.clock, this.today, this.slot] = [accounts, clock, today, slot];
    this.revision = accounts.revision;
  }

  /** Account switches invalidate both a private vote on screen and any replies on their way back. */
  get war(): Reported | null {
    if (this.revision !== this.accounts.revision) {
      this.revision = this.accounts.revision;
      this.request++;
      this.last = null;
      this.version = undefined;
      this.busy = false;
      this.uncertain = null;
      delete this.error;
      this.agree = [-Infinity, Infinity];
      this.stale();
    }
    return this.last;
  }

  /** The hour it is by the war's own clock, with the part of it gone, for what is left of a front. It is the day's
   *  time and not the page's own clock, which starts with the page. */
  get hour(): number {
    return Math.max(this.war?.hour ?? 0, this.time);
  }

  /** The device's own time, moved no further than the answers ask. */
  private get time(): number {
    const [least, most] = this.agree;
    return this.today() / 3_600_000 + Math.min(Math.max(0, least), most);
  }

  /** What is known of it is out of date: asked again at the next active frame. */
  stale(): void {
    this.askedAt = -Infinity;
  }

  /** Request order alone cannot detect an older campaign snapshot. A newer mission may already have
   * settled this front. A ballot that has counted is final for its round, including during a rollout. */
  private hear(heard: Reported, body: Readonly<Record<string, unknown>>): boolean {
    const { now, version } = body;
    const prior = this.last?.ballot;
    if (this.last && heard.hour < this.last.hour) return false;
    if (
      prior?.counted &&
      heard.councils?.[prior.faction].opened === prior.opened &&
      (!heard.ballot?.counted || prior.region !== heard.ballot.region || prior.faction !== heard.ballot.faction)
    )
      return false;
    if (typeof version === 'number' && Number.isSafeInteger(version) && version >= 0) {
      if (this.version !== undefined && version < this.version) return false;
      this.version = version;
    } else if (this.version !== undefined && heard.hour === this.last?.hour) return false;
    const attempt = this.uncertain;
    if (
      attempt &&
      (heard.ballot?.counted ||
        !Object.values(heard.councils ?? {}).some((round) => round.opened === attempt.opened) ||
        (heard.ballot?.opened === attempt.opened && heard.ballot.region === attempt.region))
    ) {
      delete this.error;
      this.uncertain = null;
    }
    // A rolling upgrade can briefly omit councils. Keep a confirmed seal through the UTC round
    // while still accepting fresher ground orders. A new account or a new day clears it.
    this.last =
      prior?.counted && !heard.councils && heard.hour < prior.opened + COUNCIL_HOURS
        ? { ...heard, ballot: prior }
        : heard;
    if (typeof now === 'number' && Math.floor(now / 3_600_000) === heard.hour) {
      const shift = (now - this.today()) / 3_600_000;
      this.agree = [shift, shift];
      return true;
    }
    const least = heard.hour - this.today() / 3_600_000,
      both = [Math.max(least, this.agree[0]), Math.min(least + 1, this.agree[1])] as const;
    // None agrees with them all once the clock has been set, or an answer has come late: the newest is right.
    this.agree = both[0] <= both[1] ? both : [least, least + 1];
    return true;
  }

  /** No optimistic vote or automatic retry. A lost acknowledgement is reconciled by reading our own ballot. */
  back(opened: number, region: string): void {
    const war = this.war;
    if (
      this.busy ||
      !this.accounts.council ||
      !war?.councils ||
      war.ballot?.counted ||
      !Object.values(war.councils).some(
        (round) => round.opened === opened && round.choices.some((proposal) => proposal.region === region),
      )
    )
      return;
    const request = ++this.request;
    this.busy = true;
    this.uncertain = null;
    delete this.error;
    void this.accounts
      .council(this.slot(), opened, region)
      .catch(() => null)
      .then((answer) => {
        if (this.revision !== this.accounts.revision || request !== this.request) return;
        this.busy = false;
        const heard = answer && typeof answer !== 'string' && warOf(answer);
        if (
          answer &&
          typeof answer !== 'string' &&
          heard &&
          heard.ballot?.opened === opened &&
          heard.ballot.region === region &&
          this.hear(heard, answer)
        ) {
          return;
        }
        this.uncertain = { opened, region };
        this.error = typeof answer === 'string' ? answer : 'Choice unconfirmed, check the council again.';
        this.stale();
      });
  }

  /** Each frame, with whether the player is on the deck. */
  frame(active: boolean): void {
    const now = this.clock.now();
    if (this.revision !== this.accounts.revision) void this.war;
    if (!active || this.busy || now - this.askedAt < ASKS_MS) return;
    this.askedAt = now;
    const request = ++this.request;
    this.accounts.war().then(
      (body) => {
        if (!body || this.revision !== this.accounts.revision || request !== this.request || this.askedAt !== now)
          return;
        const heard = warOf(body);
        if (heard) this.hear(heard, body);
      },
      // One that fails is asked again in a minute, and the map stays as it was.
      () => undefined,
    );
  }
}
