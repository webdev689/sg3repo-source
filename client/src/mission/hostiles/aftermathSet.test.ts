import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { artAt } from '../../platform/art.ts';
import { retryMs } from '../fetch.ts';
import { FallSet } from './aftermathSet.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

/** The falls' file with nothing drawn in it: its header, its joints and masks, and an empty cell for each frame. */
function empty(): ArrayBuffer {
  const extra = 22 * 4 * 8 * 29 + (3984 + 1) * 4;
  const out = new ArrayBuffer(12 + extra + 4 * (7824 + 1));
  new Uint32Array(out, 0, 3).set([0x32524f44, 7824, extra]);
  return new Uint8Array(deflateSync(new Uint8Array(out))).buffer;
}

/** The art's server, with the addresses asked of it in turn; it refuses the first `down` of them. */
function server(down = 0) {
  const asked: string[] = [];
  mock.method(globalThis, 'fetch', (url: string) => {
    asked.push(url);
    return Promise.resolve(down-- > 0 ? new Response(null, { status: 503 }) : new Response(empty()));
  });
  return asked;
}
async function comesIn(falls: FallSet, blood: boolean) {
  for (let i = 0; i < 200 && falls.shown?.blood !== blood; i++) await settle();
  assert.equal(falls.shown?.blood, blood);
}
const [bloody, clean] = [artAt('mission/aftermath/dorset'), artAt('mission/aftermath/dorset-clean')];

afterEach(() => mock.restoreAll());

test('only the set the blood setting asks for is fetched', async () => {
  const asked = server();
  const falls = new FallSet();
  await falls.load(false);
  falls.follow(false);
  assert.equal(falls.shown?.blood, false);
  assert.deepEqual(asked, [clean]);
});

test('a setting changed in a mission fetches the other set once, and the falls keep playing until it is in', async () => {
  const asked = server();
  const falls = new FallSet();
  await falls.load(true);
  falls.follow(false);
  falls.follow(false);
  assert.equal(falls.shown?.blood, true);
  await comesIn(falls, false);
  assert.deepEqual(asked, [bloody, clean]);
});

test('a set that fails to load is asked for again after a wait', async () => {
  let now = 1000;
  mock.method(performance, 'now', () => now);
  const asked = server(1);
  const falls = new FallSet();
  await assert.rejects(falls.load(true), /503/);
  await falls.load(true);
  server(1);
  falls.follow(false);
  await settle();
  const again = server();
  falls.follow(false);
  assert.deepEqual(again, []);
  now += retryMs;
  falls.follow(false);
  await comesIn(falls, false);
  assert.deepEqual([asked, again], [[bloody, bloody], [clean]]);
});
