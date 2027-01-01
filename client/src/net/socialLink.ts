// Whom the player is tied to, as the accounts keep it: their friends, those who asked them, their Company, and whom
// they block. Read again each half minute the page is shown, which also tells friends the player is playing, and after
// everything the player asks of another.

import type { Watch } from '../../../shared/commanders.ts';
import { readWatch } from './readWatch.ts';
import { FACTION_NAMES } from '../../../shared/armory.ts';
import { commanderDisplay, modes, type Board, type PublicService } from '../../../shared/rooms/departures.ts';
import type { Clock } from '../../../shared/rooms/clock.ts';
import type { AccountLink } from './accounts.ts';

/** How often the game asks after the player's friends, milliseconds: the accounts take one unheard for three of these
 *  as not playing (`PLAYING_MS`, `server/accounts/social.ts`). */
export const READ_MS = 30_000;
const BOARD_MS = 8000;

/** A friend, or one of the player's Company: whether they play now, and whether their city has a place left. */
export interface Friend {
  readonly tag?: string;
  readonly name: string;
  readonly online: boolean;
  readonly city: 'open' | 'full' | null;
}

/** All of it, every player by the username of their account. */
export interface Ties {
  readonly watch?: Watch;
  readonly board?: Board | null;
  readonly inspected?: PublicService | null;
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
  const { name, online, city, tag } = (raw ?? {}) as Record<string, unknown>;
  if (typeof name !== 'string') return null;
  return {
    name,
    ...(typeof tag === 'string' && /^[A-Z]{4}$/.test(tag) && { tag }),
    online: online === true,
    city: city === 'open' || city === 'full' ? city : null,
  };
};

function readBoard(value: unknown): Board | null {
  if (!value || typeof value !== 'object') return null;
  const { canPost, notices, volunteers, hardest } = value as Board;
  if (!Array.isArray(notices) || !Array.isArray(volunteers) || typeof canPost !== 'boolean') return null;
  return {
    canPost,
    hardest: Number.isInteger(hardest) && hardest >= 1 && hardest <= 4 ? hardest : 1,
    notices: notices
      .slice(0, 16)
      .filter(
        (row: Board['notices'][number]) =>
          row &&
          named(row.name) &&
          Number.isInteger(row.mode) &&
          modes[row.mode] &&
          Number.isInteger(row.difficulty) &&
          row.difficulty >= 0 &&
          row.difficulty < 5 &&
          Number.isInteger(row.seats) &&
          row.seats >= 1 &&
          row.seats <= 3 &&
          typeof row.interested === 'boolean',
      ),
    volunteers: listOf(volunteers, named).slice(0, 15),
  };
}
function readService(value: unknown): PublicService | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as PublicService;
  const { name, faction } = row;
  if (!named(name) || !named(faction)) return null;
  const display = commanderDisplay(row.commander);
  const commander =
    display &&
    (display.foundry === null
      ? row.recordUnavailable && faction === 'Unpledged'
      : FACTION_NAMES[display.foundry] === faction)
      ? display
      : undefined;
  if (row.recordUnavailable === true) return commander ? { name, faction, commander, recordUnavailable: true } : null;
  const { missions, wins, kills, rescues, kit } = row;
  if (![missions, wins, kills, rescues].every((n) => Number.isSafeInteger(n) && n >= 0)) return null;
  if (kit && (!named(kit.weapon) || typeof kit.rarity !== 'string' || !named(kit.utility) || !named(kit.throwable)))
    return null;
  return {
    name,
    faction,
    ...(commander && { commander }),
    missions,
    wins,
    kills,
    rescues,
    ...(kit && { kit: { weapon: kit.weapon, rarity: kit.rarity, utility: kit.utility, throwable: kit.throwable } }),
  };
}

/** The accounts' answer, with nothing of another shape in it. */
export function tiesOf(body: Readonly<Record<string, unknown>>): Ties {
  const company = body['company'] as { leader?: unknown; members?: unknown } | null | undefined;
  const watch = readWatch(body['watch']);
  return {
    ...(watch && { watch }),
    username: named(body['username']),
    ...('board' in body && { board: readBoard(body['board']), inspected: readService(body['inspected']) }),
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
  private watching = false;
  private selected = '';
  private refreshAt = 0;
  private boardSeen = -Infinity;
  private visit = 0;
  private watchingAs: number | undefined;
  private selectedAt = 0;
  private updating = 0;
  /** The player's own notice was on the board when it was last read here. A board too old to show is still theirs. */
  private hosting = false;

  // A mutation returns the ordinary social roster before the Court refresh.
  // Keep listening across that gap if the player resumes immediately.
  get recruiting() {
    return (this.hosting || this.updating > 0) && this.watching && this.watchingAs === this.accounts.revision;
  }

  private clearSelection() {
    this.selected = '';
    this.selectedAt++;
    if (this.last?.inspected) this.last = { ...this.last, inspected: null };
  }

  /** Only while browsing a city menu or recruiting in this Court. */
  watchCourt(open: boolean, browsing = true, readingRecord = false) {
    const now = this.clock.now();
    if (this.watchingAs !== this.accounts.revision) {
      this.watchingAs = this.accounts.revision;
      this.visit++;
      this.watching = this.hosting = false;
      this.clearSelection();
    }
    if (this.last?.board && (!open || now - this.boardSeen >= 2 * BOARD_MS))
      this.last = { ...this.last, board: null, inspected: null };
    if ((!browsing || !open) && this.selected) this.clearSelection();
    if (!open) {
      if (this.watching) this.visit++;
      this.watching = this.hosting = false;
      return;
    }
    if (this.watching && now < this.refreshAt) return;
    this.watching = true;
    this.refreshAt = now + BOARD_MS;
    // Opening a service record already sends a read for this copy.
    if (!readingRecord && !this.hidden && (this.ties?.username !== null || this.ties.watch)) this.read();
  }

  private made = 0;
  /** A successful change supersedes every read already sent, even a poll started
   * after the change was requested. Other changes still have their own order. */
  private readThrough = 0;
  private changedThrough = 0;

  constructor(accounts: SocialLink['accounts'], clock: Clock) {
    [this.accounts, this.clock] = [accounts, clock];
  }

  /** Never show the prior session's friends or Company while the new one is being read. */
  get ties(): Ties | null {
    return this.revision === this.accounts.revision ? this.last : null;
  }

  /** Reads all of it now, and from the first time on each half minute; guests can follow the public watch. */
  read(): void {
    if (!this.reading) {
      this.reading = true;
      this.clock.every(READ_MS, () => {
        if (!this.hidden && (this.ties?.username !== null || this.ties.watch)) this.read();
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
    const keep = this.watching && ask !== undefined && ask !== 'inspect' && (ask === 'post' || this.recruiting);
    if (keep) this.updating++;
    try {
      return await this.send(ask, name);
    } finally {
      if (keep) this.updating--;
    }
  }

  private async send(ask: string | undefined, name: string): Promise<string | null> {
    if (ask === 'inspect') {
      this.clearSelection();
      if (!name) return null;
      if (!this.watching) return 'Open Social in Sol Court first.';
      this.selected = name;
      ask = undefined;
    }
    const mine = ++this.made;
    const { revision } = this.accounts;
    const visit = this.visit;
    const selectedAt = this.selectedAt;
    const request =
      ask !== undefined
        ? { ask, name }
        : this.watching && this.watchingAs === revision
          ? { ask: 'court', name: this.selected }
          : undefined;
    const answer = await this.accounts.social(request, true);
    if (revision !== this.accounts.revision) return 'Account changed. Try again.';
    if (typeof answer === 'string') return answer;
    const change = ask !== undefined;
    if (mine > (change ? this.changedThrough : this.readThrough)) {
      if (change) this.changedThrough = mine;
      this.readThrough = change ? this.made : mine;
      [this.last, this.revision] = [tiesOf(answer), revision];
      if (this.last.board) {
        if (visit === this.visit && this.watching && this.last.username) {
          const { board, username } = this.last;
          this.boardSeen = this.clock.now();
          this.hosting = board.notices.some((row) => row.name === username);
        } else this.last = { ...this.last, board: null, inspected: null };
      }
      if (
        this.last.inspected &&
        (!this.last.board ||
          selectedAt !== this.selectedAt ||
          this.selected !== this.last.inspected.name ||
          this.last.blocked.includes(this.selected))
      )
        this.last = { ...this.last, inspected: null };
    }
    // Refresh the board or any overlapping request from the committed roster.
    if (change && (this.watching || mine < this.made)) await this.ask().catch(() => undefined);
    return null;
  }
}
