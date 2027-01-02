import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import { CLOSES } from '../../../shared/rooms/closes.ts';
import { readHello } from '../../../shared/rooms/hello.ts';
import { COURT, RUN, savedGame } from '../../../shared/rooms/roomNames.ts';
import type { Store } from '../platform/platform.ts';
import type { MissionOptions } from '../rules/mission.ts';
import { AccountLink } from './accounts.ts';
import { type Heard, type RoomThread, Unreached, dialAlone, dialOnline } from './channels.ts';

const store: Store = { read: () => Promise.resolve(undefined), keep: () => Promise.resolve() };
/** The settings a join is dialled with: aim assistance and the steadier camera, as the hello's flags 1 and 4. */
const OPTIONS: MissionOptions = { assist: true, story: false, steady: true };

/** The game's store in memory, which keeps what the room alone saves. */
function keeping(saved?: string) {
  const kept = new Map<string, unknown>(saved === undefined ? [] : [[savedGame(0), saved]]);
  const memory: Store = {
    read: (key) => Promise.resolve(kept.get(key)),
    keep: (key, value) => Promise.resolve(void kept.set(key, value)),
  };
  return { kept, memory };
}

/** Accounts on this machine that make a guest and hand it `ticket-1`, that answer with no ticket, or that refuse for
 *  90 seconds a ticket for too many tries (`tooMany`) or a guest for too many new players (`tooManyNew`). */
function accounts(
  answering: boolean | 'tooMany' | 'tooManyNew' = true,
  asked: unknown[] = [],
  near: object = {},
): AccountLink {
  const ask = ((url: string, init?: RequestInit) => {
    if (typeof init?.body === 'string') asked.push(JSON.parse(init.body));
    if (!answering) return Promise.resolve(new Response(null, { status: 503 }));
    if (answering === (url.endsWith('/v1/guest') ? 'tooManyNew' : 'tooMany'))
      return Promise.resolve(new Response(null, { status: 429, headers: { 'Retry-After': '90' } }));
    const body = url.endsWith('/v1/guest') ? { token: 'a'.repeat(64) } : { ticket: 'ticket-1', room: 'run-1', ...near };
    return Promise.resolve(Response.json(body));
  }) as typeof fetch;
  return new AccountLink('http://127.0.0.1:8788', store, ask);
}

/** A WebSocket the test speaks for. */
class FakeSocket extends EventTarget {
  binaryType = 'blob';
  readonly sent: Uint8Array[] = [];
  closedWith: number | null = null;
  readonly url: string;

  constructor(url: string) {
    super();
    this.url = url;
  }

  send(bytes: Uint8Array): void {
    this.sent.push(bytes);
  }

  close(code: number): void {
    this.closedWith = code;
  }

  hear(type: string, fields: object = {}): void {
    this.dispatchEvent(Object.assign(new Event(type), fields));
  }
}

/** What a channel heard, in order. */
function hearing() {
  const heard: (Uint8Array | { code: number; reason: string })[] = [];
  const into: Heard = { message: (bytes) => heard.push(bytes), closed: (code, reason) => heard.push({ code, reason }) };
  return { heard, into };
}

test('a join beside a friend asks for the copy of the city the accounts name, and says where it is their own', async () => {
  const urls: string[] = [];
  const open = (url: string) => {
    urls.push(url);
    return new FakeSocket(url) as unknown as WebSocket;
  };
  for (const [near, beside] of [
    [{ copy: 3 }, 'Rey'],
    [{ copy: 2, back: true }, null],
    [{ copy: '9' }, null],
  ] as const) {
    const asked: unknown[] = [];
    const dial = dialOnline(
      'ws://127.0.0.1:8787',
      COURT,
      accounts(true, asked, near),
      () => 0,
      open,
      () => beside,
    );
    await dial(hearing().into, OPTIONS);
    assert.deepEqual(asked, [{ room: COURT, slot: 0, ...(beside && { beside }) }]);
  }
  const [friend, back, neither] = urls.map((url) => url.split(`?v=${PROTOCOL}`)[1]);
  assert.deepEqual([friend, back, neither], ['&copy=3', '&copy=2&back', '']);
});

test('online, each join takes a ticket, opens the room in this build, and says hello with the ticket once open', async () => {
  const sockets: FakeSocket[] = [];
  const asked: unknown[] = [];
  const dial = dialOnline(
    'ws://127.0.0.1:8787',
    RUN,
    accounts(true, asked),
    () => 2,
    (url) => {
      sockets.push(new FakeSocket(url));
      return sockets.at(-1) as unknown as WebSocket;
    },
  );
  const { heard, into } = hearing();
  const channel = await dial(into, OPTIONS);
  const socket = sockets[0];
  assert.ok(socket);
  assert.deepEqual(asked, [{ room: RUN, slot: 2, fresh: true }], 'the first ticket starts a new visit');
  assert.equal(socket.url, `ws://127.0.0.1:8787/room/run-1?v=${PROTOCOL}`);
  assert.equal(socket.binaryType, 'arraybuffer');
  assert.equal(socket.sent.length, 0, 'nothing is sent before the socket opens');
  socket.hear('open');
  assert.deepEqual(readHello(socket.sent[0] ?? new Uint8Array()), {
    protocol: PROTOCOL,
    ticket: 'ticket-1',
    options: 5,
  });
  socket.hear('message', { data: new Uint8Array([7]).buffer });
  socket.hear('close', { code: 1006, reason: '' });
  socket.hear('close', { code: 1006, reason: '' });
  assert.deepEqual(heard, [new Uint8Array([7]), { code: 1006, reason: '' }], 'a close is heard once');
  channel.close();
  assert.equal(socket.closedWith, CLOSES.left.code);
  const rejoined = await dial(hearing().into, OPTIONS);
  assert.deepEqual(asked[1], { room: RUN, slot: 2 }, 'a reconnect keeps the current visit');
  rejoined.close();
});

test('a channel the game let go hears nothing more', async () => {
  const socket = new FakeSocket('');
  const { heard, into } = hearing();
  const channel = await dialOnline(
    'ws://127.0.0.1:8787',
    RUN,
    accounts(),
    () => 0,
    () => socket as unknown as WebSocket,
  )(into, OPTIONS);
  channel.close();
  socket.hear('message', { data: new Uint8Array([7]).buffer });
  socket.hear('close', { code: 1000, reason: '' });
  assert.deepEqual(heard, []);
});

test('online, accounts that give no ticket fail the dial, saying sign-in is down, and open no socket', async () => {
  let opened = 0;
  const dial = dialOnline(
    'ws://127.0.0.1:8787',
    RUN,
    accounts(false),
    () => 0,
    () => {
      opened += 1;
      return new FakeSocket('') as unknown as WebSocket;
    },
  );
  await assert.rejects(
    dial(hearing().into, OPTIONS),
    (error) => error instanceof Unreached && error.line === 'signInDown',
  );
  assert.equal(opened, 0);
});

test('online, accounts that refuse too many tries fail the dial, saying so, and how long to wait', async () => {
  const dial = dialOnline(
    'ws://127.0.0.1:8787',
    RUN,
    accounts('tooMany'),
    () => 0,
    () => assert.fail('no socket'),
  );
  const refused = (error: unknown) =>
    error instanceof Unreached && error.line === 'tooManyTries' && error.waitMs === 90_000;
  await assert.rejects(dial(hearing().into, OPTIONS), refused);
});

test('online, accounts that make no guest for too many new players fail the dial, saying so, and how long to wait', async () => {
  const dial = dialOnline(
    'ws://127.0.0.1:8787',
    RUN,
    accounts('tooManyNew'),
    () => 0,
    () => assert.fail('no socket'),
  );
  const refused = (error: unknown) =>
    error instanceof Unreached && error.line === 'tooManyNewPlayers' && error.waitMs === 90_000;
  await assert.rejects(dial(hearing().into, OPTIONS), refused);
});

/** What the game's thread hands a room's thread as it starts it. */
interface RoomStart {
  readonly port: MessagePort;
  readonly saved: string | null;
}

/** A room's thread run here, which hears on the port it is handed and answers what the test has it answer. */
function roomThread() {
  const thread = new EventTarget() as EventTarget &
    RoomThread & { ended: boolean; started: Promise<RoomStart>; port: Promise<MessagePort> };
  thread.ended = false;
  thread.started = new Promise((resolve) => (thread.postMessage = (start) => resolve(start as RoomStart)));
  thread.port = thread.started.then(({ port }) => port);
  thread.terminate = () => (thread.ended = true);
  return thread;
}

/** The next frame on `port`. */
const next = (port: MessagePort) =>
  new Promise<unknown>((resolve) => port.addEventListener('message', (event) => resolve(event.data), { once: true }));

test('alone, each join starts a room on a thread of its own and says hello with no ticket, over a port', async () => {
  const thread = roomThread();
  const { heard, into } = hearing();
  await dialAlone(
    () => thread,
    store,
    () => 0,
  )(into, OPTIONS);
  const room = await thread.port;
  room.start();
  const hello = readHello(new Uint8Array((await next(room)) as ArrayBuffer));
  assert.deepEqual(hello, { protocol: PROTOCOL, ticket: '', options: 5 });
  assert.equal((await thread.started).saved, null, 'nothing kept yet');
  room.postMessage(new Uint8Array([7]).buffer);
  room.postMessage(CLOSES.unknownRoom);
  while (heard.length < 2) await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(heard, [new Uint8Array([7]), CLOSES.unknownRoom]);
  assert.equal(thread.ended, true, 'a room that closed ends its thread');
  room.close();
});

test('alone, leaving ends the room', async () => {
  const leaving = roomThread();
  const channel = await dialAlone(
    () => leaving,
    store,
    () => 0,
  )(hearing().into, OPTIONS);
  channel.close();
  assert.equal(leaving.ended, true);
});

/** What the console logs as errors while `work` runs. */
async function errorsLogged(work: () => Promise<void>): Promise<unknown[][]> {
  const logged: unknown[][] = [];
  const before = console.error;
  console.error = (...error: unknown[]) => void logged.push(error);
  try {
    await work();
  } finally {
    console.error = before;
  }
  return logged;
}

test("alone, a room thread that fails while running is a room that stopped working, logged, not the game's fault", async () => {
  const failing = roomThread();
  const { heard, into } = hearing();
  // An ErrorEvent, as a thread's uncaught error is: Node has none, so an event with what one carries.
  const uncaught = Object.assign(new Event('error', { cancelable: true }), { error: new RangeError('a fault') });
  const logged = await errorsLogged(async () => {
    await dialAlone(
      () => failing,
      store,
      () => 0,
    )(into, OPTIONS);
    failing.dispatchEvent(uncaught);
  });
  assert.deepEqual(heard, [CLOSES.failed]);
  assert.equal(failing.ended, true);
  assert.equal(uncaught.defaultPrevented, true, "kept from the game's thread, which would show it as a fault");
  assert.ok(logged[0]?.includes(uncaught.error));
});

test('alone, a room thread whose script does not load stops the game, saying it failed to load', async () => {
  const unloaded = roomThread();
  const { heard, into } = hearing();
  const logged = await errorsLogged(async () => {
    await dialAlone(
      () => unloaded,
      store,
      () => 0,
    )(into, OPTIONS);
    unloaded.dispatchEvent(new Event('error', { cancelable: true }));
  });
  assert.deepEqual(heard, [CLOSES.notLoaded]);
  assert.equal(logged.length, 1);
});

test("alone, the room's file is the one the game's store kept last, and each file the room saves is kept there", async () => {
  const thread = roomThread();
  const { kept, memory } = keeping('{"save":"vault"}');
  const channel = await dialAlone(
    () => thread,
    memory,
    () => 0,
  )(hearing().into, OPTIONS);
  assert.equal((await thread.started).saved, '{"save":"vault"}');
  const room = await thread.port;
  room.postMessage({ kept: '{"save":"boss"}' });
  room.postMessage(CLOSES.disagreed);
  while (kept.get(savedGame(0)) !== '{"save":"boss"}') await new Promise((resolve) => setImmediate(resolve));
  channel.close();
  room.close();
});

test('solo joins restore outfits for the chosen slot and keep subsequent saves in that slot alone', async () => {
  const { kept, memory } = keeping('{"alias":"Wren"}');
  const thread = roomThread();
  let slot = 2;
  const campaign = '{"alias":"Wren","save":"orbit"}';
  const opened = '{"alias":"Wren","save":"orbit","wardrobe":{"headset":0,"outfit":2}}';
  kept.set(savedGame(2), campaign);
  const dial = dialAlone(
    () => thread,
    memory,
    () => slot,
    (save, chosen) => {
      assert.deepEqual([save, chosen], [campaign, 2]);
      return Promise.resolve(opened);
    },
  );
  const joining = dial(hearing().into, OPTIONS);
  slot = 0;
  const channel = await joining;
  assert.equal((await thread.started).saved, opened);
  assert.equal(kept.get(savedGame(2)), campaign, 'only the room may write the campaign');
  const room = await thread.port;
  room.postMessage({ kept: opened });
  while (kept.get(savedGame(2)) !== opened) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(kept.get(savedGame(0)), '{"alias":"Wren"}');
  channel.close();
  room.close();
});

test('alone, a join plays the file of the slot chosen, and what the room saves goes back to that slot alone', async () => {
  const { kept, memory } = keeping('{"save":"vault"}');
  const thread = roomThread();
  let slot = 2;
  const channel = await dialAlone(
    () => thread,
    memory,
    () => slot,
  )(hearing().into, OPTIONS);
  assert.equal((await thread.started).saved, null, "the first slot's file is not this one's");
  slot = 0;
  const room = await thread.port;
  room.postMessage({ kept: '{"save":"boss"}' });
  while (!kept.has(savedGame(2))) await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual([kept.get(savedGame(0)), kept.get(savedGame(2))], ['{"save":"vault"}', '{"save":"boss"}']);
  channel.close();
  room.close();
});
