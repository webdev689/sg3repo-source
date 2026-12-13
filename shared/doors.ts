// What every WebAssembly door's caller shares, the room's host and the page's rules alike: a module held to the
// exports its door names before it is run, and bytes the module hands over copied out and given back.

/** The exports a module has that `kinds` does not name, and those it names that the module lacks, as words. */
export function exportsUnlike(
  module: WebAssembly.Module,
  kinds: Readonly<Record<string, 'function' | 'memory'>>,
): string[] {
  const found = new Map(WebAssembly.Module.exports(module).map(({ name, kind }) => [name, kind as string]));
  const named = new Map<string, string>(Object.entries(kinds));
  const extra = [...found].filter(([name, kind]) => named.get(name) !== kind).map(([name, kind]) => `${kind} ${name}`);
  const missing = [...named]
    .filter(([name, kind]) => found.get(name) !== kind)
    .map(([name, kind]) => `${kind} ${name}`);
  return [...extra.map((each) => `exports ${each}`), ...missing.map((each) => `lacks ${each}`)];
}

/** The little of a door's exports that hands bytes out. */
export interface HandsOver {
  readonly memory: WebAssembly.Memory;
  release(address: number, length: number): void;
}

/** Copies out what a module handed over as one number (its address in the high 32 bits, its length in the low) and
 *  gives the memory back. WebAssembly's 64-bit numbers come out signed, so an address from 2 GiB up comes negative
 *  until read unsigned. */
export function takeOut(exports: HandsOver, packed: bigint): Uint8Array {
  const unsigned = BigInt.asUintN(64, packed);
  const [address, length] = [Number(unsigned >> 32n), Number(unsigned & 0xffff_ffffn)];
  try {
    return new Uint8Array(exports.memory.buffer, address, length).slice();
  } finally {
    exports.release(address, length);
  }
}
