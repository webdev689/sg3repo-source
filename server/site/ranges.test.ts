import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Assets, answer, partOf } from './ranges.ts';

const BYTES = new TextEncoder().encode('0123456789');

/** The static assets, as a Worker reads them: every file whole, whatever range is asked, and with no length. */
const assets: Assets = {
  fetch: (request: Request) =>
    Promise.resolve(
      new URL(request.url).pathname === '/film/clip.mp4'
        ? new Response(BYTES, { headers: { etag: '"e1"', 'content-type': 'video/mp4' } })
        : new Response('Not found', { status: 404 }),
    ),
};

const ask = (headers: Record<string, string> = {}, method = 'GET', path = '/film/clip.mp4') =>
  new Request(`https://stargrim.com${path}`, { method, headers });

test('a range is read from an offset, between two bytes, or as the last bytes', () => {
  assert.deepEqual(partOf('bytes=0-1', 10), [0, 1]);
  assert.deepEqual(partOf('bytes=4-', 10), [4, 9]);
  assert.deepEqual(partOf('bytes=8-20', 10), [8, 9]);
  assert.deepEqual(partOf('bytes=-3', 10), [7, 9]);
  assert.deepEqual(partOf('bytes=-30', 10), [0, 9]);
  assert.equal(partOf('bytes=10-', 10), 'outside');
  assert.equal(partOf('bytes=-0', 10), 'outside');
  for (const whole of ['bytes=0-1,4-5', 'bytes=5-2', 'bytes=-', 'items=0-1']) assert.equal(partOf(whole, 10), null);
});

test('the part a range asks for is sent, and the whole file where none is asked', async () => {
  const part = await answer(ask({ range: 'bytes=2-5' }), assets);
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), 'bytes 2-5/10');
  assert.equal(part.headers.get('content-type'), 'video/mp4');
  assert.equal(await part.text(), '2345');
  const whole = await answer(ask(), assets);
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get('accept-ranges'), 'bytes');
  assert.equal(await whole.text(), '0123456789');
});

test('a range past the end is refused, and a changed file or a HEAD is sent whole', async () => {
  const outside = await answer(ask({ range: 'bytes=10-' }), assets);
  assert.equal(outside.status, 416);
  assert.equal(outside.headers.get('content-range'), 'bytes */10');
  const changed = await answer(ask({ range: 'bytes=2-5', 'if-range': '"e0"' }), assets);
  assert.equal(changed.status, 200);
  assert.equal(await changed.text(), '0123456789');
  assert.equal((await answer(ask({ range: 'bytes=2-5', 'if-range': '"e1"' }), assets)).status, 206);
  assert.equal((await answer(ask({ range: 'bytes=2-5' }, 'HEAD'), assets)).status, 200);
  assert.equal((await answer(ask({ range: 'bytes=0-1' }, 'GET', '/film/none.mp4'), assets)).status, 404);
});
