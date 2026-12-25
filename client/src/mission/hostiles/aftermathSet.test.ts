import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { artAt } from '../../platform/art.ts';
import { retryMs } from '../fetch.ts';
import { rankCells } from './aftermathLook.ts';
import { FallSet } from './aftermathSet.ts';

const [bloody, clean] = [artAt('mission/aftermath/dorset'), artAt('mission/aftermath/dorset-clean')];
const [dressed, dressedClean] = [
  artAt('mission/aftermath/dorset-ranks'),
  artAt('mission/aftermath/dorset-ranks-clean'),
];
const joints = 22 * 4 * 8 * 29 + (3984 + 1) * 4;
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

/** A file of falls with nothing drawn in it: its header, its joints and masks, and an empty cell for each frame. */
function empty(cells: number, extra: number): ArrayBuffer {
  const out = new ArrayBuffer(12 + extra + 4 * (cells + 1));
  new Uint32Array(out, 0, 3).set([0x32524f44, cells, extra]);
  return new Uint8Array(deflateSync(new Uint8Array(out))).buffer;
}

/** The art's server, with the addresses asked of it in turn; it refuses the first `down` of them. */
function server(down = 0) {
  const asked: string[] = [];
  mock.method(globalThis, 'fetch', (url: string) => {
    asked.push(url);
    const file = [dressed, dressedClean].includes(url) ? empty(rankCells(3), 0) : empty(7824, joints);
    return Promise.resolve(down-- > 0 ? new Response(null, { status: 503 }) : new Response(file));
  });
  return asked;
}
async function comesIn(falls: FallSet, blood: boolean) {
  for (let i = 0; i < 200 && falls.shown?.blood !== blood; i++) await settle();
  assert.equal(falls.shown?.blood, blood);
}
async function dresses(falls: FallSet, blood: boolean) {
  await comesIn(falls, blood);
  for (let i = 0; i < 200 && !falls.shown?.ranks; i++) {
    falls.follow(blood);
    await settle();
  }
  assert.ok(falls.shown?.ranks);
}

afterEach(() => mock.restoreAll());

test('only the set the blood setting asks for is fetched', async () => {
  const asked = server();
  const falls = new FallSet('Dorset');
  await falls.load(false);
  assert.equal(falls.shown?.blood, false);
  assert.deepEqual(asked, [clean]);
  await dresses(falls, false);
  assert.deepEqual(asked, [clean, dressedClean]);
});

test('a setting changed in a mission fetches the other set once, and the falls keep playing until it is in', async () => {
  const asked = server();
  const falls = new FallSet('Dorset');
  await falls.load(true);
  falls.follow(false);
  falls.follow(false);
  assert.equal(falls.shown?.blood, true);
  await dresses(falls, false);
  assert.deepEqual(asked, [bloody, clean, dressedClean]);
});

test('blood switched off waits for neither the looks still on their way nor a failed try at them', async () => {
  const asked = server();
  const falls = new FallSet('Dorset');
  await falls.load(true);
  const answer = globalThis.fetch;
  mock.method(globalThis, 'fetch', (url: string) => {
    if (url !== dressed) return answer(url);
    asked.push(url);
    return new Promise<Response>(() => undefined);
  });
  falls.follow(true);
  falls.follow(true);
  falls.follow(false);
  await comesIn(falls, false);
  assert.deepEqual(asked, [bloody, dressed, clean]);

  const second = new FallSet('Dorset');
  server();
  await second.load(true);
  server(1);
  second.follow(true);
  await settle();
  second.follow(false);
  await comesIn(second, false);
});

test('a set that fails to load is asked for again after a wait', async () => {
  // The second try that follows a failure comes at once.
  const later = globalThis.setTimeout;
  mock.method(globalThis, 'setTimeout', (then: () => void, wait: number) => later(then, wait === 2000 ? 0 : wait));
  let now = 1000;
  mock.method(performance, 'now', () => now);
  const asked = server(2);
  const falls = new FallSet('Dorset');
  await assert.rejects(falls.load(true), /503/);
  await falls.load(true);
  const refused = server(2);
  falls.follow(false);
  while (refused.length < 2) await settle();
  await settle();
  const again = server();
  falls.follow(false);
  assert.deepEqual(again, []);
  now += retryMs;
  falls.follow(false);
  await comesIn(falls, false);
  assert.deepEqual([asked, again], [[bloody, bloody, bloody], [clean]]);
});
