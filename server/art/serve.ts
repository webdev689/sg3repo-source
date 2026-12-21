// The art, answered out of its bucket. A file's name is the hash of its bytes and the kind of file it is, so whatever
// is answered never changes and may be kept for good. Any page may read it: the art is the game's, shown to anyone
// who plays, and a video or a texture made from another origin's file must be allowed to be read to be drawn.

import { within } from '../site/downloads.ts';

/** The kinds of file the art holds, by the ending of its name. */
export const KINDS: Readonly<Record<string, string>> = {
  bin: 'application/octet-stream',
  flac: 'audio/flac',
  json: 'application/json',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  png: 'image/png',
  txt: 'text/plain; charset=utf-8',
  wav: 'audio/wav',
  webm: 'video/webm',
  woff2: 'font/woff2',
};

const NAME = /^\/([0-9a-f]{64})\.([a-z0-9]+)$/;
const KEPT = 'public, max-age=31536000, immutable';

/** The part of a file asked for, as R2 says it: from an offset, for a length, or the last bytes. R2 names all three
 *  fields, leaving undefined those the range does not use. */
export interface Part {
  readonly offset?: number | undefined;
  readonly length?: number | undefined;
  readonly suffix?: number | undefined;
}

/** A file as the bucket holds it, with its bytes where the ask's conditions let them be sent. */
export interface Held {
  readonly size: number;
  readonly httpEtag: string;
  readonly range?: Part;
  readonly body?: ReadableStream | null;
}

/** The bucket, as much of R2's as this reads. */
export interface Bucket {
  get(key: string, options: { range: Headers; onlyIf: Headers }): Promise<Held | null>;
  head(key: string): Promise<{ readonly size: number } | null>;
}

/** The first and last byte of `part` of a file of `size` bytes. */
function span(part: Part, size: number): [number, number] {
  if (part.suffix !== undefined) return [size - part.suffix, size - 1];
  const first = part.offset ?? 0;
  return [first, part.length === undefined ? size - 1 : first + part.length - 1];
}

/** What a request for the art is answered: `/health` names the deploy's commit; a file is sent whole, or the part a
 *  `Range` asks for, or not sent again where the page already holds it. */
export async function serve(request: Request, bucket: Bucket, commit: string): Promise<Response> {
  const url = new URL(request.url);
  const open = { 'access-control-allow-origin': '*' };
  if (url.pathname === '/health')
    return Response.json({ ok: true, commit }, { headers: { ...open, 'cache-control': 'no-store' } });
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response('The art is only read', { status: 405, headers: { ...open, allow: 'GET, HEAD' } });
  const [, hash, ending] = NAME.exec(url.pathname) ?? [];
  const kind = ending === undefined ? undefined : KINDS[ending];
  if (hash === undefined || kind === undefined) return new Response('Not found', { status: 404, headers: open });
  const asked = request.headers.has('range');
  let held: Held | null;
  try {
    held = await bucket.get(`${hash}.${ending}`, { range: request.headers, onlyIf: request.headers });
  } catch (error) {
    // R2 refuses a range past the file's end, which is the page's mistake; any other throw is the bucket's failure.
    const range = request.headers.get('range');
    const whole = range === null ? null : await bucket.head(`${hash}.${ending}`);
    if (range !== null && whole !== null && within(range, whole.size) === false)
      return new Response('That part is not in the file', { status: 416, headers: open });
    throw error;
  }
  if (held === null) return new Response('Not found', { status: 404, headers: open });
  const headers = new Headers({
    ...open,
    'accept-ranges': 'bytes',
    'cache-control': KEPT,
    'content-type': kind,
    'cross-origin-resource-policy': 'cross-origin',
    etag: held.httpEtag,
  });
  // No body: the page's copy is this file (If-None-Match), or not the one it asked a part of (If-Match).
  if (!held.body) return new Response(null, { status: request.headers.has('if-none-match') ? 304 : 412, headers });
  const body = request.method === 'HEAD' ? null : held.body;
  if (body === null) await held.body.cancel();
  if (!asked || held.range === undefined) {
    headers.set('content-length', String(held.size));
    return new Response(body, { status: 200, headers });
  }
  const [first, last] = span(held.range, held.size);
  headers.set('content-range', `bytes ${first}-${last}/${held.size}`);
  headers.set('content-length', String(last - first + 1));
  return new Response(body, { status: 206, headers });
}
