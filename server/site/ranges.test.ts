import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Assets, answer, partOf } from './ranges.ts';

const BYTES = new TextEncoder().encode('0123456789');

// Node has no FixedLengthStream, the Workers stream that sends its length; a stream that passes all on stands in
Object.assign(globalThis, {
  FixedLengthStream: class extends TransformStream {
    constructor() {
      super();
    }
  },
});

/** The static assets, as a Worker reads them: every file whole, whatever range is asked, and with no length. */
const assets: Assets = {
  fetch: (request: Request) =>
    Promise.resolve(
      new URL(request.url).pathname === '/film/clip.mp4'
        ? new Response(BYTES, { headers: { etag: '"e1"', 'content-type': 'video/mp4' } })
        : new Response('Not found', { status: 404 }),
    ),
};

/** The same file streamed a byte at a time, as an asset of its own, counting the times it is asked for and the bytes
 *  read. */
function streamed() {
  const read = { asked: 0, bytes: 0 };
  const film: Assets = {
    fetch: () => {
      read.asked++;
      let next = 0;
      const pull = (controller: ReadableStreamDefaultController<Uint8Array>) => {
        if (next === BYTES.length) return controller.close();
        controller.enqueue(BYTES.slice(next, ++next));
        read.bytes++;
      };
      const body = new ReadableStream<Uint8Array>({ pull }, { highWaterMark: 0 });
      return Promise.resolve(new Response(body, { headers: { etag: '"e2"', 'content-type': 'video/mp4' } }));
    },
  };
  return { film, read };
}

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

test("a part that runs to the file's end passes the file's own chunks on, cutting only the one it starts in", async () => {
  const size = 9;
  const chunks: Uint8Array[] = [0, 3, 6].map((first) => Uint8Array.from([first, first + 1, first + 2]));
  const film: Assets = {
    fetch: () => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          for (const chunk of chunks) controller.enqueue(chunk);
          controller.close();
        },
      });
      return Promise.resolve(new Response(body, { headers: { etag: '"e3"' } }));
    },
  };
  for (const [range, first] of [
    ['bytes=0-', 0],
    ['bytes=2-', 2],
    ['bytes=3-', 3],
    ['bytes=-4', 5],
    ['bytes=8-', 8],
  ] as const) {
    const part = await answer(ask({ range }, 'GET', '/film/chunks.mp4'), film);
    assert.equal(part.headers.get('content-range'), `bytes ${first}-${size - 1}/${size}`);
    assert.equal(part.headers.get('content-length'), String(size - first));
    const sent: Uint8Array[] = [];
    for await (const chunk of part.body ?? []) sent.push(chunk as Uint8Array);
    assert.deepEqual(
      sent.flatMap((chunk) => [...chunk]),
      Array.from({ length: size - first }, (_unused, index) => first + index),
      range,
    );
    const whole = chunks.filter((chunk) => (chunk[0] ?? 0) >= first);
    assert.deepEqual(
      sent.slice(sent.length - whole.length).map((chunk) => whole.indexOf(chunk)),
      whole.map((_unused, index) => index),
      `${range} passes each whole chunk on as it came`,
    );
  }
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

test('an isolate counts a file once; then the part streams, and the file is not read past it', async () => {
  const { film, read } = streamed();
  const asked = () => ask({ range: 'bytes=2-3' }, 'GET', '/film/streamed.mp4');
  const first = await answer(asked(), film);
  assert.equal(first.status, 206);
  assert.equal(first.headers.get('content-range'), 'bytes 2-3/10');
  assert.equal(first.headers.get('content-length'), '2');
  assert.equal(await first.text(), '23');
  assert.equal(read.asked, 2, 'read through once to count it, then again for the part');
  read.bytes = 0;
  assert.equal(await (await answer(asked(), film)).text(), '23');
  assert.equal(read.asked, 3, 'asked for once, its length known');
  assert.ok(read.bytes < BYTES.length, `read ${read.bytes} of ${BYTES.length} bytes`);
});

test("a file the site lacks is not kept as missing, whatever its folder's rule says", async () => {
  const kept = { 'cache-control': 'public, max-age=86400' };
  const site: Assets = {
    fetch: (request) => {
      const held = new URL(request.url).pathname === '/art/orbit.png';
      return Promise.resolve(new Response(held ? BYTES : null, { status: held ? 200 : 404, headers: kept }));
    },
  };
  const missing = await answer(ask({}, 'GET', '/art/new.webp'), site);
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('cache-control'), null);
  const held = await answer(ask({}, 'GET', '/art/orbit.png'), site);
  assert.equal(held.headers.get('cache-control'), 'public, max-age=86400');
});
