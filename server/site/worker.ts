import { BUILDS, buildFile } from './builds.ts';
import { type DownloadBucket, download } from './downloads.ts';
import { FILM, film } from './film.ts';
import { toHttps } from './https.ts';
import { answer } from './ranges.ts';

/** The bindings `wrangler.jsonc` declares. */
export interface Env {
  readonly ASSETS: Fetcher;
  readonly DOWNLOADS: DownloadBucket;
}

/** The desktop app's downloads, the files of the game's other builds, and the pages, film and sound of the website and
 *  the launcher, whole or in the part a browser asks for, all of it over HTTPS alone. */
export default {
  fetch: (request, env) => {
    const { pathname } = new URL(request.url);
    const secured = toHttps(request.url);
    if (secured) return secured;
    if (pathname === FILM) return film(request, env.DOWNLOADS);
    if (pathname.startsWith('/download/')) return download(request, env.DOWNLOADS);
    if (pathname.startsWith(`/${BUILDS}`)) return buildFile(request, env.DOWNLOADS);
    return answer(request, env.ASSETS);
  },
} satisfies ExportedHandler<Env>;
