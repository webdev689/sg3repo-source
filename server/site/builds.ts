// The files of the game's builds, `/play/assets/`, each named by a hash of its bytes. A deploy reaches Cloudflare's
// every place within seconds, not at once, so for a while a page may come from one build and its script be asked of a
// place that holds another's. The page then has no code to say so or try again: a file the site's version does not
// hold is read from the art's R2 bucket, where the deploy puts each build's files before its page goes live.

import type { DownloadBucket } from './downloads.ts';

/** Where the builds' files stand in the bucket, which is their address too. */
export const BUILDS = 'play/assets/';
const FILE = /^[\w.-]+-[\w-]{8}\.(\w+)$/;
const KINDS: Readonly<Record<string, string>> = {
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  wasm: 'application/wasm',
};

/** The answer to `/play/assets/<name>` where the site's own version holds no such file. */
export async function buildFile(request: Request, bucket: DownloadBucket): Promise<Response> {
  const name = new URL(request.url).pathname.slice(`/${BUILDS}`.length);
  const ending = FILE.exec(name)?.[1];
  const held = ending
    ? await (request.method === 'HEAD' ? bucket.head(BUILDS + name) : bucket.get(BUILDS + name))
    : null;
  if (!ending || !held) return new Response('not found', { status: 404 });
  return new Response(held.body ?? null, {
    headers: {
      'content-type': KINDS[ending] ?? 'application/octet-stream',
      'cache-control': 'public, max-age=31536000, immutable',
      'etag': held.httpEtag,
    },
  });
}
