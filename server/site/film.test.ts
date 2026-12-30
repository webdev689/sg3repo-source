import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import type { DownloadBucket, DownloadObject } from './downloads.ts';
import { FILM } from './film.ts';
import type { Assets } from './ranges.ts';

// Exercise the actual routing with Node's fetch types. The Worker's ambient types belong to its own project.
const { default: site } = (await import(new URL('./worker.ts', import.meta.url).href)) as {
  default: { fetch(request: Request, env: { DOWNLOADS: DownloadBucket; ASSETS: Assets }): Promise<Response> };
};
const address = 'https://stargrim.com/film/beyond-sol-r4.mp4';
const assets: Assets = { fetch: () => Promise.resolve(new Response('static')) };
const left = 'film/beyond-sol-r4.mp4.01';
const right = 'film/beyond-sol-r4.mp4.02';
const half = 178_938_807;
const size = 2 * half;
const etag = '"035278e3263728942a136e334f58daec"';
const first = { size: half, httpEtag: '"53504153256438507c410ad5917f3ef7"' };
const second = { size: half, httpEtag: '"14719f712ffbaee0aac920a15fb5cb99"' };
const meta = (key: string) => (key === left ? first : key === right ? second : null);
const bytes = (offset: number, length: number) => Uint8Array.from({ length }, (_unused, i) => offset + i);

// Node lacks the Worker's FixedLengthStream. Record its declared length and enforce it on completed reads.
class SizedStream extends TransformStream<Uint8Array, Uint8Array> {
  constructor(length: number) {
    let sent = 0;
    super({
      transform(chunk, controller) {
        sent += chunk.byteLength;
        controller.enqueue(chunk);
      },
      flush() {
        assert.equal(sent, length);
      },
    });
  }
}
Object.assign(globalThis, { FixedLengthStream: SizedStream });

/** Emit up to four bytes at their global offsets. Longer streams stay open to test cancellation. */
function fixture() {
  const calls: string[] = [];
  const bucket: DownloadBucket = {
    head(key) {
      calls.push('HEAD ' + key);
      return Promise.resolve(meta(key));
    },
    get(key, options) {
      const file = meta(key);
      if (!file) return Promise.resolve(null);
      const asked = options?.range?.get('range');
      calls.push('GET ' + key + (asked ? ' ' + asked : ''));
      const match = /^bytes=(\d+)-(\d+)$/.exec(asked ?? '');
      const offset = match ? Number(match[1]) : 0;
      const length = match ? Number(match[2]) + 1 - offset : half;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(bytes((key === left ? 0 : half) + offset, Math.min(4, length)));
          if (length <= 4) controller.close();
        },
        cancel() {
          calls.push('cancel ' + key);
        },
      });
      return Promise.resolve({ ...file, body, ...(match ? { range: { offset, length } } : {}) });
    },
  };
  const ask = (headers: Record<string, string> = {}, method = 'GET', url = address) =>
    site.fetch(new Request(url, { method, headers }), { DOWNLOADS: bucket, ASSETS: assets });
  return { ask, bucket, calls };
}

test('only the shared film reaches R2, and only on its exact HTTPS route', async () => {
  const { ask, calls } = fixture();
  assert.equal('https://stargrim.com' + FILM, address);
  const redirect = await ask({}, 'GET', address.replace('https:', 'http:'));
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get('location'), address);
  for (const file of ['beyond-sol-r4.vtt', 'beyond-sol-r4.jpg', 'hold-the-signal.mp4', left.slice(5), right.slice(5)]) {
    assert.equal(await (await ask({}, 'GET', 'https://stargrim.com/film/' + file)).text(), 'static');
  }
  const rejected = await ask({}, 'POST');
  assert.equal(rejected.status, 405);
  assert.equal(rejected.headers.get('allow'), 'GET, HEAD');
  assert.deepEqual(calls, []);
});

test('HEAD validates both objects before reporting the movie ETag and size', async () => {
  const { ask, bucket, calls } = fixture();
  const info = await ask({ range: 'bytes=1-2' }, 'HEAD');
  assert.equal(info.status, 200);
  assert.equal(info.body, null);
  assert.equal(info.headers.get('content-length'), String(size));
  assert.equal(info.headers.get('accept-ranges'), 'bytes');
  assert.equal(info.headers.get('etag'), etag);
  assert.deepEqual(calls, ['HEAD ' + left, 'HEAD ' + right]);
  for (const [file, status] of [
    [null, 404],
    [first, 503],
    [{ ...second, size: half - 1 }, 503],
    [{ ...second, checksums: { sha256: new ArrayBuffer(32) } }, 503],
  ] as const) {
    bucket.head = (key) => Promise.resolve(key === left ? first : file);
    const failed = await ask({}, 'HEAD');
    assert.equal(failed.status, status);
    assert.equal(failed.headers.get('etag'), null);
    assert.equal(failed.headers.get('cache-control'), 'no-store');
  }
});

test('a full read streams immediately and seeking away releases both objects', async () => {
  const { ask, calls } = fixture();
  const movie = await ask({}, 'GET', address + '?source=launcher');
  assert.equal(movie.status, 200);
  assert.equal(movie.headers.get('content-type'), 'video/mp4');
  assert.equal(movie.headers.get('content-disposition'), null);
  assert.equal(movie.headers.get('etag'), etag);
  assert.equal(movie.headers.get('content-length'), String(size));
  assert.equal(movie.headers.get('cache-control'), 'public, max-age=86400');
  assert.ok(movie.body);
  const reader = movie.body.getReader();
  assert.deepEqual((await reader.read()).value, bytes(0, 4));
  await reader.cancel();
  await nextTurn();
  assert.deepEqual(calls, ['GET ' + left, 'GET ' + right, 'cancel ' + left, 'cancel ' + right]);
});

test('a probe, a tail seek and a clipped seek each make one exact read in the relevant half', async () => {
  for (const [range, key, offset, local] of [
    ['bytes=0-1', left, 0, 0],
    ['bytes=178938805-178938806', left, half - 2, half - 2],
    ['bytes=178938807-178938808', right, half, 0],
    ['bytes=357877612-', right, size - 2, half - 2],
    ['bytes=-2', right, size - 2, half - 2],
    ['bytes=357877612-400000000', right, size - 2, half - 2],
  ] as const) {
    const { ask, calls } = fixture();
    const response = await ask({ range });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-length'), '2');
    assert.equal(response.headers.get('content-range'), `bytes ${offset}-${offset + 1}/${size}`);
    assert.equal(response.headers.get('etag'), etag);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes(offset, 2));
    assert.deepEqual(calls, [`GET ${key} bytes=${local}-${local + 1}`]);
  }
});

test('a seek across the split returns the requested bytes in order, including both boundary bytes', async () => {
  const { ask, calls } = fixture();
  const response = await ask({ range: 'bytes=178938804-178938808', 'if-range': etag });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-range'), 'bytes 178938804-178938808/357877614');
  assert.equal(response.headers.get('content-length'), '5');
  assert.equal(response.headers.get('etag'), etag);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes(half - 3, 5));
  assert.deepEqual(calls, [`GET ${left} bytes=178938804-178938806`, `GET ${right} bytes=0-1`]);
});

test('a seek spanning the split can stop in the second object', async () => {
  const { ask, calls } = fixture();
  const response = await ask({ range: 'bytes=178938806-' });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-length'), String(half + 1));
  assert.ok(response.body);
  const reader = response.body.getReader();
  assert.deepEqual((await reader.read()).value, bytes(half - 1, 1));
  assert.deepEqual((await reader.read()).value, bytes(half, 4));
  await reader.cancel();
  await nextTurn();
  assert.deepEqual(calls, [`GET ${left} bytes=178938806-178938806`, 'GET ' + right, 'cancel ' + right]);
});

test('If-Range uses the whole ETag. Invalid ranges are ignored and impossible ones read no body', async () => {
  const { ask, calls } = fixture();
  for (const range of ['bytes=357877614-', 'bytes=-0']) {
    const outside = await ask({ range });
    assert.equal(outside.status, 416);
    assert.equal(outside.headers.get('content-range'), `bytes */${size}`);
  }
  assert.deepEqual(calls, []);
  for (const headers of [
    { range: 'bytes=8-9', 'if-range': first.httpEtag },
    { range: 'bytes=8-9', 'if-range': 'W/' + etag },
    { range: 'bytes=1-3,7-9' },
    { range: 'bytes=9-3' },
  ]) {
    const whole = await ask(headers);
    assert.equal(whole.status, 200);
    assert.equal(whole.headers.get('content-range'), null);
    await whole.body?.cancel();
  }
  const all = await ask({ range: 'bytes=0-' });
  assert.equal(all.status, 206);
  assert.equal(all.headers.get('content-range'), 'bytes 0-357877613/357877614');
  await all.body?.cancel();
});

test('an absent or failed second read cancels the first before any bytes are returned', async () => {
  for (const [status, read] of [
    [404, () => Promise.resolve(null)],
    [503, () => Promise.reject<DownloadObject>(new Error('bucket unavailable'))],
  ] as const) {
    const { ask, bucket, calls } = fixture();
    const get = bucket.get.bind(bucket);
    bucket.get = (key, options) => (key === right ? read() : get(key, options));
    const failure = await ask();
    assert.equal(failure.status, status);
    assert.equal(failure.body, null);
    assert.equal(failure.headers.get('cache-control'), 'no-store');
    assert.deepEqual(calls, ['GET ' + left, 'cancel ' + left]);
  }
});

test('mismatched object metadata or ignored ranges fail closed before playback', async () => {
  const { ask, bucket } = fixture();
  const partial = { ...first, range: { offset: 0, length: 2 } };
  const bad = [
    () => Promise.resolve(partial),
    () => Promise.resolve({ ...partial, body: new ReadableStream(), size: 10 }),
    () => Promise.resolve({ ...partial, body: new ReadableStream(), httpEtag: second.httpEtag }),
    () => Promise.resolve({ ...partial, body: new ReadableStream(), checksums: { sha256: new ArrayBuffer(32) } }),
    () => Promise.resolve({ ...first, body: new ReadableStream() }),
    () => Promise.resolve({ ...first, body: new ReadableStream(), range: { offset: 1, length: 2 } }),
  ];
  for (const get of bad) {
    bucket.get = get;
    const failure = await ask({ range: 'bytes=0-1' });
    assert.equal(failure.status, 503);
    assert.equal(failure.headers.get('cache-control'), 'no-store');
  }
});
