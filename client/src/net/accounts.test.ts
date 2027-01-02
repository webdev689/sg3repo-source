import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Store } from '../platform/platform.ts';
import { AccountLink, type Locks, PATIENCE_MS, SignInDown, TooManyTries } from './accounts.ts';

const ORIGIN = 'http://127.0.0.1:8788';
const token = (digit: string) => digit.repeat(64);

/** A store kept in memory. */
function memoryStore(kept = new Map<string, unknown>()): Store & { kept: Map<string, unknown> } {
  return {
    kept,
    read: (key) => Promise.resolve(kept.get(key)),
    keep: (key, value) => Promise.resolve(void kept.set(key, value)),
  };
}

interface Asked {
  readonly url: string;
  readonly authorization: string | undefined;
}

/** One lock of the browser's by name, held by one tab at a time. */
function browserLocks(): Locks {
  const turns = new Map<string, Promise<unknown>>();
  return (name, held) => {
    const turn = (turns.get(name) ?? Promise.resolve()).then(held);
    turns.set(
      name,
      turn.catch(() => undefined),
    );
    return turn;
  };
}

/** Accounts that make guests `a`, `b`, … and know the tokens in `known`, answering each ask by `answer`. */
function accounts(known = new Set<string>()) {
  const asked: Asked[] = [];
  let guests = 0;
  const ask = (url: string, init?: RequestInit): Promise<Response> => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    asked.push({ url, authorization: headers['Authorization'] });
    if (url.endsWith('/v1/guest')) {
      const made = token('abcdef'[guests++] ?? 'f');
      known.add(made);
      return Promise.resolve(Response.json({ token: made, account: 'guest' }));
    }
    const bearer = headers['Authorization']?.slice('Bearer '.length) ?? '';
    if (!known.has(bearer)) return Promise.resolve(Response.json({ error: 'not signed in' }, { status: 401 }));
    return Promise.resolve(Response.json({ ticket: `ticket-for-${bearer.slice(0, 1)}`, room: 'test-room' }));
  };
  return { asked, known, ask: ask as typeof fetch };
}

/** The ticket `link` is given for a room. */
const ticketOf = async (link: AccountLink) => (await link.ticket('test-room')).ticket;

test('a player with no session is made a guest once, even asked for two tickets at once, and the token is kept', async () => {
  const store = memoryStore();
  const { asked, ask } = accounts();
  const link = new AccountLink(ORIGIN, store, ask);
  assert.deepEqual(await Promise.all([ticketOf(link), ticketOf(link)]), ['ticket-for-a', 'ticket-for-a']);
  assert.equal(asked.filter((each) => each.url.endsWith('/v1/guest')).length, 1);
  assert.equal(store.kept.get(link.key), token('a'));
});

test('two tabs on a first visit make one guest between them, where the browser lends them one lock', async () => {
  const store = memoryStore();
  const { asked, ask } = accounts();
  const locks = browserLocks();
  const tabs = [
    new AccountLink(ORIGIN, store, ask, PATIENCE_MS, locks),
    new AccountLink(ORIGIN, store, ask, PATIENCE_MS, locks),
  ];
  assert.deepEqual(await Promise.all(tabs.map(ticketOf)), ['ticket-for-a', 'ticket-for-a']);
  assert.equal(asked.filter((each) => each.url.endsWith('/v1/guest')).length, 1);
});

test('a kept session is used again, by a new page too, and sent only to the accounts it came from, as a bearer', async () => {
  const store = memoryStore(new Map([[`session@${ORIGIN}`, token('b')]]));
  const { asked, ask } = accounts(new Set([token('b')]));
  assert.equal(await ticketOf(new AccountLink(ORIGIN, store, ask)), 'ticket-for-b');
  assert.deepEqual(asked, [{ url: `${ORIGIN}/v1/ticket`, authorization: `Bearer ${token('b')}` }]);
  const elsewhere = new AccountLink('http://localhost:8788', store, ask);
  await elsewhere.ticket('test-room');
  assert.equal(asked.at(-1)?.authorization, `Bearer ${token('a')}`, 'other accounts never see the first token');
  assert.equal(store.kept.get(`session@${ORIGIN}`), token('b'));
});

test('a session the accounts no longer know is let go and a new guest made, once', async () => {
  const store = memoryStore(new Map([[`session@${ORIGIN}`, token('9')]]));
  const { asked, ask } = accounts();
  assert.equal(await ticketOf(new AccountLink(ORIGIN, store, ask)), 'ticket-for-a');
  assert.equal(store.kept.get(`session@${ORIGIN}`), token('a'));
  assert.equal(asked.length, 3);
  const refusing = ((url: string) =>
    Promise.resolve(
      url.endsWith('/v1/guest')
        ? Response.json({ token: token('c') })
        : Response.json({ error: 'not signed in' }, { status: 401 }),
    )) as typeof fetch;
  await assert.rejects(new AccountLink(ORIGIN, memoryStore(), refusing).ticket('test-room'), SignInDown);
});

test('a tab whose session is refused takes the one another tab signed in to, and never writes over it', async () => {
  const store = memoryStore(new Map([[`session@${ORIGIN}`, token('9')]]));
  const signing = new AccountLink(ORIGIN, store, () => Promise.resolve(Response.json({ token: token('b') })));
  const words = 'Your sign-in lapsed after 30 days away: sign in again.';
  const ask = (async (_url: string, init?: RequestInit) => {
    const authorization = (init?.headers as Record<string, string>)['Authorization'];
    if (authorization === `Bearer ${token('b')}`) return Response.json({ ticket: 'signed-in', room: 'test-room' });
    // The other tab signs in while this one's lapsed session is being refused.
    assert.equal(await signing.signIn('Mariner', 'long enough'), null);
    return Response.json({ error: words }, { status: 401 });
  }) as typeof fetch;
  const refused = new AccountLink(ORIGIN, store, ask);
  assert.equal(await ticketOf(refused), 'signed-in');
  assert.equal(store.kept.get(refused.key), token('b'), 'the sign-in is kept');
  assert.equal(refused.said, null, 'signed in, so told of no lapse');
});

test('a tab whose own guest failed leaves the one another tab made', async () => {
  const store = memoryStore();
  const { ask } = accounts();
  const down = (() => Promise.resolve(new Response('', { status: 502 }))) as typeof fetch;
  const failing = new AccountLink(ORIGIN, store, down).ticket('test-room');
  await new AccountLink(ORIGIN, store, ask).ticket('test-room');
  await assert.rejects(failing, SignInDown);
  assert.equal(store.kept.get(`session@${ORIGIN}`), token('a'));
});

test('a page told its sign-in lapsed keeps the words for the account screen, and plays on as a guest', async () => {
  const words = 'Your sign-in lapsed after 30 days away: sign in again.';
  const ask = ((url: string, init?: RequestInit) => {
    const authorization = (init?.headers as Record<string, string>)['Authorization'];
    if (url.endsWith('/v1/guest') || url.endsWith('/v1/login'))
      return Promise.resolve(Response.json({ token: token(url.endsWith('/v1/guest') ? 'a' : 'b') }));
    if (url.endsWith('/v1/register')) return Promise.resolve(Response.json({}));
    if (authorization === `Bearer ${token('9')}`)
      return Promise.resolve(Response.json({ error: words }, { status: 401 }));
    if (authorization === `Bearer ${token('8')}`)
      return Promise.resolve(Response.json({ error: 'You are not signed in: sign in first.' }, { status: 401 }));
    return Promise.resolve(Response.json({ ticket: 'ticket', room: 'test-room' }));
  }) as typeof fetch;
  const unknown = new AccountLink(ORIGIN, memoryStore(new Map([[`session@${ORIGIN}`, token('8')]])), ask);
  await unknown.ticket('test-room');
  assert.equal(unknown.said, null, 'a token the accounts do not know says nothing');
  const store = memoryStore(new Map([[`session@${ORIGIN}`, token('9')]]));
  const link = new AccountLink(ORIGIN, store, ask);
  assert.equal(await ticketOf(link), 'ticket');
  assert.deepEqual([store.kept.get(link.key), link.said], [token('a'), words], 'a new guest, told why');
  assert.equal(await link.signIn('Mariner', 'long enough'), null);
  assert.equal(link.said, null, 'signed in again');
  link.said = words;
  assert.equal(await link.register('Mariner', 'long enough'), null);
  assert.equal(link.said, null, 'or named anew');
});

test('accounts that do not answer in time, or answer nonsense, give no ticket, and are asked afresh next time', async () => {
  // Node lets the abort's timer go unwaited for, so the ask holds the test open until it is aborted.
  const silent = ((_url: string, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      const holding = setTimeout(() => undefined, 1000);
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(holding);
        reject(new DOMException('late', 'TimeoutError'));
      });
    })) as typeof fetch;
  await assert.rejects(new AccountLink(ORIGIN, memoryStore(), silent, 5).ticket('test-room'), SignInDown);
  let answers = 0;
  const nonsense = (() =>
    Promise.resolve(answers++ === 0 ? new Response('<html>') : Response.json({ token: token('d') }))) as typeof fetch;
  const link = new AccountLink(ORIGIN, memoryStore(), nonsense);
  await assert.rejects(link.ticket('test-room'), SignInDown);
  await assert.rejects(link.ticket('test-room'), SignInDown);
  assert.equal(answers, 3, 'the guest was asked for again after the first failed');
});

test('accounts that refuse too many tries give no ticket, and say how long to wait before the next', async () => {
  const refusing = (refused: string) =>
    ((url: string) =>
      Promise.resolve(
        url.endsWith(refused)
          ? Response.json(
              { error: 'Too many tries: wait a minute.' },
              { status: 429, headers: { 'Retry-After': '60' } },
            )
          : Response.json(url.endsWith('/v1/guest') ? { token: token('e') } : { ticket: 'ticket', room: 'test-room' }),
      )) as typeof fetch;
  for (const refused of ['/v1/guest', '/v1/ticket']) {
    const asking = new AccountLink(ORIGIN, memoryStore(), refusing(refused)).ticket('test-room');
    await assert.rejects(asking, (error) => error instanceof TooManyTries && error.waitMs === 60_000, refused);
  }
});

/** Accounts that make guest `a` and name its account `username` once, refusing a name taken as the service words it. */
function namingAccounts() {
  const asked: { url: string; authorization: string | undefined; body: unknown }[] = [];
  const named = new Set<string>(['Taken']);
  const ask = (url: string, init?: RequestInit): Promise<Response> => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    asked.push({ url, authorization: headers['Authorization'], body });
    if (url.endsWith('/v1/guest')) return Promise.resolve(Response.json({ token: token('a') }));
    if (headers['Authorization'] !== `Bearer ${token('a')}`)
      return Promise.resolve(Response.json({ error: 'not signed in' }, { status: 401 }));
    const { username } = body as { username: string };
    if (named.has(username))
      return Promise.resolve(Response.json({ error: 'That username is taken: choose another.' }, { status: 409 }));
    named.add(username);
    return Promise.resolve(Response.json({ account: { id: 'a', username } }));
  };
  return { asked, ask: ask as typeof fetch };
}

test('registration names the guest the player is, made first, sending the entry only to the accounts, as a bearer', async () => {
  const store = memoryStore();
  const { asked, ask } = namingAccounts();
  assert.equal(await new AccountLink(ORIGIN, store, ask).register('Kestrel', 'a long password'), null);
  assert.deepEqual(asked.at(-1), {
    url: `${ORIGIN}/v1/register`,
    authorization: `Bearer ${token('a')}`,
    body: { username: 'Kestrel', password: 'a long password' },
  });
  assert.equal(asked[0]?.url, `${ORIGIN}/v1/guest`);
  assert.equal(store.kept.get(`session@${ORIGIN}`), token('a'), 'the named account keeps the session');
});

test("a refused registration answers the accounts' words; a forgotten session is let go and a guest made, once", async () => {
  const { ask } = namingAccounts();
  const stale = memoryStore(new Map([[`session@${ORIGIN}`, token('9')]]));
  assert.equal(
    await new AccountLink(ORIGIN, stale, ask).register('Taken', 'a long password'),
    'That username is taken: choose another.',
  );
  assert.equal(stale.kept.get(`session@${ORIGIN}`), token('a'));
  const silent = (() => Promise.resolve(new Response('<html>', { status: 502 }))) as typeof fetch;
  const kept = memoryStore(new Map([[`session@${ORIGIN}`, token('b')]]));
  await assert.rejects(new AccountLink(ORIGIN, kept, silent).register('Kestrel', 'a long password'), SignInDown);
});

test("signing in takes the account's session in place of this browser's guest, and its tickets use it", async () => {
  const store = memoryStore(new Map([[`session@${ORIGIN}`, token('a')]]));
  const { asked, known, ask } = accounts(new Set([token('a')]));
  const signIns = (url: string, init?: RequestInit): Promise<Response> => {
    if (!url.endsWith('/v1/login')) return ask(url, init);
    asked.push({ url, authorization: undefined });
    const { password } = JSON.parse(init?.body as string) as { password: string };
    if (password !== 'a long password')
      return Promise.resolve(Response.json({ error: 'Wrong username or password: try again.' }, { status: 401 }));
    known.add(token('7'));
    return Promise.resolve(Response.json({ token: token('7'), account: { id: 'k', username: 'Kestrel' } }));
  };
  const link = new AccountLink(ORIGIN, store, signIns as typeof fetch);
  assert.equal(await link.signIn('Kestrel', 'not it at all'), 'Wrong username or password: try again.');
  assert.equal(store.kept.get(link.key), token('a'), 'a refused sign-in keeps the guest');
  assert.equal(await link.signIn('Kestrel', 'a long password'), null);
  assert.equal(store.kept.get(link.key), token('7'));
  assert.equal(await ticketOf(link), 'ticket-for-7');
  assert.equal(asked.at(-1)?.authorization, `Bearer ${token('7')}`);
  const silent = (() => Promise.resolve(new Response('<html>', { status: 502 }))) as typeof fetch;
  await assert.rejects(new AccountLink(ORIGIN, memoryStore(), silent).signIn('Kestrel', 'a long password'), SignInDown);
});

/** Accounts that answer each path by `answers`, over a session already kept. */
function answering(answers: Record<string, (body: unknown) => Response>) {
  const store = memoryStore(new Map([[`session@${ORIGIN}`, token('b')]]));
  const bodies: Record<string, unknown> = {};
  const ask = ((url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    bodies[path] = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : null;
    return Promise.resolve(answers[path]?.(bodies[path]) ?? new Response(null, { status: 503 }));
  }) as typeof fetch;
  return { store, bodies, link: new AccountLink(ORIGIN, store, ask) };
}
const refusal = (error: string, status: number) => Response.json({ error }, { status });

test("a sign-in with Discord takes that account's session by the nonce this browser kept, once", async () => {
  const to = 'https://discord.com/oauth2/authorize?state=s';
  const { store, bodies, link } = answering({
    '/v1/discord/start': () => Response.json({ to, nonce: 'the nonce' }),
    '/v1/discord/finish': () => Response.json({ token: token('9'), account: { id: 'k' } }),
  });
  assert.deepEqual(await link.toDiscord('https://game/play/', false, ''), { to });
  assert.deepEqual(bodies['/v1/discord/start'], { back: 'https://game/play/', link: false, password: '' });
  assert.equal(await link.fromDiscord({ code: 'the code' }), 'Signed in with Discord.');
  assert.deepEqual(bodies['/v1/discord/finish'], { code: 'the code', nonce: 'the nonce' });
  assert.equal(store.kept.get(link.key), token('9'));
  await link.fromDiscord({ code: 'the code' });
  assert.deepEqual(bodies['/v1/discord/finish'], { code: 'the code', nonce: '' }, 'the nonce is spent');
});

test('Discord linked keeps this session; cancelled or failed asks the accounts nothing', async () => {
  let username: string | null = 'Kestrel';
  const { store, bodies, link } = answering({
    '/v1/discord/finish': () => Response.json({ account: { id: 'b', username, discord: true } }),
  });
  assert.equal(await link.fromDiscord({ code: 'c' }), 'Discord is linked to your account.');
  username = null;
  assert.equal(await link.fromDiscord({ code: 'c' }), 'Signed in with Discord.', 'to a guest not named yet');
  assert.equal(store.kept.get(link.key), token('b'));
  delete bodies['/v1/discord/finish'];
  assert.match(await link.fromDiscord('cancelled'), /canceled/);
  assert.match(await link.fromDiscord('failed'), /try again/);
  assert.deepEqual(bodies, {});
});

test('the page is sent to Discord and nowhere else', async () => {
  const { link } = answering({
    '/v1/discord/start': () => Response.json({ to: 'https://discord.com.example/', nonce: 'n' }),
  });
  await assert.rejects(link.toDiscord('https://game/', false, ''), SignInDown);
});

test("leaving everywhere or deleting makes this browser a new guest's, and a refusal changes nothing", async () => {
  for (const how of ['signOutEverywhere', 'delete'] as const) {
    const path = how === 'delete' ? '/v1/account/delete' : '/v1/logout/everywhere';
    let answer = refusal('That is not your password: try again.', 403);
    const { store, bodies, link } = answering({ [path]: () => answer });
    assert.equal(await link.leaveAll(how, 'a password'), 'That is not your password: try again.');
    assert.equal(store.kept.get(link.key), token('b'));
    answer = new Response(null, { status: 204 });
    assert.equal(await link.leaveAll(how, 'a password'), null);
    assert.equal(store.kept.get(link.key), null);
    assert.deepEqual(bodies[path], how === 'delete' ? { password: 'a password' } : null);
  }
});

test('signing out forgets the session here, the accounts answering or not', async () => {
  const { store, link } = answering({});
  await link.signOut();
  assert.equal(store.kept.get(link.key), null);
});

test('an ask of a session the accounts ended is refused in their words, and never asked again as a new guest', async () => {
  const { store, bodies, link } = answering({ '/v1/account/delete': () => refusal('Sign in first.', 401) });
  assert.equal(await link.leaveAll('delete', ''), 'Sign in first.');
  assert.equal(store.kept.get(link.key), null);
  assert.deepEqual(Object.keys(bodies), ['/v1/account/delete']);
});

test("registration sends no password for an account Discord keeps, and Settings reads the accounts' word of it", async () => {
  const { bodies, link } = answering({
    '/v1/register': () => Response.json({ account: { id: 'b' } }),
    '/v1/me': () =>
      Response.json({
        account: { id: 'b', username: 'Kestrel', discord: true },
        hasPassword: false,
        asksPassword: false,
      }),
  });
  assert.equal(await link.register('Kestrel', ''), null);
  assert.deepEqual(bodies['/v1/register'], { username: 'Kestrel' });
  assert.deepEqual(await link.account(), {
    username: 'Kestrel',
    discord: true,
    hasPassword: false,
    asksPassword: false,
  });
});

test("a player's ties are read, or changed by an ask, and a refusal comes back in the accounts' own words", async () => {
  const store = memoryStore();
  const said: [url: string, body: unknown][] = [];
  let answer = () => Response.json({ username: 'Rey' });
  const ask = ((url: string, init?: RequestInit) => {
    if (url.endsWith('/v1/guest')) return Promise.resolve(Response.json({ token: token('a') }));
    said.push([url.slice(ORIGIN.length), typeof init?.body === 'string' ? JSON.parse(init.body) : null]);
    return Promise.resolve(answer());
  }) as typeof fetch;
  const link = new AccountLink(ORIGIN, store, ask);
  assert.deepEqual(await link.social(), { username: 'Rey' });
  assert.deepEqual(await link.social({ ask: 'request', name: 'Sol' }), { username: 'Rey' });
  assert.deepEqual(said, [
    ['/v1/social', null],
    ['/v1/social/ask', { ask: 'request', name: 'Sol' }],
  ]);
  await link.social(undefined, true);
  await link.social({ ask: 'court', name: '' }, true);
  await link.social({ ask: 'watch', name: 'friend:p2' }, true);
  assert.deepEqual(said.slice(2), [
    ['/v1/social', { watch: true }],
    ['/v1/social', { ask: 'court', name: '', watch: true }],
    ['/v1/social/ask', { ask: 'watch', name: 'friend:p2', watch: true }],
  ]);
  const kept = new Map(store.kept);
  answer = () => Response.json({ error: 'No player has that username.' }, { status: 404 });
  assert.equal(await link.social({ ask: 'request', name: 'Nobody' }), 'No player has that username.');
  answer = () => Response.json({ error: 'not signed in' }, { status: 401 });
  await link.social();
  assert.deepEqual(store.kept, kept, 'the session is the next join to let go of');
  answer = () => new Response(null, { status: 503 });
  await assert.rejects(link.social(), SignInDown);
});

test('chat asks for AI radio on feeds and sends without changing moderation reports', async () => {
  const bodies: unknown[] = [];
  const scope = token('c');
  const send = ((_url: string, init?: RequestInit) => {
    bodies.push(JSON.parse(init!.body as string));
    return Promise.resolve(Response.json({ self: 'Rey', scope, lines: [], reported: true }));
  }) as typeof fetch;
  const link = new AccountLink(ORIGIN, memoryStore(new Map([[`session@${ORIGIN}`, token('b')]])), send);
  const base = { kind: 'chat', ask: 3, channel: 'court' } as const;
  await link.chat(base);
  await link.chat({ ...base, scope, text: 'Ready?' });
  await link.chat({ ...base, scope, id: 'report' });
  assert.deepEqual(bodies, [
    { channel: 'court', radio: true },
    { channel: 'court', scope, text: 'Ready?', radio: true },
    { channel: 'court', scope, id: 'report' },
  ]);
});

test("a commander's crew is asked for by slot with the session, and a refusal without it says only why", async () => {
  const bodies: unknown[] = [];
  let answer = Response.json({ crew: 'the crew', refused: null, now: 5 });
  const ask = ((_url: string, init?: RequestInit) => {
    bodies.push(JSON.parse(init!.body as string));
    return Promise.resolve(answer);
  }) as typeof fetch;
  const link = new AccountLink(ORIGIN, memoryStore(new Map([[`session@${ORIGIN}`, token('b')]])), ask);
  const order = { desk: 'market', id: 'Jovian', order: { revision: '1', key: 'throwable/Frag' } } as const;
  assert.deepEqual(await link.crew(2, order), { crew: 'the crew', refused: null, now: 5 });
  const titles = { earned: [9], tasks: { stands: 3 } };
  answer = Response.json({ crew: null, refused: null, titles });
  assert.deepEqual(await link.crew(2), { crew: null, refused: null, titles });
  for (const wrong of [null, {}, { earned: [9] }, { earned: 9, tasks: {} }]) {
    answer = Response.json({ crew: null, refused: null, titles: wrong });
    assert.deepEqual(await link.crew(2), { crew: null, refused: null });
  }
  answer = Response.json({ crew: null, refused: 'Sign with a foundry first.' });
  assert.deepEqual(await link.crew(2), { crew: null, refused: 'Sign with a foundry first.' });
  answer = Response.json({ error: 'Not in Sol Court.' }, { status: 409 });
  assert.deepEqual(await link.crew(2), { refused: 'Not in Sol Court.' });
  assert.deepEqual(bodies, [{ slot: 2, order }, ...Array.from({ length: 7 }, () => ({ slot: 2 }))]);
  answer = new Response('', { status: 502 });
  await assert.rejects(link.crew(2), SignInDown);
});

test('a receipt lookup names the slot and flight and needs explicit confirmation', async () => {
  let confirmed = false;
  const ask = ((_url: string, init?: RequestInit) => {
    assert.deepEqual(JSON.parse(init!.body as string), { slot: 2, receipt: 'return' });
    return Promise.resolve(Response.json(confirmed ? { paid: true } : { crew: null }));
  }) as typeof fetch;
  const link = new AccountLink(ORIGIN, memoryStore(new Map([[`session@${ORIGIN}`, token('b')]])), ask);
  assert.equal(await link.paid(2, 'return'), false);
  confirmed = true;
  assert.equal(await link.paid(2, 'return'), true);
});

test('authenticated crew replies accept only complete delivery receipts', async () => {
  const receipts = [
    {
      id: 'thank-you',
      at: 1000,
      subject: 'For the crew',
      body: 'Supplies delivered.',
      credits: 0,
      shards: 10,
      alloy: 4,
    },
  ];
  let deliveries: unknown = { alias: 'Kestrel', receipts };
  const ask = () => Promise.resolve(Response.json({ crew: '{}', deliveries }));
  const link = new AccountLink(ORIGIN, memoryStore(new Map([[`session@${ORIGIN}`, token('b')]])), ask);
  assert.deepEqual((await link.crew(1)).deliveries, deliveries);
  deliveries = { alias: 'Kestrel', receipts: [{ ...receipts[0], shards: -10 }] };
  assert.equal((await link.crew(1)).deliveries, undefined);
  deliveries = { alias: 'Kestrel', receipts: [{ ...receipts[0], at: null }] };
  assert.equal((await link.crew(1)).deliveries, undefined);
});

test('the register may answer a plain read that nothing changed since the revision it names, and only that', async () => {
  let pulse: object = { pulse: true, revision: 4, positions: {} };
  const ask = (() => Promise.resolve(Response.json(pulse))) as typeof fetch;
  const link = new AccountLink(ORIGIN, memoryStore(new Map([[`session@${ORIGIN}`, token('b')]])), ask);
  assert.deepEqual(await link.unions({ slot: 1, revision: 4 }), pulse);
  await assert.rejects(link.unions({ slot: 1 }), /out of reach/, 'a whole read is answered whole');
  await assert.rejects(link.unions({ slot: 1, revision: 4, nonce: 'one', action: { type: 'leave' } }), /out of reach/);
  pulse = { pulse: true, revision: 5, positions: {} };
  await assert.rejects(link.unions({ slot: 1, revision: 4 }), /out of reach/);
});

test('only a saved sign-in’s first successful run ticket starts a fresh deck', async () => {
  const store = memoryStore(new Map([['session@' + ORIGIN, token('a')]]));
  const bodies: unknown[] = [];
  const ask = ((url: string, init: RequestInit) => {
    if (url.endsWith('/v1/login')) return Promise.resolve(Response.json({ token: token('b') }));
    assert.ok(typeof init.body === 'string');
    bodies.push(JSON.parse(init.body));
    return Promise.resolve(
      bodies.length === 2 ? new Response(null, { status: 503 }) : Response.json({ ticket: 'ticket', room: 'test' }),
    );
  }) as typeof fetch;
  const link = new AccountLink(ORIGIN, store, ask);
  await link.ticket('court');
  await assert.rejects(link.ticket('run'), SignInDown);
  await link.ticket('run');
  await link.ticket('run', 1);
  await new AccountLink(ORIGIN, store, ask).ticket('run');
  assert.equal(await link.signIn('Kestrel', 'a long password'), null);
  await link.ticket('run');
  assert.deepEqual(bodies, [
    { room: 'court', slot: 0 },
    { room: 'run', slot: 0, fresh: true },
    { room: 'run', slot: 0, fresh: true },
    { room: 'run', slot: 1 },
    { room: 'run', slot: 0, fresh: true },
    { room: 'run', slot: 0 },
  ]);
});
