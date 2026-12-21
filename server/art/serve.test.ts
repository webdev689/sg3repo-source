import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Bucket, type Held, type Part, serve } from './serve.ts';

const HASH = 'a'.repeat(64);
const BYTES = new TextEncoder().encode('0123456789');

/** A bucket holding ten bytes for each test file, answering as R2 does: a part where a range is asked, no
 *  bytes where the page's copy is current, and a refusal for a range past the end. */
function bucket(etag = '"e1"'): Bucket & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    head: (key) => Promise.resolve(key === `${HASH}.webm` ? { size: 10 } : null),
    get(key, { range, onlyIf }) {
      asked.push(key);
      if (key !== `${HASH}.webm` && key !== `${HASH}.wav`) return Promise.resolve(null);
      if (onlyIf.get('if-none-match') === etag) return Promise.resolve({ size: 10, httpEtag: etag });
      const wanted = /^bytes=(\d*)-(\d*)$/.exec(range.get('range') ?? '');
      let part: Part | undefined;
      if (wanted) {
        const [, from = '', to = ''] = wanted;
        // R2 names all three of a part's fields, leaving undefined those the range does not use.
        if (from === '') part = { offset: undefined, length: undefined, suffix: Number(to) };
        else if (Number(from) >= 10) return Promise.reject(new Error('InvalidRange'));
        else {
          const length = to === '' ? undefined : Number(to) - Number(from) + 1;
          part = { offset: Number(from), length, suffix: undefined };
        }
      }
      const held: Held = {
        size: 10,
        httpEtag: etag,
        ...(part && { range: part }),
        body: new Blob([BYTES]).stream(),
      };
      return Promise.resolve(held);
    },
  };
}

const ask = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
  new Request(`https://art.test${path}`, { method, headers });

test('a file is sent whole, kept for good, readable by any page', async () => {
  const answer = await serve(ask(`/${HASH}.webm`), bucket(), '');
  assert.equal(answer.status, 200);
  assert.equal(await answer.text(), '0123456789');
  assert.equal(answer.headers.get('content-type'), 'video/webm');
  assert.equal(answer.headers.get('content-length'), '10');
  assert.equal(answer.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(answer.headers.get('access-control-allow-origin'), '*');
  assert.equal(answer.headers.get('accept-ranges'), 'bytes');
  assert.equal(answer.headers.get('etag'), '"e1"');
});

test('a WAV loop answers both the deploy check and playback at its hashed address', async () => {
  const held = bucket();
  for (const method of ['HEAD', 'GET']) {
    const answer = await serve(ask(`/${HASH}.wav`, {}, method), held, '');
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get('content-type'), 'audio/wav');
    assert.equal(answer.headers.get('access-control-allow-origin'), '*');
    assert.equal(await answer.text(), method === 'GET' ? '0123456789' : '');
  }
  assert.deepEqual(held.asked, [`${HASH}.wav`, `${HASH}.wav`]);
});

test('a range is sent as the part it asks, from an offset, between two bytes, or the last bytes', async () => {
  for (const [range, body, said] of [
    ['bytes=2-4', '234', 'bytes 2-4/10'],
    ['bytes=7-', '789', 'bytes 7-9/10'],
    ['bytes=-2', '89', 'bytes 8-9/10'],
  ] as const) {
    const answer = await serve(ask(`/${HASH}.webm`, { range }), bucket(), '');
    assert.equal(answer.status, 206, range);
    assert.equal(answer.headers.get('content-range'), said, range);
    assert.equal(answer.headers.get('content-length'), String(body.length), range);
    // The fake sends all ten bytes, as the part is R2's to cut: the headers are what this sets.
    await answer.body?.cancel();
  }
});

test('a range past the end is refused as not in the file', async () => {
  const answer = await serve(ask(`/${HASH}.webm`, { range: 'bytes=10-' }), bucket(), '');
  assert.equal(answer.status, 416);
});

test('a page that holds the file already is told so, with no bytes', async () => {
  const answer = await serve(ask(`/${HASH}.webm`, { 'if-none-match': '"e1"' }), bucket(), '');
  assert.equal(answer.status, 304);
  assert.equal(answer.body, null);
});

test('HEAD answers the headers alone', async () => {
  const answer = await serve(ask(`/${HASH}.webm`, {}, 'HEAD'), bucket(), '');
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get('content-length'), '10');
  assert.equal(answer.body, null);
});

test('a name that is no hash, a kind the art does not hold, or a file not there is not found, asking no bucket', async () => {
  const held = bucket();
  for (const path of ['/', `/${HASH}`, `/${HASH}.exe`, '/abc.webm', `/${HASH.toUpperCase()}.webm`, `/x/${HASH}.webm`])
    assert.equal((await serve(ask(path), held, '')).status, 404, path);
  assert.deepEqual(held.asked, []);
  assert.equal((await serve(ask(`/${'b'.repeat(64)}.webm`), held, '')).status, 404);
});

test('only reading is allowed', async () => {
  const answer = await serve(ask(`/${HASH}.webm`, {}, 'PUT'), bucket(), '');
  assert.equal(answer.status, 405);
  assert.equal(answer.headers.get('allow'), 'GET, HEAD');
});

test('the health answer names the commit, for any page, never kept', async () => {
  const answer = await serve(ask('/health'), bucket(), 'abc123');
  assert.deepEqual(await answer.json(), { ok: true, commit: 'abc123' });
  assert.equal(answer.headers.get('cache-control'), 'no-store');
  assert.equal(answer.headers.get('access-control-allow-origin'), '*');
});

test('a bucket that fails while a part is asked is a failure, not a part the file lacks', async () => {
  const failing: Bucket = { ...bucket(), get: () => Promise.reject(new Error('the bucket is down')) };
  await assert.rejects(serve(ask(`/${HASH}.webm`, { range: 'bytes=0-4' }), failing, ''), /the bucket is down/);
  assert.equal((await serve(ask(`/${HASH}.webm`, { range: 'bytes=10-' }), bucket(), '')).status, 416);
});
