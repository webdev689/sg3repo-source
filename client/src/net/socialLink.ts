// Whom the player is tied to, as the accounts keep it: their friends, those who asked them, their Company, and whom
// they block. Read again each half minute the page is shown, which also tells friends the player is playing, and after
// everything the player asks of another.

import type { Clock } from '../../../shared/rooms/clock.ts';
import type { AccountLink } from './accounts.ts';

/** How often the game asks after the player's friends, milliseconds: the accounts take one unheard for three of these
 *  as not playing (`PLAYING_MS`, `server/accounts/social.ts`). */
export const READ_MS = 30_000;

/** A friend, or one of the player's Company: whether they play now, and whether their city has a place left. */
export interface Friend {
  readonly name: string;
  readonly online: boolean;
  readonly city: 'open' | 'full' | null;
}

/** All of it, every player by the username of their account. */
export interface Ties {
  /** The player's own, null for a guest, who has none of the rest. */
  readonly username: string | null;
  readonly friends: readonly Friend[];
  /** Who asked to be the player's friend, and whom the player asked. */
  readonly asking: readonly string[];
  readonly asked: readonly string[];
  /** The Company the player is in, less themselves; null alone. */
  readonly company: { readonly leader: string | null; readonly members: readonly Friend[] } | null;
  /** Who invites the player to their Company, and whom the player invites. */
  readonly invites: readonly string[];
  readonly invited: readonly string[];
  readonly blocked: readonly string[];
}

const listOf = <Item>(raw: unknown, read: (item: unknown) => Item | null): Item[] =>
  Array.isArray(raw) ? raw.map(read).filter((item) => item !== null) : [];
const named = (raw: unknown): string | null => (typeof raw === 'string' && raw !== '' ? raw : null);
const friendOf = (raw: unknown): Friend | null => {
  const { name, online, city } = (raw ?? {}) as Record<string, unknown>;
  if (typeof name !== 'string') return null;
  return { name, online: online === true, city: city === 'open' || city === 'full' ? city : null };
};

/** The accounts' answer, with nothing of another shape in it. */
export function tiesOf(body: Readonly<Record<string, unknown>>): Ties {
  const company = body['company'] as { leader?: unknown; members?: unknown } | null | undefined;
  return {
    username: named(body['username']),
    friends: listOf(body['friends'], friendOf),
    asking: listOf(body['asking'], named),
    asked: listOf(body['asked'], named),
    company: company ? { leader: named(company.leader), members: listOf(company.members, friendOf) } : null,
    invites: listOf(body['invites'], named),
    invited: listOf(body['invited'], named),
    blocked: listOf(body['blocked'], named),
  };
}

export class SocialLink {
  private last: Ties | null = null;
  private revision: number | undefined;
  private readonly accounts: Pick<AccountLink, 'social'> & { readonly revision?: number };
  private readonly clock: Clock;
  private hidden = false;
  private reading = false;
  /** The newest ask made, and the newest answered: an older answer that comes after is no news. */
  private made = 0;
  private heard = 0;

  constructor(accounts: SocialLink['accounts'], clock: Clock) {
    [this.accounts, this.clock] = [accounts, clock];
  }

  /** Never show the prior session's friends or Company while the new one is being read. */
  get ties(): Ties | null {
    return this.revision === this.accounts.revision ? this.last : null;
  }

  /** Reads all of it now, and from the first time on each half minute; a guest has nothing to read again. */
  read(): void {
    if (!this.reading) {
      this.reading = true;
      this.clock.every(READ_MS, () => {
        if (!this.hidden && this.ties?.username !== null) this.read();
      });
    }
    // One that fails is read again in half a minute, and nothing the player asked for waits on it.
    this.ask().catch(() => undefined);
  }

  shown(hidden: boolean): void {
    this.hidden = hidden;
    if (!hidden && this.reading) this.read();
  }

  /** Does `ask` of the player named `name`: null once done, else the accounts' refusal, in words. Throws as
   *  `AccountLink.social` does. */
  async ask(ask?: string, name = ''): Promise<string | null> {
    const mine = ++this.made;
    const { revision } = this.accounts;
    const answer = await this.accounts.social(ask === undefined ? undefined : { ask, name });
    if (revision !== this.accounts.revision) return 'Account changed. Try again.';
    if (typeof answer === 'string') return answer;
    if (mine > this.heard) [this.heard, this.last, this.revision] = [mine, tiesOf(answer), revision];
    // A read made after this ask was answered before it, and may not have what it did.
    else if (ask !== undefined) await this.ask().catch(() => undefined);
    return null;
  }
}
