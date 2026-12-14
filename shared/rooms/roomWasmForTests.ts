// The room's WebAssembly as `cargo xtask wasm` builds it, and the walker's beside it, read from disk for the tests.

import { readFileSync } from 'node:fs';

const built = (name: string): WebAssembly.Module =>
  new WebAssembly.Module(readFileSync(new URL(`../../generated/wasm/${name}`, import.meta.url)));

export const ROOM_WASM = built('room.wasm');
export const WALKER_WASM = built('walker.wasm');
