// The game's side of the accounts: the player's session, made a guest's on first need, and a one-time ticket before
// each join of a room. The token is kept in the game's own store under the accounts' origin, and is sent only there,
// only as a bearer token: never to the rooms, never in an address.

import { SLOTS } from '../../../shared/rooms/roomNames.ts';
import type { Store } from '../platform/platform.ts';

/** How long an ask of the accounts may go unanswered, milliseconds, before it is given up. */
export const PATIENCE_MS = 10_000;

/** A session token as the accounts make one. */
const TOKEN = /^[0-9a-f]{64}$/;
/** What the accounts say of a named account's session unseen for 30 days, which they end (`LAPSED`,
 *  `server/accounts/sessions.ts`). */
const LAPSED = 'Your sign-in lapsed after 30 days away: sign in again.';

/** Runs `held` while this tab alone, of all the browser's, holds the lock `name`, and answers what it comes to. */
export type Locks = <T>(name: string, held: () => Promise<T>) => Promise<T>;

/** The browser's Web Locks, where it lends them; else none, and two tabs at once may each make a guest. */
const BROWSER_LOCKS: Locks = (name, held) =>
  typeof navigator === 'object' && 'locks' in navigator ? navigator.locks.request(name, held) : held();

/** The accounts gave no ticket: no answer in time, or a refusal. */
export class SignInDown extends Error {}

/** The accounts were not reached at all: most likely the player's own network is down, not the accounts. */
export class NotReached extends Error {}

/** The accounts refused for too many tries, and are asked nothing more for `waitMs`. */
export class TooManyTries extends SignInDown {
  readonly waitMs: number;

  constructor(waitMs: number) {
    super('the accounts refused too many tries');
    this.waitMs = waitMs;
  }
}

/** The accounts made no guest, as too many new players came this hour, and are asked nothing more for `waitMs`. */
export class TooManyNewPlayers extends TooManyTries {}

/** What an ask came to: its status (0 for no answer), its body, read as JSON where it is, and the wait a refusal for
 *  too many tries names (its `Retry-After`, in seconds), 0 where none. */
interface Answered {
  readonly status: number;
  readonly body: Readonly<Record<string, unknown>>;
  readonly waitMs: number;
}

/** An account's commanders as the accounts say them: whose they are, and each slot's file, its JSON, or null. */
export interface AccountCommanders {
  readonly id: string;
  readonly username: string | null;
  readonly files: readonly (string | null)[];
}

/** An answer's commanders, or null where it is none. */
function commandersOf({ status, body }: Answered): AccountCommanders | null {
  const { account, files } = body;
  if (status !== 200 || typeof account !== 'object' || account === null || !Array.isArray(files)) return null;
  const { id, username = null } = account as Record<string, unknown>;
  if (typeof id !== 'string' || (username !== null && typeof username !== 'string') || files.length !== SLOTS)
    return null;
  return { id, username, files: files.map((file: unknown) => (typeof file === 'string' ? file : null)) };
}

/** Throws `TooManyTries` for an answer that refused too many tries. */
function heldToLimit(answer: Answered): void {
  if (answer.status === 429) throw new TooManyTries(answer.waitMs);
}

export class AccountLink {
  private readonly origin: string;
  private readonly store: Store;
  private readonly ask: typeof fetch;
  private readonly patienceMs: number;
  private readonly locks: Locks;
  /** The session as it is being asked for, or as it was found: one at a time, so two asks make one guest. */
  private session: Promise<string> | null = null;
  /** The accounts' words for a sign-in that lapsed, which the account screen shows; null while they said none. */
  said: string | null = null;

  /** The accounts at `origin`, the token kept in `store`, which the browser's tabs share under `locks`. */
  constructor(
    origin: string,
    store: Store,
    ask: typeof fetch = (...given) => fetch(...given),
    patienceMs = PATIENCE_MS,
    locks = BROWSER_LOCKS,
  ) {
    [this.origin, this.store, this.ask, this.patienceMs, this.locks] = [origin, store, ask, patienceMs, locks];
  }

  /** The store's key for these accounts' token: a token from one accounts is never sent to another. */
  get key(): string {
    return `session@${this.origin}`;
  }

  /** A one-time ticket to join `room` with the commander in `slot`. Fails as `answered` does. */
  ticket(room: string, slot = 0): Promise<string> {
    return this.answered(
      (token) => this.send('POST', '/v1/ticket', { room, slot }, token),
      ({ status, body: { ticket } }) => (status === 200 && typeof ticket === 'string' ? ticket : null),
    );
  }

  /** The account's commanders. Fails as `answered` does. */
  commanders(): Promise<AccountCommanders> {
    return this.answered((token) => this.send('GET', '/v1/commanders', undefined, token), commandersOf);
  }

  /** Deletes the commander in `slot`, and answers those left. Fails as `answered` does. */
  deleteCommander(slot: number): Promise<AccountCommanders> {
    return this.answered((token) => this.send('POST', '/v1/commanders/delete', { slot }, token), commandersOf);
  }

  /** What `read` finds in the answer to an ask of the player's own session. A token the accounts no longer know (their
   *  database made afresh), or whose sign-in lapsed (their words for it kept in `said`), is let go and another
   *  tab's or a new guest's taken, once. Throws `SignInDown` when the accounts give no such answer, `TooManyTries`
   *  when they refuse for too many (`TooManyNewPlayers` for a guest), and `NotReached` when they are not reached. */
  private async answered<Found>(
    ask: (token: string) => Promise<Answered>,
    read: (answer: Answered) => Found | null,
  ): Promise<Found> {
    for (let tries = 0; tries < 2; tries++) {
      const asked = this.token();
      const answer = await ask(await asked);
      heldToLimit(answer);
      if (answer.status === 401) {
        if ((await this.letGo(asked)) && answer.body['error'] === LAPSED) this.said = LAPSED;
        continue;
      }
      const found = read(answer);
      if (found !== null) return found;
      break;
    }
    throw new SignInDown('the accounts did not answer');
  }

  /** Names the player's account: the guest it plays as takes `username` and `password`, made a guest first where
   *  it is none yet. Null once named; else the accounts' refusal, in their words for the player (a name taken, too
   *  many tries). A token the accounts no longer know is let go and a new guest made, once. Throws `SignInDown` when
   *  the accounts give no answer or no guest, `TooManyNewPlayers` when they make none, and `NotReached` when they are
   *  not reached. */
  async register(username: string, password: string): Promise<string | null> {
    for (let tries = 0; tries < 2; tries++) {
      const asked = this.token();
      const answer = await this.send('POST', '/v1/register', { username, password }, await asked);
      if (answer.status === 401) {
        await this.letGo(asked);
        continue;
      }
      if (answer.status === 200) {
        this.said = null;
        return null;
      }
      const why = answer.body['error'];
      if (typeof why === 'string') return why;
      break;
    }
    throw new SignInDown('the accounts named no account');
  }

  /** Signs the player in to the account named `username`: its session takes the place of this browser's. Null once
   *  signed in; else the accounts' refusal, in their words for the player (a wrong password, too many tries). Throws
   *  `SignInDown` when the accounts give neither, and `NotReached` when they are not reached. */
  async signIn(username: string, password: string): Promise<string | null> {
    const answer = await this.send('POST', '/v1/login', { username, password }, null);
    const token = answer.body['token'];
    if (answer.status === 200 && typeof token === 'string' && TOKEN.test(token)) {
      await this.locks(this.key, () => this.store.keep(this.key, token));
      [this.session, this.said] = [Promise.resolve(token), null];
      return null;
    }
    const why = answer.body['error'];
    if (answer.status !== 200 && typeof why === 'string') return why;
    throw new SignInDown('the accounts signed no one in');
  }

  private token(): Promise<string> {
    const asked = (this.session ??= this.kept());
    // A session that failed is asked for again next time, not kept failed.
    asked.catch(() => {
      if (this.session === asked) this.session = null;
    });
    return asked;
  }

  /** The token kept, or a new guest's: read, made and kept by one tab at a time, so of two tabs on a first visit the
   *  second reads the guest the first made. */
  private kept(): Promise<string> {
    return this.locks(this.key, async () => {
      const kept = await this.store.read(this.key);
      if (typeof kept === 'string' && TOKEN.test(kept)) return kept;
      const answer = await this.send('POST', '/v1/guest', undefined, null);
      if (answer.status === 429) throw new TooManyNewPlayers(answer.waitMs);
      const token = answer.body['token'];
      if (answer.status !== 200 || typeof token !== 'string' || !TOKEN.test(token))
        throw new SignInDown('the accounts made no guest');
      await this.store.keep(this.key, token);
      return token;
    });
  }

  /** Lets the refused session `asked` go, and its token where that is still the one kept: another tab may have signed
   *  in or made a guest meanwhile, which the next ask then plays as. Answers whether it was the one kept. */
  private async letGo(asked: Promise<string>): Promise<boolean> {
    if (this.session === asked) this.session = null;
    const refused = await asked;
    return this.locks(this.key, async () => {
      if ((await this.store.read(this.key)) !== refused) return false;
      await this.store.keep(this.key, null);
      return true;
    });
  }

  private async send(method: 'GET' | 'POST', path: string, body: unknown, token: string | null): Promise<Answered> {
    try {
      const answer = await this.ask(`${this.origin}${path}`, {
        method,
        headers: {
          ...(token !== null && { Authorization: `Bearer ${token}` }),
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(this.patienceMs),
      });
      const read: unknown = await answer.json().catch(() => ({}));
      const seconds = Number(answer.headers.get('Retry-After'));
      return {
        status: answer.status,
        body: typeof read === 'object' && read !== null ? (read as Record<string, unknown>) : {},
        waitMs: seconds > 0 ? seconds * 1000 : 0,
      };
    } catch (error) {
      // A fetch refused at once, not for want of time, reached no one: the player's network, not the accounts.
      if (error instanceof TypeError) throw new NotReached('the accounts were not reached');
      return { status: 0, body: {}, waitMs: 0 };
    }
  }
}
