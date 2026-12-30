import { type DownloadBucket, type DownloadObject, rangeOf } from './downloads.ts';
import { partOf } from './ranges.ts';

// Wrangler uploads at most 300 MiB per object. Both players see the original MP4 through this one route.
export const FILM = '/film/beyond-sol-r4.mp4';
const ETAG = '"035278e3263728942a136e334f58daec"';
const HALF = 178_938_807;
const SIZE = HALF * 2;
const objects = [
  {
    key: FILM.slice(1) + '.01',
    start: 0,
    etag: '"53504153256438507c410ad5917f3ef7"',
    sha256: 'd4ca65df7730b2c46408bf6936d27cc3ca2426cfbdf129eb6c8f5f3220d7456b',
  },
  {
    key: FILM.slice(1) + '.02',
    start: HALF,
    etag: '"14719f712ffbaee0aac920a15fb5cb99"',
    sha256: 'b19238d7eb7b3c2be37236a495554f7c6b39b2a638c30071fe940a7270d4a70e',
  },
];

// The deploy checks the SHA-256 of the whole movie. R2 gives the ETag of each upload and may also have its SHA-256.
function verified(
  file: DownloadObject & { readonly checksums?: { readonly sha256?: ArrayBuffer } },
  expected: (typeof objects)[number],
) {
  const hash = file.checksums?.sha256;
  return (
    file.size === HALF &&
    file.httpEtag === expected.etag &&
    (!hash || Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('') === expected.sha256)
  );
}

function failure(status: number, extra: Record<string, string> = {}) {
  return new Response(null, { status, headers: { 'cache-control': 'no-store', ...extra } });
}

/** A seek over the split uses two native pipes with backpressure. Only the second may close the response. */
function join(first: ReadableStream<Uint8Array>, second: ReadableStream<Uint8Array>, length: number) {
  const { FixedLengthStream } = globalThis as unknown as {
    FixedLengthStream: new (size: number) => TransformStream<Uint8Array, Uint8Array>;
  };
  const { readable, writable } = new FixedLengthStream(length);
  first
    .pipeTo(writable, { preventClose: true })
    .then(() => second.pipeTo(writable))
    // A seek away cancels the active pipe. Release the other object too if its pipe never started.
    .catch(() => second.cancel().catch(() => undefined));
  return readable;
}

/** Validate all requested objects before sending any bytes. A seek within one object needs only its ranged GET. */
export async function film(request: Request, bucket: DownloadBucket): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return failure(405, { allow: 'GET, HEAD' });
  const head = request.method === 'HEAD';
  const asked = request.headers.get('range');
  const since = request.headers.get('if-range');
  const part = !head && asked && (since === null || since === ETAG) ? partOf(asked.toLowerCase(), SIZE) : null;
  if (part === 'outside') return failure(416, { 'accept-ranges': 'bytes', 'content-range': `bytes */${SIZE}` });

  const [first, last] = part ?? [0, SIZE - 1];
  const length = last - first + 1;
  const bodies: ReadableStream<Uint8Array>[] = [];
  const reject = (status: number) => {
    for (const body of bodies) body.cancel().catch(() => undefined);
    return failure(status);
  };
  try {
    for (const object of objects) {
      const from = Math.max(0, first - object.start);
      const to = Math.min(HALF - 1, last - object.start);
      if (from > to) continue;
      const span = to - from + 1 === HALF ? null : `${from}-${to}`;
      const options = span ? { range: new Headers({ range: `bytes=${span}` }) } : {};
      const file = head ? await bucket.head(object.key) : await bucket.get(object.key, options);
      if (!file) return reject(404);
      if (file.body) bodies.push(file.body as ReadableStream<Uint8Array>);
      if (
        !verified(file, object) ||
        (!head && !file.body) ||
        rangeOf(file.range, HALF) !== (span ? `${span}/${HALF}` : null)
      )
        return reject(503);
    }

    const headers = new Headers({
      'content-type': 'video/mp4',
      'content-length': String(length),
      'accept-ranges': 'bytes',
      'cache-control': 'public, max-age=86400',
      'etag': ETAG,
    });
    if (part) headers.set('content-range', `bytes ${first}-${last}/${SIZE}`);
    const [left, right] = bodies;
    const body = left && right ? join(left, right, length) : (left ?? null);
    return new Response(body, { status: part ? 206 : 200, headers });
  } catch {
    return reject(503);
  }
}
