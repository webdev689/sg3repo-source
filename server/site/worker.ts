import { type DownloadBucket, download } from './downloads.ts';
import { answer } from './ranges.ts';

/** The bindings `wrangler.jsonc` declares. */
export interface Env {
  readonly ASSETS: Fetcher;
  readonly DOWNLOADS: DownloadBucket;
}

/** The desktop app's downloads, and the film and sound of the website and the launcher, whole or in the part a browser
 *  asks for. */
export default {
  fetch: (request, env) =>
    new URL(request.url).pathname.startsWith('/download/')
      ? download(request, env.DOWNLOADS)
      : answer(request, env.ASSETS),
} satisfies ExportedHandler<Env>;
