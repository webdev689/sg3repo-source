import { serve } from './serve.ts';

/** The bindings `wrangler.jsonc` declares. */
export interface Env {
  readonly ART: R2Bucket;
  readonly COMMIT: string;
}

/** Answers `/health`, and each ask for a file of the art by its name. */
export default {
  fetch: (request, env) => serve(request, env.ART, env.COMMIT),
} satisfies ExportedHandler<Env>;
