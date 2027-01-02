import type { UnionRequest, UnionAnswer, UnionPulse } from '../platform/union.ts';
import { isDeliveries, type Deliveries } from '../../../shared/crew/deliveries.ts';
// The game's side of the accounts: the player's session, made a guest's on first need, and a one-time ticket before
// each join of a room. The token is kept in the game's own store under the accounts' origin, and is sent only there,
// only as a bearer token: never to the rooms, never in an address.

import { marketGlyphs } from '../../../shared/crew/marketBanners.ts';
import { readChatFeed } from '../../../shared/chat.ts';
import type { ChatAnswer, ChatAsk } from '../platform/chat.ts';
import type { CrewOrder } from '../../../shared/crew/crewOrder.ts';
import { isTitleRecord } from '../../../shared/crew/titleTasks.ts';
import { RUN, SLOTS } from '../../../shared/rooms/roomNames.ts';
import type { CrewSaid } from '../platform/crewSaid.ts';
import type { AccountSaid, DiscordCame } from '../platform/accountMessages.ts';
import type { Store } from '../platform/platform.ts';

type CrewAnswer = Omit<CrewSaid, 'kind' | 'slot' | 'ask'> & { readonly deliveries?: Deliveries };

/** How long an ask of the accounts may go unanswered, milliseconds, before it is given up. */
export const PATIENCE_MS = 10_000;

/** A session token as the accounts make one. */
const TOKEN = /^[0-9a-f]{64}$/;
/** What the accounts say of a named account's session unseen for 30 days, which they end (`LAPSED`,
 *  `server/accounts/sessions.ts`). */
const LAPSED = 'Your sign-in lapsed after 30 days away: sign in again.';
/** Discord's own site, the only place a sign-in may send the page. */
const DISCORD = 'https://discord.com/';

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

/** A one-time ticket, the room it joins, and the copy of the city to ask first, `back` where that is the player's own
 *  place kept as their link dropped. */
export interface Ticket {
  readonly ticket: string;
  readonly room: string;
  readonly copy?: number;
  readonly back?: boolean;
}

/** An account's commanders as the accounts say them: whose they are, and each slot's file, its JSON, or null. */
export interface AccountCommanders {
  readonly founder?: boolean;
  readonly purchases?: readonly (readonly number[])[];
  readonly id: string;
  readonly username: string | null;
  /** Whether Discord keeps the account. */
  readonly discord: boolean;
  readonly files: readonly (string | null)[];
}

/** An answer's commanders, or null where it is none. */
function commandersOf({ status, body }: Answered): AccountCommanders | null {
  const { account, files } = body;
  if (status !== 200 || typeof account !== 'object' || account === null || !Array.isArray(files)) return null;
  const { id, username = null, discord } = account as Record<string, unknown>;
  if (typeof id !== 'string' || (username !== null && typeof username !== 'string') || files.length !== SLOTS)
    return null;
  const kept = files.map((file: unknown) => (typeof file === 'string' ? file : null));
  const bought = body['purchases'];
  const purchases = Array.isArray(bought) && bought.length === SLOTS ? bought.map(marketGlyphs) : undefined;
  return {
    id,
    username,
    discord: discord === true,
    ...(body['founder'] === true && { founder: true }),
    ...(purchases && { purchases }),
    files: kept,
  };
}

/** An answer's account, or null where it is none. */
function accountOf({ status, body }: Pick<Answered, 'status' | 'body'>): AccountSaid | null {
  const { account, hasPassword, asksPassword } = body;
  if (status !== 200 || typeof account !== 'object' || account === null) return null;
  const { username, discord } = account as Record<string, unknown>;
  return {
    username: typeof username === 'string' ? username : null,
    discord: discord === true,
    hasPassword: hasPassword === true,
    asksPassword: asksPassword === true,
  };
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
  private changes = 0;
  /** A saved token opens a new game once. Room retries and commander selection reuse it. */
  private entered = -1;

  /** Changes when a different account could answer. No token leaves the link. */
  get revision(): number {
    return this.changes;
  }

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

  /** The store's key for the nonce of the Discord sign-in this browser began. */
  private get nonceKey(): string {
    return `discord@${this.origin}`;
  }

  /** A one-time ticket to join `room` with the commander in `slot`, and the room it names: the player's own where
   *  `room` is `RUN`, and for the city the copy where their friends are, the friend named `beside` first. Fails as
   *  `answered` does. */
  ticket(room: string, slot = 0, beside: string | null = null): Promise<Ticket> {
    return this.answered(
      async (token) => {
        const revision = this.changes;
        const fresh = room === RUN && this.entered !== revision;
        const body = { room, slot, ...(beside !== null && { beside }), ...(fresh && { fresh }) };
        const answer = await this.send('POST', '/v1/ticket', body, token);
        if (fresh && answer.status === 200 && this.changes === revision) this.entered = revision;
        return answer;
      },
      ({ status, body: { ticket, room: named, copy, back } }) =>
        status === 200 && typeof ticket === 'string' && typeof named === 'string'
          ? { ticket, room: named, ...(typeof copy === 'number' && { copy, back: back === true }) }
          : null,
    );
  }

  /** Never replay a send or report under a renewed session. Read the room again after a move. */
  async chat({ channel, scope, text, id, ask }: ChatAsk): Promise<ChatAnswer> {
    const body = id !== undefined ? { channel, scope, id } : { channel, scope, text, radio: true };
    const path = id !== undefined ? '/v1/chat/report' : '/v1/chat';
    const reply = await this.send('POST', path, body, await this.token());
    const { error, reported } = reply.body;
    const ok = id !== undefined ? reported === true || null : readChatFeed(reply.body);
    if (reply.status === 200 && ok) return { kind: 'chatAnswer', ask, answer: ok };
    return {
      kind: 'chatAnswer',
      ask,
      answer: typeof error === 'string' ? error : 'Chat is unavailable. Try again.',
      reset: [401, 403, 409].includes(reply.status),
      ...(reply.status === 401 && { expired: true }),
    };
  }

  /** Whom the player is tied to, after doing `ask` where one is given; or the accounts' refusal, in words. A session
   *  they no longer know is left for the room's next join to let go of, as the game still plays as it. Throws
   *  `SignInDown` when the accounts give neither, and `NotReached` when they are not reached. */
  async social(
    ask?: { readonly ask: string; readonly name: string },
    watch = false,
  ): Promise<Answered['body'] | string> {
    const answer = await this.send(
      'POST',
      ask && ask.ask !== 'court' ? '/v1/social/ask' : '/v1/social',
      watch ? { ...ask, watch: true } : ask,
      await this.token(),
    );
    if (answer.status === 200) return answer.body;
    const why = answer.body['error'];
    if (typeof why === 'string') return why;
    throw new SignInDown('the accounts did not answer');
  }

  /** Ask only whether this commander's mission has reached their ledger. */
  async paid(slot: number, receipt: string): Promise<boolean> {
    const answer = await this.send('POST', '/v1/crew', { slot, receipt }, await this.token());
    if (answer.status !== 200) throw new SignInDown('the receipt lookup failed');
    return answer.body['paid'] === true;
  }

  async unions(request: UnionRequest): Promise<UnionAnswer | UnionPulse> {
    const reply = await this.send('POST', '/v1/union', request, await this.token());
    heldToLimit(reply);
    const { view, revision, error } = reply.body;
    if (reply.status === 200 && reply.body['pulse'] === true && !request.action && revision === request.revision)
      return reply.body as unknown as UnionPulse;
    if (view && typeof revision === 'number' && (reply.status === 200 || reply.status === 409))
      return reply.body as unknown as UnionAnswer;
    throw new Error(typeof error === 'string' ? error : 'The Unionmaster is out of reach.');
  }

  /** The crew of the commander in `slot`, after doing `order` where one is given: its JSON, or null for one who has
   *  none, how far their titles are, and why the order was not done, in words. Only the words where the accounts said
   *  nothing of the crew. Throws as `social` does. */
  async crew(slot: number, order?: CrewOrder): Promise<CrewAnswer> {
    const answer = await this.send('POST', '/v1/crew', { slot, ...(order && { order }) }, await this.token());
    const { crew, refused, now, titles, error, deliveries } = answer.body;
    if (answer.status === 200 && (typeof crew === 'string' || crew === null))
      return {
        ...{ crew, refused: typeof refused === 'string' ? refused : null },
        ...(typeof now === 'number' && { now }),
        // Accounts from before the tasks say nothing of them.
        ...(isTitleRecord(titles) && { titles }),
        ...(isDeliveries(deliveries) && { deliveries }),
      };
    if (typeof error === 'string') return { refused: error };
    throw new SignInDown('the accounts did not answer');
  }

  /** Says the commander in `slot` is on their vessel's deck, and answers whose vessels are round the planet with it, or
   *  null without an answer. Throws `NotReached` when the accounts are not reached. */
  async orbit(slot: number, busy = false): Promise<Answered['body'] | null> {
    const answer = await this.send('POST', '/v1/orbit', { slot, busy }, await this.token());
    return answer.status === 200 ? answer.body : null;
  }

  /** The war for the galaxy as it stands, or null without an answer. Throws `NotReached` when the accounts are not
   *  reached. */
  async war(): Promise<Answered['body'] | null> {
    const answer = await this.send('GET', '/v1/war', undefined, await this.token());
    return answer.status === 200 ? answer.body : null;
  }

  /** Ask to back a target. Only the room can supply the mission that counts it. */
  async council(slot: number, opened: number, region: string): Promise<Answered['body'] | string> {
    const answer = await this.send('POST', '/v1/council', { slot, opened, region }, await this.token());
    if (answer.status === 200) return answer.body;
    const why = answer.body['error'];
    if (typeof why === 'string') return why;
    throw new SignInDown('the accounts did not answer');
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

  /** Names the player's account: the guest it plays as, made first where it is none yet, takes `username` and
   *  `password`, which is empty for an account Discord keeps. Null once named; else the accounts' refusal, in their
   *  words for the player (a name taken, too many tries). A token the accounts no longer know is let go and a new
   *  guest made, once. Throws `SignInDown` when the accounts give no answer or no guest, `TooManyNewPlayers` when they
   *  make none, and `NotReached` when they are not reached. */
  async register(username: string, password: string): Promise<string | null> {
    const entry = { username, ...(password !== '' && { password }) };
    for (let tries = 0; tries < 2; tries++) {
      const asked = this.token();
      const answer = await this.send('POST', '/v1/register', entry, await asked);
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
    if (answer.status === 200 && (await this.took(answer.body['token']))) return null;
    const why = answer.body['error'];
    if (answer.status !== 200 && typeof why === 'string') return why;
    throw new SignInDown('the accounts signed no one in');
  }

  /** Whose this browser's session is. Fails as `answered` does. */
  account(): Promise<AccountSaid> {
    return this.answered((token) => this.send('GET', '/v1/me', undefined, token), accountOf);
  }

  /** Where Discord asks the player who they are, to come back to the page `back`; or the accounts' refusal, in words.
   *  `link` keeps to this account, with its `password` where it asks one. The nonce that proves the sign-in this
   *  browser's is kept in the store, as a phone may come back in another tab. Throws as `asked` does. */
  async toDiscord(back: string, link: boolean, password: string): Promise<{ readonly to: string } | string> {
    const answer = await this.asked('/v1/discord/start', { back, link, password });
    if (typeof answer === 'string') return answer;
    const { to, nonce } = answer;
    if (typeof to !== 'string' || !to.startsWith(DISCORD) || typeof nonce !== 'string')
      throw new SignInDown('the accounts named no way to Discord');
    await this.store.keep(this.nonceKey, nonce);
    return { to };
  }

  /** Finishes the sign-in Discord sent the page back from, and says in words what came of it: this browser is signed
   *  in to the account Discord keeps, or Discord is linked to its own. Throws as `asked` does. */
  async fromDiscord(came: DiscordCame): Promise<string> {
    if (came === 'cancelled') return 'Discord sign-in canceled.';
    if (came === 'failed') return 'Discord did not answer: try again.';
    const nonce = await this.store.read(this.nonceKey);
    await this.store.keep(this.nonceKey, null);
    const answer = await this.asked('/v1/discord/finish', {
      code: came.code,
      nonce: typeof nonce === 'string' ? nonce : '',
    });
    if (typeof answer === 'string') return answer;
    // A guest that is not named yet has only now an account to speak of.
    const linked = !(await this.took(answer['token'])) && !!accountOf({ status: 200, body: answer })?.username;
    return linked ? 'Discord is linked to your account.' : 'Signed in with Discord.';
  }

  /** Changes the account's password, `current` given where it asks one. Null once changed, else the accounts'
   *  refusal. Throws as `asked` does. */
  async changePassword(password: string, current: string): Promise<string | null> {
    const answer = await this.asked('/v1/password', { password, current });
    return typeof answer === 'string' ? answer : null;
  }

  /** Signs this browser out. The accounts not answering, it still forgets who was signed in. */
  async signOut(): Promise<void> {
    const session = this.token();
    await this.asked('/v1/logout').catch(() => undefined);
    await this.letGo(session);
  }

  /** Signs every browser out of the account, or with `password` (where it asks one) deletes it. Null once done, this
   *  browser a new guest's from then on; else the accounts' refusal. Throws as `asked` does. */
  async leaveAll(how: 'signOutEverywhere' | 'delete', password = ''): Promise<string | null> {
    const session = this.token();
    const answer = await (how === 'delete'
      ? this.asked('/v1/account/delete', { password })
      : this.asked('/v1/logout/everywhere'));
    if (typeof answer === 'string') return answer;
    await this.letGo(session);
    return null;
  }

  /** What `path` answers an ask of the player's own session, or its refusal in words. A session the accounts no longer
   *  know is let go, and nothing asked again as another. Throws `SignInDown` when the accounts give neither, and
   *  `NotReached` when they are not reached. */
  private async asked(path: string, body?: unknown): Promise<Readonly<Record<string, unknown>> | string> {
    const session = this.token();
    const answer = await this.send('POST', path, body, await session);
    if (answer.status === 401) await this.letGo(session);
    if (answer.status === 200 || answer.status === 204) return answer.body;
    const why = answer.body['error'];
    if (typeof why === 'string') return why;
    throw new SignInDown('the accounts did not answer');
  }

  /** Whether `token` is one, kept from then on as this browser's session. */
  private async took(token: unknown): Promise<boolean> {
    if (typeof token !== 'string' || !TOKEN.test(token)) return false;
    await this.locks(this.key, () => this.store.keep(this.key, token));
    this.changes++;
    // Password and Discord sign-in have already cleared the previous visit on the server.
    this.entered = this.changes;
    [this.session, this.said] = [Promise.resolve(token), null];
    return true;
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
    if (this.session === asked) {
      this.changes++;
      this.session = null;
    }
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
