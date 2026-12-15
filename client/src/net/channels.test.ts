import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROTOCOL } from '../../../generated/messages/ts/version.ts';
import { CLOSES } from '../../../shared/rooms/closes.ts';
import { readHello } from '../../../shared/rooms/hello.ts';
import type { Store } from '../platform/platform.ts';
import { AccountLink } from './accounts.ts';
import { type Heard, type RoomThread, Unreached, dialAlone, dialOnline } from './channels.ts';

const store: Store = { read: () => Promise.resolve(undefined), keep: () => Promise.resolve() };

/** Accounts on this machine that make a guest and hand it `ticket-1`, that answer with no ticket, or that refuse for
 *  90 seconds a ticket for too many tries (`tooMany`) or a guest for too many new players (`tooManyNew`). */
function accounts(answering: boolean | 'tooMany' | 'tooManyNew' = true): AccountLink {
  const ask = ((url: string) => {
    if (!answering) return Promise.resolve(new Response(null, { status: 503 }));
    if (answering === (url.endsWith('/v1/guest') ? 'tooManyNew' : 'tooMany'))
      return Promise.resolve(new Response(null, { status: 429, headers: { 'Retry-After': '90' } }));
    const body = url.endsWith('/v1/guest') ? { token: 'a'.repeat(64) } : { ticket: 'ticket-1' };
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

test('online, each join takes a ticket, opens the room in this build, and says hello with the ticket once open', async () => {
  const sockets: FakeSocket[] = [];
  const dial = dialOnline('ws://127.0.0.1:8787', 'probe', accounts(), (url) => {
    sockets.push(new FakeSocket(url));
    return sockets.at(-1) as unknown as WebSocket;
  });
  const { heard, into } = hearing();
  const channel = await dial(into);
  const socket = sockets[0];
  assert.ok(socket);
  assert.equal(socket.url, `ws://127.0.0.1:8787/room/probe?v=${PROTOCOL}`);
  assert.equal(socket.binaryType, 'arraybuffer');
  assert.equal(socket.sent.length, 0, 'nothing is sent before the socket opens');
  socket.hear('open');
  assert.deepEqual(readHello(socket.sent[0] ?? new Uint8Array()), {
    protocol: PROTOCOL,
    ticket: 'ticket-1',
    flies: false,
  });
  socket.hear('message', { data: new Uint8Array([7]).buffer });
  socket.hear('close', { code: 1006, reason: '' });
  socket.hear('close', { code: 1006, reason: '' });
  assert.deepEqual(heard, [new Uint8Array([7]), { code: 1006, reason: '' }], 'a close is heard once');
  channel.close();
  assert.equal(socket.closedWith, CLOSES.left.code);
});

test('a channel the game let go hears nothing more', async () => {
  const socket = new FakeSocket('');
  const { heard, into } = hearing();
  const channel = await dialOnline(
    'ws://127.0.0.1:8787',
    'probe',
    accounts(),
    () => socket as unknown as WebSocket,
  )(into);
  channel.close();
  socket.hear('message', { data: new Uint8Array([7]).buffer });
  socket.hear('close', { code: 1000, reason: '' });
  assert.deepEqual(heard, []);
});

test('online, accounts that give no ticket fail the dial, saying sign-in is down, and open no socket', async () => {
  let opened = 0;
  const dial = dialOnline('ws://127.0.0.1:8787', 'probe', accounts(false), () => {
    opened += 1;
    return new FakeSocket('') as unknown as WebSocket;
  });
  await assert.rejects(dial(hearing().into), (error) => error instanceof Unreached && error.line === 'signInDown');
  assert.equal(opened, 0);
});

test('online, accounts that refuse too many tries fail the dial, saying so, and how long to wait', async () => {
  const dial = dialOnline('ws://127.0.0.1:8787', 'probe', accounts('tooMany'), () => assert.fail('no socket'));
  const refused = (error: unknown) =>
    error instanceof Unreached && error.line === 'tooManyTries' && error.waitMs === 90_000;
  await assert.rejects(dial(hearing().into), refused);
});

test('online, accounts that make no guest for too many new players fail the dial, saying so, and how long to wait', async () => {
  const dial = dialOnline('ws://127.0.0.1:8787', 'probe', accounts('tooManyNew'), () => assert.fail('no socket'));
  const refused = (error: unknown) =>
    error instanceof Unreached && error.line === 'tooManyNewPlayers' && error.waitMs === 90_000;
  await assert.rejects(dial(hearing().into), refused);
});

/** A room's thread run here, which hears on the port it is handed and answers what the test has it answer. */
function roomThread() {
  const thread = new EventTarget() as EventTarget & RoomThread & { ended: boolean; port: Promise<MessagePort> };
  thread.ended = false;
  thread.port = new Promise((resolve) => (thread.postMessage = (port) => resolve(port as MessagePort)));
  thread.terminate = () => (thread.ended = true);
  return thread;
}

/** The next frame on `port`. */
const next = (port: MessagePort) =>
  new Promise<unknown>((resolve) => port.addEventListener('message', (event) => resolve(event.data), { once: true }));

test('alone, each join starts a room on a thread of its own and says hello with no ticket, over a port, in a ship', async () => {
  const thread = roomThread();
  const { heard, into } = hearing();
  await dialAlone(() => thread, true)(into);
  const room = await thread.port;
  room.start();
  const hello = readHello(new Uint8Array((await next(room)) as ArrayBuffer));
  assert.deepEqual(hello, { protocol: PROTOCOL, ticket: '', flies: true });
  room.postMessage(new Uint8Array([7]).buffer);
  room.postMessage(CLOSES.unknownRoom);
  while (heard.length < 2) await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(heard, [new Uint8Array([7]), CLOSES.unknownRoom]);
  assert.equal(thread.ended, true, 'a room that closed ends its thread');
  room.close();
});

test('alone, leaving ends the room', async () => {
  const leaving = roomThread();
  const channel = await dialAlone(() => leaving)(hearing().into);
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
    await dialAlone(() => failing)(into);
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
    await dialAlone(() => unloaded)(into);
    unloaded.dispatchEvent(new Event('error', { cancelable: true }));
  });
  assert.deepEqual(heard, [CLOSES.notLoaded]);
  assert.equal(logged.length, 1);
});
