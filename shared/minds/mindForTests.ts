// The mind's WebAssembly as `cargo xtask wasm` builds it, read from disk for the tests.

import { readFileSync } from 'node:fs';
import { Minds } from './door.ts';

/** What a Worker is given for `useMinds`. */
export const MIND_WASM = new WebAssembly.Module(
  readFileSync(new URL('../../generated/wasm/mind.wasm', import.meta.url)),
);
export const MINDS = new Minds(MIND_WASM);
