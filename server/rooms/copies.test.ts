// The rooms' Worker and its objects whole, over stand-ins for Cloudflare's: which copy of the city a join lands in,
// that a player's own room is another kind of room, what each kind asks of the accounts, which files a mission's room
// only looks at, and when a Company's says who leads it.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import { PROTOCOL } from '../../generated/messages/ts/version.ts';
import { CLOSES, type Close } from '../../shared/rooms/closes.ts';
import { sayBytes } from '../../shared/rooms/companyForTests.ts';
import { settled } from '../../shared/rooms/hostForTests.ts';
import { PageSocket, helloBytes, walkBytes } from '../../shared/rooms/pageForTests.ts';
import { COURT, COURT_PLACES, missionRoom, runRoom, soloRoom, vesselRoom } from '../../shared/rooms/roomNames.ts';
import { warWith } from '../../shared/war/warForTests.ts';

const CLOUDFLARE = 'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }';
registerHooks({
  resolve: (specifier, context, next) => {
    if (specifier === 'cloudflare:workers') return { url: 'stand-in:cloudflare', shortCircuit: true };
    if (!specifier.endsWith('.wasm')) return next(specifier, context);
    return { url: `${new URL(specifier, context.parentURL).href}?module`, shortCircuit: true };
  },
  load: (url, context, next) => {
    if (url === 'stand-in:cloudflare') return { format: 'module', shortCircuit: true, source: CLOUDFLARE };
    if (!url.endsWith('.wasm?module')) return next(url, context);
    const bytes = readFileSync(new URL(url)).toString('base64');
    const source = `export default new WebAssembly.Module(Buffer.from('${bytes}', 'base64'))`;
    return { format: 'module', shortCircuit: true, source };
  },
});

/** A socket's two ends: the page's, which hears as any page's does here, and the one the room is given. */
class Ends extends PageSocket {
  private readonly told = new Map<string, (event: { data?: unknown }) => void>();
  readonly room = {
    accept: () => undefined,
    addEventListener: (kind: string, told: (event: { data?: unknown }) => void) => this.told.set(kind, told),
    send: (bytes: Uint8Array) => this.send(bytes),
    close: (code: number, reason: string) => this.close(code, reason),
  };

  says(bytes: Uint8Array): void {
    this.told.get('message')?.({ data: bytes });
  }

  leaves(): void {
    this.told.get('close')?.({});
  }
}

const cloudflare = {
  WebSocketPair: class {
    readonly client = new Ends();
    readonly server = this.client.room;
  },
  // Node's own refuses an upgrade's status.
  Response: class {
    readonly status: number;
    readonly webSocket: unknown;
    constructor(_body: null, init: { status: number; webSocket?: unknown }) {
      [this.status, this.webSocket] = [init.status, init.webSocket];
    }
  },
};
Object.assign(globalThis, cloudflare);
/** A module written against Cloudflare's types, which Node's project does not have: what the tests use of it. */
const moduleOf = (name: string): Promise<unknown> => import(new URL(name, import.meta.url).href);
const { default: worker, RoomObject } = (await moduleOf('worker.ts')) as {
  default: { fetch(request: Request, env: unknown): Promise<{ webSocket: Ends }> };
  RoomObject: new (state: object, env: unknown) => { fetch(request: Request): Response };
};

/** A Company, or an account, as the accounts name one. */
const UUID = '0b6c1f0e-5a2d-4c1b-9f43-7d0e2a9c8b11';
/** A front anyone may fight on, and a mission there. */
const FLIGHT = { at: 'juniper/sower-fen', kind: 'hold', level: 1, drop: null } as const;
const WAR = warWith({ region: FLIGHT.at, attacker: 'Lattice', defender: 'Jovian' });
const pages: Ends[] = [];
// A room ticks on a real timer while anyone plays in it.
after(() => pages.forEach((page) => page.leaves()));

/** The rooms online, with the copies named in `down` unreachable: what redeemed each ticket, and a page's join. */
function rooms(down: readonly string[] = [], slot = 0) {
  const [objects, redeemed] = [new Map<string, { fetch(request: Request): Response }>(), [] as string[]];
  const said = new Map<number, readonly string[]>();
  const [gone, loaded] = [[] as string[], [] as boolean[]];
  /** What the accounts do not answer. */
  const silent = new Set<'aboard' | 'war' | 'unionTags'>();
  const unless = <T>(asked: 'aboard' | 'war' | 'unionTags', answer: T) =>
    silent.has(asked) ? Promise.reject(new Error('down')) : Promise.resolve(answer);
  /** What the rooms asked of the accounts, by name, and the keys their joins were counted by. */
  const [asked, keys] = [new Set<string>(), new Set<string>()];
  const counted = { limit: ({ key }: { key: string }) => (keys.add(key), Promise.resolve({ success: true })) };
  const requests = { war: 0, roster: 0 };
  const checks: [string, number][] = [];
  const tagChecks: { account: string; slot: number }[][] = [];
  const accounts = {
    redeem: (ticket: string, room: string) => {
      redeemed.push(room);
      return Promise.resolve({ account: ticket, slot });
    },
    unionTags: (people: { account: string; slot: number }[]) => {
      tagChecks.push(people);
      return unless(
        'unionTags',
        people.map((person) => ({ ...person, tag: 'NOVA' })),
      );
    },
    glyphs: (account: string, which: number) => {
      checks.push([account, which]);
      return Promise.resolve([3]);
    },
    loadSave: (_account: string, _game: string, played = true) => {
      loaded.push(played);
      return Promise.resolve(null);
    },
    ...{ keepSave: () => Promise.resolve(true), pay: () => Promise.resolve(true) },
    stay: (copy: number, people: readonly { account: string }[]) => {
      said.set(
        copy,
        people.map(({ account }) => account),
      );
      return Promise.resolve(gone);
    },
    crew: () => Promise.resolve(null),
    relief: () => Promise.resolve([]),
    aboard: () => {
      requests.roster++;
      return unless('aboard', { gone: [...gone], vessel: null, leader: 'ada' });
    },
    war: () => {
      requests.war++;
      return unless('war', WAR);
    },
  };
  const env = {
    ...{ PAGES: '', COMMIT: '', BUILD: '', JOINS: counted, NETWORK_JOINS: counted },
    ACCOUNTS: new Proxy(accounts, {
      get: (all, name) => {
        asked.add(String(name));
        return Reflect.get(all, name) as unknown;
      },
    }),
    ROOMS: {
      getByName: (name: string) => ({
        fetch: (request: Request) => {
          if (down.includes(name)) return Promise.reject(new Error('down'));
          const object = objects.get(name) ?? new RoomObject({}, env);
          objects.set(name, object);
          return Promise.resolve(object.fetch(request));
        },
      }),
    },
  };
  /** A page that joined `room` from `address`, once the room has answered its hello. */
  const join = async (room: string, address: string, near = '', account?: string): Promise<Ends> => {
    const headers = { 'Upgrade': 'websocket', 'Origin': 'http://localhost:5173', 'CF-Connecting-IP': address };
    const request = new Request(`https://rooms.test/room/${room}?v=${PROTOCOL}${near}`, { headers });
    const { webSocket: page } = await worker.fetch(request, env);
    pages.push(page);
    page.says(helloBytes(account ?? `account-${pages.length}`));
    while (page.received.length === 0 && page.closed === null) await settled();
    return page;
  };
  return {
    join,
    requests,
    redeemed,
    checks,
    tagChecks,
    said,
    gone,
    loaded,
    silent,
    asked,
    keys,
    copies: () => [...objects.keys()],
  };
}

/** How many each page's copy holds, by the number it was welcomed as. */
const numbers = (joined: readonly Ends[]) => joined.map((page) => page.welcome().player);
const upTo = (most: number) => Array.from({ length: most }, (_none, index) => index + 1);

// The first of them, as another test's room would tick by the clock this one holds.
test('one whose mission is settled after they left is only looked at, as they may be playing another commander', async (context) => {
  const { join, loaded, requests } = rooms();
  const { timers } = context.mock;
  let time = 0;
  context.mock.method(performance, 'now', () => time);
  timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const pass = (seconds: number) => {
    for (const end = time + seconds * 1000; time < end;) {
      time += 100;
      timers.tick(100);
    }
  };
  const page = await join(soloRoom(UUID), '203.0.113.9', '', UUID);
  assert.deepEqual(loaded, [true], 'the commander joins the room');
  page.says(
    sayBytes({ at: 'pads', ready: true, locked: true, squad: ['s1-1'], flight: FLIGHT, mark: null, down: null }),
  );
  pass(4);
  assert.deepEqual(requests, { war: 2, roster: 0 }, 'one check on arrival, one before landing');
  await settled();
  pass(0.2);
  page.leaves();
  await settled();
  assert.deepEqual(loaded, [true, false], 'checking the issued equipment does not change the last played slot');
  pass(301);
  await settled();
  assert.deepEqual(loaded, [true, false, false], 'settlement also preserves the last played slot');
});

test('a new Market glyph is checked for the visitor’s own ticket slot only in Sol Court', async () => {
  const { join, checks } = rooms([], 2);
  const first = await join(COURT, '203.0.113.8', '', 'other');
  const city = await join(COURT, '203.0.113.9', '', UUID);
  const deck = await join(vesselRoom(UUID), '203.0.113.9', '', UUID);
  first.says(walkBytes());
  for (const page of [city, deck]) page.says(walkBytes({ glyph: 3 }));
  await settled();
  assert.deepEqual(checks, [[UUID, 2]]);
  for (const page of [first, city, deck]) page.leaves();
});

test('the seventeenth commander lands in a second copy of the city, and a network its first copy has enough of too', async () => {
  const { join, copies, redeemed } = rooms();
  const home: Ends[] = [];
  for (let player = 0; player < 5; player++) home.push(await join(COURT, '203.0.113.9'));
  assert.deepEqual(numbers(home), [1, 2, 3, 4, 1], 'the fifth of one home is the first of the next copy');
  const others: Ends[] = [];
  for (let player = 0; player < COURT_PLACES - 3; player++) others.push(await join(COURT, `198.51.100.${player}`));
  assert.deepEqual(numbers(others), [...upTo(COURT_PLACES).slice(4), 2]);
  assert.deepEqual(copies(), ['court-1', 'court-2']);
  assert.deepEqual([...new Set(redeemed)], [COURT], 'a ticket for the city joins any copy');
});

test('a friend lands in the copy their ticket was given for, and one whose link dropped takes back their place in a full one', async () => {
  const { join, copies, said } = rooms();
  await join(COURT, '203.0.113.9', '&copy=5');
  for (let player = 1; player < COURT_PLACES; player++)
    await join(COURT, `198.51.100.${player}`, '&copy=5', `other-${player}`);
  assert.deepEqual(copies(), ['court-5']);
  await settled();
  assert.equal(said.get(5)?.length, COURT_PLACES, 'the accounts are told who is in it');
  const back = await join(COURT, '198.51.100.1', '&copy=5&back', 'other-1');
  assert.equal(back.welcome().player > 0, true);
  assert.deepEqual(copies(), ['court-5']);
  assert.deepEqual((await join(COURT, '192.0.2.1', '&copy=5&back')).closed, CLOSES.full, 'no one else takes one more');
  await join(COURT, '192.0.2.1', '&copy=5');
  assert.deepEqual(copies(), ['court-5', 'court-1']);
});

test('one the accounts say is in another copy now is let go of', async () => {
  const { join, gone } = rooms();
  const first = await join(COURT, '203.0.113.9', '', 'moved');
  gone.push('moved');
  const second = await join(COURT, '203.0.113.9');
  while (first.closed === null) await settled();
  assert.deepEqual([first.closed, second.closed], [CLOSES.elsewhere, null]);
});

test('a copy that is down is passed over', async ({ mock }) => {
  mock.method(console, 'error', () => undefined);
  const { join, copies } = rooms(['court-1']);
  assert.deepEqual(numbers([await join(COURT, '203.0.113.9')]), [1]);
  assert.deepEqual(copies(), ['court-2']);
});

test('with every copy down a page is told in words it reads', async ({ mock }) => {
  mock.method(console, 'error', () => undefined);
  const all = Array.from({ length: 40 }, (_none, copy) => `court-${copy + 1}`);
  const told: Close = CLOSES.full;
  assert.deepEqual((await rooms(all).join(COURT, '203.0.113.9')).closed, told);
});

test('a Company hears who leads only once the war is known, and each answer of the accounts is kept', async ({
  mock,
}) => {
  mock.method(console, 'error', () => undefined);
  const { join, silent } = rooms();
  silent.add('war');
  const page = await join(missionRoom(UUID), '203.0.113.9', '', 'ada');
  page.says(sayBytes({ at: 'pads', ready: false, locked: true, squad: [], flight: FLIGHT, mark: null, down: null }));
  const named = () =>
    page.received.map((bytes) => new TextDecoder().decode(bytes)).filter((words) => /"leads":true/.test(words));
  const waits = async (most: number) => {
    for (const until = performance.now() + most; !named().length && performance.now() < until;) await settled();
    return named();
  };
  assert.deepEqual(await waits(300), [], 'or their page would ask for the landing site they have set');
  silent.delete('war');
  silent.add('aboard');
  assert.match((await waits(10_000))[0] ?? '', /"planned":\{/, 'as the war alone answers');
});

test("a player's own room steps a run, redeems its own tickets, and takes no walk through the city", async () => {
  const { join, redeemed } = rooms();
  const room = runRoom(UUID);
  const [own, city] = [await join(room, '203.0.113.9'), await join(COURT, '203.0.113.9')];
  assert.deepEqual(redeemed, [room, COURT]);
  assert.deepEqual([own.welcome().tickHz, city.welcome().tickHz], [60, 10]);
  for (const page of [own, city]) page.says(walkBytes());
  assert.deepEqual([own.closed, city.closed], [CLOSES.notAMessage, null]);
});

test('a Union tag stays on its commander in the city while the accounts cannot say the tags', async () => {
  const { join, silent, said } = rooms();
  const page = await join(COURT, '203.0.113.9', '', 'ada');
  page.says(walkBytes());
  const seen = async () => {
    const from = page.received.length;
    while (page.received.length < from + 3) await settled();
    return new TextDecoder().decode(page.received.at(-1)).includes(' [NOVA]');
  };
  assert.equal(await seen(), true);
  silent.add('unionTags');
  const other = await join(COURT, '203.0.113.8', '', 'ben');
  while (said.get(1)?.length !== 2) await settled();
  assert.equal(await seen(), true, 'after a telling of who is here that heard no tags');
  for (const each of [page, other]) each.leaves();
});

test('each kind of place opens its own door, asks the accounts only what it needs and counts its joins as it should', async () => {
  const places = [
    { room: runRoom(UUID), tickHz: 60, asks: [], shared: false },
    { room: COURT, tickHz: 10, asks: ['stay', 'unionTags'], shared: true },
    { room: soloRoom(UUID), tickHz: 60, asks: ['crew', 'relief', 'unionTags', 'war'], shared: false },
    { room: vesselRoom(UUID), tickHz: 10, asks: ['aboard', 'unionTags'], shared: true },
    { room: missionRoom(UUID), tickHz: 60, asks: ['aboard', 'crew', 'relief', 'unionTags', 'war'], shared: true },
  ];
  for (const { room, tickHz, asks, shared } of places) {
    const { join, asked, keys, tagChecks } = rooms([], 2);
    const page = await join(room, '203.0.113.9', '', UUID);
    for (let turn = 0; turn < 40; turn++) await settled();
    assert.equal(page.welcome().tickHz, tickHz, room);
    assert.deepEqual([...asked].sort(), ['loadSave', 'redeem', ...asks].sort(), room);
    // A private run has no badges. The other rooms request only the
    // redeemed account and slot, once, without forwarding network data.
    assert.deepEqual(tagChecks, room === runRoom(UUID) ? [] : [[{ account: UUID, slot: 2 }]], room);
    // The places players share are counted apart from their own.
    assert.deepEqual([...keys], [shared ? `${COURT} 203.0.113.9` : '203.0.113.9'], room);
    page.leaves();
  }
});

test('a Company disbanded after boarding cannot depart on stale membership, even with a live front', async (context) => {
  const { join, gone, requests } = rooms();
  const { timers } = context.mock;
  let time = 0;
  context.mock.method(performance, 'now', () => time);
  timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const pass = (seconds: number) => {
    for (const end = time + seconds * 1000; time < end;) {
      time += 100;
      timers.tick(100);
    }
  };
  const page = await join(missionRoom(UUID), '203.0.113.9', '', 'ada');
  await settled();
  page.says(
    sayBytes({ at: 'pads', ready: true, locked: true, squad: ['s1-1'], flight: FLIGHT, mark: null, down: null }),
  );
  pass(2.8);
  assert.deepEqual(requests, { war: 1, roster: 1 });
  gone.push('ada');
  pass(0.5);
  assert.deepEqual(requests, { war: 2, roster: 2 });
  await settled();
  pass(0.2);
  assert.deepEqual(page.closed, CLOSES.elsewhere);
  assert.equal(
    page.received.some((bytes) => new TextDecoder().decode(bytes).includes('"start":{"number":')),
    false,
  );
  page.leaves();
});
