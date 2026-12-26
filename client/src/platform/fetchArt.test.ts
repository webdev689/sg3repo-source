import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { artAt, type ArtName } from './art.ts';
import { artAtOnce, ArtNotLoaded, fetchArt } from './fetchArt.ts';

/** A file under way: what it was asked with, and its bytes, which the test sends. */
interface Coming {
  readonly url: string;
  readonly options: RequestInit;
  readonly send: (bytes: number) => void;
  readonly end: () => void;
}
let coming: Coming[] = [];
/** Whether an ask is refused at once, as with no network. */
let down = false;
const settle = async () => {
  for (let turn = 0; turn < 20; turn++) await new Promise((done) => setImmediate(done));
};
const pass = async (milliseconds: number) => {
  mock.timers.tick(milliseconds);
  await settle();
};
const asked = (name: ArtName) => coming.filter(({ url }) => url === artAt(name)).length;

beforeEach(() => {
  [coming, down] = [[], false];
  mock.timers.enable({ apis: ['setTimeout'] });
  mock.method(globalThis, 'fetch', (url: string, options: RequestInit) => {
    let out!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (made) => void (out = made) });
    options.signal!.addEventListener('abort', () => out.error(options.signal!.reason));
    coming.push({ url, options, send: (bytes) => out.enqueue(new Uint8Array(bytes)), end: () => out.close() });
    if (down) return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(new Response(body, { headers: { 'content-type': 'image/png' } }));
  });
});
afterEach(() => {
  artAtOnce(Infinity);
  mock.timers.reset();
  mock.restoreAll();
});

test('a file comes back whole, as it was served', async () => {
  const picture = fetchArt('mission/crew/rig');
  await settle();
  coming[0]!.send(3);
  coming[0]!.send(4);
  coming[0]!.end();
  const blob = await (await picture).blob();
  assert.deepEqual([blob.size, blob.type], [7, 'image/png']);
});

test('a file that fails is asked for once more, and one that fails again is named', async () => {
  down = true;
  const rig = fetchArt('mission/crew/rig');
  const skin = fetchArt('mission/crew/skin');
  rig.catch(() => undefined);
  await settle();
  assert.deepEqual([asked('mission/crew/rig'), asked('mission/crew/skin')], [1, 1]);
  down = false;
  await pass(2000);
  coming[3]!.end();
  assert.equal((await skin).status, 200);
  await pass(29_000);
  coming[2]!.send(1);
  await pass(31_000);
  await assert.rejects(
    rig,
    (error: Error) => error instanceof ArtNotLoaded && /mission\/crew\/rig/.test(error.message),
  );
  assert.equal(asked('mission/crew/rig'), 2);
});

test('a link that is slow but moves is never given up, however long a file waits its turn on it', async () => {
  const [rig, husk] = [fetchArt('mission/crew/rig'), fetchArt('mission/hostiles/husk')];
  await settle();
  // Five minutes of a link that sends the large file alone.
  for (let half = 0; half < 15; half++) {
    coming[1]!.send(1000);
    await pass(20_000);
  }
  coming.forEach(({ end }) => end());
  await Promise.all([rig, husk]);
  assert.equal(coming.length, 2);
});

test('a link that stops cuts off every file, and each is asked for once more', async () => {
  const both = [fetchArt('mission/crew/rig'), fetchArt('mission/hostiles/husk')];
  await settle();
  await pass(30_000);
  await pass(2000);
  assert.equal(coming.length, 4);
  coming.slice(2).forEach(({ end }) => end());
  await Promise.all(both);
});

test('beside the film a few files come at a time, last in line, and the start has the rest at once', async () => {
  artAtOnce(2);
  const names: ArtName[] = ['mission/crew/rig', 'mission/crew/skin', 'mission/crew/rack', 'mission/crew/carry'];
  const files = names.map(fetchArt);
  await settle();
  assert.deepEqual(
    coming.map(({ url }) => url),
    names.slice(0, 2).map(artAt),
  );
  coming[0]!.end();
  await settle();
  assert.equal(coming.length, 3);
  assert.ok(coming.every(({ options }) => options.priority === 'low'));
  artAtOnce(Infinity);
  await settle();
  assert.deepEqual([coming.length, coming[3]!.options.priority], [4, 'auto']);
  coming.slice(1).forEach(({ end }) => end());
  await Promise.all(files);
});

test('held back for the film, a file is cut off and taken up again, and the start still has its two tries', async () => {
  artAtOnce(2);
  const rig = fetchArt('mission/crew/rig');
  await settle();
  artAtOnce(0);
  await pass(60_000);
  assert.ok(coming[0]!.options.signal!.aborted);
  assert.equal(coming.length, 1);
  artAtOnce(2);
  await settle();
  assert.equal(coming.length, 2, 'it is taken up as soon as it may be');
  // The network goes while the film still plays: nothing waits on the file, so it is asked for until it is back.
  down = true;
  artAtOnce(0);
  await settle();
  artAtOnce(2);
  await settle();
  for (let times = 0; times < 5; times++) await pass(2000);
  assert.equal(coming.length, 8);
  artAtOnce(Infinity);
  await pass(2000);
  down = false;
  await pass(2000);
  coming.at(-1)!.end();
  assert.equal((await rig).status, 200);
});
