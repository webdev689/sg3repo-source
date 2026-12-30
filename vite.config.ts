import { createReadStream, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite';
import { ART, ART_AT } from './client/src/platform/art.ts';
import type { Note } from './client/src/platform/soundSheet.ts';
import { KINDS } from './server/art/serve.ts';

/** The staged builds `npm run dev` serves the art from (`tools/stargrim/intake.py --stage`): `../sg3-reference`
 *  beside the checkout, unless `STARGRIM_REFERENCE` names another. */
const STAGED = resolve(process.env['STARGRIM_REFERENCE'] ?? '../sg3-reference');

/** The first and last byte a `Range` of `asked` names in a file of `size` bytes; all of it for none; null for a part
 *  that is not in the file. */
function span(asked: string | undefined, size: number): [number, number] | null {
  const part = /^bytes=(\d*)-(\d*)$/.exec(asked ?? '');
  if (!part) return [0, size - 1];
  const [, from = '', to = ''] = part;
  const [first, last] =
    from === '' ? [size - Number(to), size - 1] : [Number(from), to === '' ? size - 1 : Math.min(Number(to), size - 1)];
  return first >= 0 && first <= last && (from !== '' || to !== '') ? [first, last] : null;
}

/** What has a browser open its connection to the art at `address` as it reads the page, not once the page's code
 *  first asks for a file: as every file is asked for, with no credentials. Nothing where the page's own server has
 *  the art. */
export const connection = (address: string): HtmlTagDescriptor[] =>
  address === ''
    ? []
    : [{ tag: 'link', attrs: { rel: 'preconnect', href: address, crossorigin: '' }, injectTo: 'head-prepend' }];

/** Serves `/art/<hash>.<ending>` from the staged builds, as the art's Worker serves it from its bucket: a part where
 *  a range asks one, as a video seeks by ranges. Has the page connect to the art early. */
function art(): Plugin {
  const files = new Map<string, string>(
    Object.values(ART).map(([from, hash]) => [`/${hash}${from.slice(from.lastIndexOf('.'))}`, from]),
  );
  return {
    name: 'stargrim-art',
    transformIndexHtml: () => connection(ART_AT),
    configureServer(server) {
      server.middlewares.use('/art', (request, response) => {
        const from = files.get((request.url ?? '').split('?')[0] ?? '');
        if (from === undefined) {
          response.statusCode = 404;
          response.end('Not a file of the art (client/src/platform/art.ts)');
          return;
        }
        const path = join(STAGED, from);
        let size: number;
        try {
          size = statSync(path).size;
        } catch {
          response.statusCode = 404;
          response.end(`${from} is not staged: run tools/stargrim/intake.py with --stage ${STAGED}`);
          return;
        }
        const part = span(request.headers.range, size);
        response.setHeader('accept-ranges', 'bytes');
        response.setHeader('content-type', KINDS[from.slice(from.lastIndexOf('.') + 1)] ?? 'application/octet-stream');
        if (part === null) {
          response.statusCode = 416;
          response.setHeader('content-range', `bytes */${size}`);
          response.end();
          return;
        }
        const [first, last] = part;
        response.setHeader('content-length', String(last - first + 1));
        if (request.headers.range !== undefined) {
          response.statusCode = 206;
          response.setHeader('content-range', `bytes ${first}-${last}/${size}`);
        }
        if (request.method === 'HEAD') response.end();
        else createReadStream(path, { start: first, end: last }).pipe(response);
      });
    },
  };
}

/** The fields of a sound sheet's row that are only its notes to the tools. */
const NOTES: Readonly<Record<keyof Note, true>> = { use: true, heard: true, hits: true, lasts: true, waits: true };

/** The sound sheet as the game is built with it: every row, which is whatever has a `use`, without its notes. */
export const builtSheet = (text: string): string =>
  JSON.stringify(
    JSON.parse(text, (_name, row: { readonly use?: unknown } | null) =>
      typeof row?.use === 'string'
        ? Object.fromEntries(Object.entries(row).filter(([field]) => !(field in NOTES)))
        : row,
    ),
  );

/** Builds the game with the sheet as its code reads it. The dev server, the tests and the tools have the whole one. */
const sounds = (): Plugin => ({
  name: 'stargrim-sounds',
  apply: 'build',
  enforce: 'pre',
  transform: { filter: { id: /\/platform\/sounds\.json$/ }, handler: builtSheet },
});

// Only the RookieGamers upload uses the portal SDK and a relative base. The regular site keeps its own entry.
export default defineConfig(({ mode }) => {
  if (mode === 'panel')
    return { root: 'site/panel', base: '/panel/', build: { outDir: '../../target/served/panel', emptyOutDir: true } };
  const portal = mode === 'rookiegamers';
  const slug = portal ? process.env['ROOKIEGAMERS_SLUG'] || 'stargrim' : '';
  if (portal && (!/^[a-z0-9-]{1,32}$/.test(slug) || !ART_AT))
    throw new Error('A RookieGamers build needs a valid game slug and the deployed ART_AT.');
  const sdk: Plugin = {
    name: 'rookiegamers',
    transformIndexHtml: () => [
      { tag: 'script', attrs: { src: 'https://rookiegamers.com/sdk/v1.js' }, injectTo: 'head-prepend' },
    ],
  };
  return {
    root: 'client',
    base: portal ? './' : '/',
    define: { __ROOKIEGAMERS__: JSON.stringify(slug) },
    plugins: [art(), sounds(), portal && sdk],
    // The game's thread loads its parts as it needs them, so its workers are modules that can be split.
    worker: { format: 'es', plugins: () => [sounds()] },
    build: { outDir: '../dist', emptyOutDir: true },
  };
});
