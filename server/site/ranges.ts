// stargrim.com's film and sound, the website's and the launcher's. Cloudflare sends a static asset whole even where a
// byte range is asked, so these come through here, which sends the part: a browser seeks with parts, and Safari plays
// a video only by them.

/** The static assets, as much of their binding as this reads. */
export interface Assets {
  fetch(request: Request): Promise<Response>;
}

/** The first and last byte a `Range` header asks of a file of `size` bytes; null where this answers it with the whole
 *  file (several parts, or a form it does not read), and 'outside' where the file holds none of what it asks. */
export function partOf(range: string, size: number): [number, number] | null | 'outside' {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range.trim()) ?? [];
  if (from === undefined || to === undefined || (from === '' && to === '')) return null;
  if (from === '') return Number(to) === 0 ? 'outside' : [Math.max(size - Number(to), 0), size - 1];
  const first = Number(from);
  const last = to === '' ? size - 1 : Math.min(Number(to), size - 1);
  if (first >= size) return 'outside';
  return last < first ? null : [first, last];
}

/** Each file's length by its path and etag, as this isolate counted it. */
const lengths = new Map<string, number>();

/** A file of the film or the sound: whole, or the part a `Range` asks for while its `If-Range` still names it. */
export async function answer(request: Request, assets: Assets): Promise<Response> {
  const whole = await assets.fetch(request);
  const headers = new Headers(whole.headers);
  headers.set('accept-ranges', 'bytes');
  const range = request.headers.get('range');
  const since = request.headers.get('if-range');
  if (
    request.method !== 'GET' ||
    whole.status !== 200 ||
    range === null ||
    (since ?? whole.headers.get('etag')) !== whole.headers.get('etag')
  )
    return new Response(whole.body, { status: whole.status, headers });
  const key = `${new URL(request.url).pathname} ${whole.headers.get('etag')}`;
  const size = lengths.get(key);
  if (size === undefined) {
    // the assets do not say a file's length: an isolate counts it once, reading the file through without keeping it,
    // then asks for the file again to send the part
    let counted = 0;
    for await (const chunk of whole.body ?? []) counted += (chunk as Uint8Array).byteLength;
    lengths.set(key, counted);
    return answer(request, assets);
  }
  const part = partOf(range, size);
  if (part === null) return new Response(whole.body, { status: 200, headers });
  if (part === 'outside') {
    headers.set('content-range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  const [first, last] = part;
  headers.set('content-range', `bytes ${first}-${last}/${size}`);
  headers.set('content-length', String(last - first + 1));
  // the runtime says a streamed body's length only through its own FixedLengthStream (a part without it goes chunked
  // in workerd), which the tests' Node has not
  const { FixedLengthStream } = globalThis as unknown as {
    FixedLengthStream: new (length: number) => TransformStream<Uint8Array, Uint8Array>;
  };
  const body = whole.body?.pipeThrough(cut(first, last + 1)).pipeThrough(new FixedLengthStream(last - first + 1));
  return new Response(body, { status: 206, headers });
}

/** Passes on only the bytes from `first` up to `end` of what flows through it, and stops the flow once past `end`. */
function cut(first: number, end: number): TransformStream<Uint8Array, Uint8Array> {
  let passed = 0;
  return new TransformStream({
    transform(chunk, controller) {
      const from = Math.max(first - passed, 0);
      const to = Math.min(end - passed, chunk.length);
      passed += chunk.length;
      if (from < to) controller.enqueue(chunk.subarray(from, to));
      if (passed >= end) controller.terminate();
    },
  });
}
