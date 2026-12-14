import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GpuRefused } from '../gpu/start.ts';
import type { RoomThread } from '../net/channels.ts';
import type { ToPage } from '../platform/messages.ts';
import { WalkerNotLoaded } from '../rules/walker.ts';
import type { runGame } from './game.ts';
import { serveThread, type Thread } from './thread.ts';

/** A thread whose events the test fires, its messages to the page kept in `sent`, its game's `code` as given. */
function threadServed(
  device: Promise<GPUDevice>,
  code: Promise<{ runGame: typeof runGame }> = new Promise(() => {}),
  own?: (message: { readonly kind: string }) => boolean,
) {
  const events = new EventTarget();
  const sent: ToPage[] = [];
  const thread = Object.assign(events, { postMessage: (message: ToPage) => sent.push(message), indexedDB: undefined });
  serveThread(thread as unknown as Thread, device, code, () => ({}) as RoomThread, own);
  const fire = (type: string, fields: object = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }), fields);
    events.dispatchEvent(event);
    return event;
  };
  return { sent, fire };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

test('a device refused before the page asks for the start is no fault: the start is refused with its line', async () => {
  const unhandled: unknown[] = [];
  const heard = (reason: unknown) => unhandled.push(reason);
  process.on('unhandledRejection', heard);
  const errors = console.error;
  console.error = () => undefined;
  try {
    const { sent, fire } = threadServed(Promise.reject(new GpuRefused('noAdapter', 'no adapter')));
    await settled();
    assert.deepEqual(unhandled, []);
    fire('message', { data: { kind: 'ask', id: 1, name: 'start', ask: { view: { width: 1, height: 1, ratio: 1 } } } });
    await settled();
    assert.deepEqual(sent, [{ kind: 'answer', id: 1, answer: { kind: 'refused', why: 'noAdapter' } }]);
  } finally {
    process.off('unhandledRejection', heard);
    console.error = errors;
  }
});

test('a game whose walker did not download is refused as not loaded', async () => {
  const errors = console.error;
  console.error = () => undefined;
  try {
    const code = Promise.resolve({ runGame: () => Promise.reject(new WalkerNotLoaded('walker.wasm: 404')) });
    const { sent, fire } = threadServed(Promise.resolve({} as GPUDevice), code);
    fire('message', { data: { kind: 'ask', id: 1, name: 'start', ask: { view: { width: 1, height: 1, ratio: 1 } } } });
    await settled();
    assert.deepEqual(sent, [{ kind: 'answer', id: 1, answer: { kind: 'refused', why: 'notLoaded' } }]);
  } finally {
    console.error = errors;
  }
});

test('what fails on the thread that nothing caught reaches the page as a fault, marked handled', () => {
  const { sent, fire } = threadServed(new Promise<never>(() => undefined));
  const failed = fire('error', { error: new TypeError('a handler failed'), message: 'Uncaught TypeError' });
  const rejected = fire('unhandledrejection', { reason: new RangeError('a promise failed') });
  assert.ok(failed.defaultPrevented && rejected.defaultPrevented);
  assert.deepEqual(
    sent.map((message) => (message.kind === 'fault' ? message.what.split('\n')[0] : message.kind)),
    ['TypeError: a handler failed', 'RangeError: a promise failed'],
  );
});

test("a page's own messages are heard by its own hearer first, and only the rest by the game's link", () => {
  const taken: string[] = [];
  const own = (message: { readonly kind: string }) => message.kind === 'testground' && taken.push(message.kind) > 0;
  const { sent, fire } = threadServed(new Promise<never>(() => undefined), undefined, own);
  fire('message', { data: { kind: 'testground', ask: { kind: 'person', first: true } } });
  fire('message', { data: { kind: 'view', view: { width: 2, height: 2, ratio: 1 } } });
  assert.deepEqual(taken, ['testground']);
  assert.deepEqual(sent, []);
});
