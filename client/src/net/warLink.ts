// The war for the galaxy as the accounts have it, asked as the player comes on deck, each minute they stay, and again
// once a mission of theirs has moved it. The map and the briefing go by this and never by a guess: until it is heard,
// or for a page that plays alone, there is no war to show.
import type { Clock } from '../../../shared/rooms/clock.ts';
import { hasGround, REGIONS } from '../../../shared/war/galaxy.ts';
import type { War } from '../../../shared/war/war.ts';
import type { AccountLink } from './accounts.ts';

const ASKS_MS = 60_000;

/** The war, all but which missions it has counted, which no page is told. */
export type Reported = Omit<War, 'counted'>;

/** The accounts' answer as a war, or null for what is none: a page older or newer than they are shows no war rather
 *  than half of one. */
export function warOf(body: Readonly<Record<string, unknown>>): Reported | null {
  const { hour, held, fronts, rests, news, vigor } = body as Partial<Record<keyof War, unknown>>;
  if (typeof hour !== 'number' || typeof held !== 'string' || held.length !== REGIONS.length) return null;
  if (!Array.isArray(fronts) || !Array.isArray(news) || typeof rests !== 'object' || typeof vigor !== 'number')
    return null;
  const known = (fronts as { region?: unknown; bar?: unknown }[]).every(
    ({ region, bar }) => typeof region === 'string' && hasGround(region) && typeof bar === 'number',
  );
  return known ? (body as unknown as Reported) : null;
}

export class WarLink {
  /** As last heard, kept while the player is off the deck; null before that. */
  war: Reported | null = null;
  private readonly accounts: Pick<AccountLink, 'war'>;
  private readonly clock: Clock;
  private readonly today: () => number;
  private askedAt = -Infinity;
  /** The least and the most hours to add to the device's time, by which every answer since its clock was last set came
   *  in the hour it names. */
  private agree: readonly [least: number, most: number] = [-Infinity, Infinity];

  constructor(accounts: Pick<AccountLink, 'war'>, clock: Clock, today = Date.now) {
    [this.accounts, this.clock, this.today] = [accounts, clock, today];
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

  /** What is known of it is out of date: asked again at the next frame on deck. */
  stale(): void {
    this.askedAt = -Infinity;
  }

  /** Each frame, with whether the player is on the deck. */
  frame(onDeck: boolean): void {
    const now = this.clock.now();
    if (!onDeck || now - this.askedAt < ASKS_MS) return;
    this.askedAt = now;
    this.accounts.war().then(
      (body) => {
        const heard = body && warOf(body);
        // One asked for since is the news.
        if (!heard || this.askedAt !== now) return;
        this.war = heard;
        const least = heard.hour - this.today() / 3_600_000,
          both = [Math.max(least, this.agree[0]), Math.min(least + 1, this.agree[1])] as const;
        // None agrees with them all once the clock has been set, or an answer has come late: the newest is right.
        this.agree = both[0] <= both[1] ? both : [least, least + 1];
      },
      // One that fails is asked again in a minute, and the map stays as it was.
      () => undefined,
    );
  }
}
