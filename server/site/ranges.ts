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
  // shortcut: the file is read whole to learn its size, which the assets do not say; the site's media are all under
  // 16 MB, so stream the part instead if a larger one comes.
  const bytes = new Uint8Array(await whole.arrayBuffer());
  const part = partOf(range, bytes.length);
  if (part === null) return new Response(bytes, { status: 200, headers });
  if (part === 'outside') {
    headers.set('content-range', `bytes */${bytes.length}`);
    return new Response(null, { status: 416, headers });
  }
  const [first, last] = part;
  headers.set('content-range', `bytes ${first}-${last}/${bytes.length}`);
  return new Response(bytes.subarray(first, last + 1), { status: 206, headers });
}
