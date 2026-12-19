import { answer } from './ranges.ts';

/** The bindings `wrangler.jsonc` declares. */
export interface Env {
  readonly ASSETS: Fetcher;
}

/** The film and sound of the website and the launcher, whole or in the part a browser asks for. */
export default {
  fetch: (request, env) => answer(request, env.ASSETS),
} satisfies ExportedHandler<Env>;
