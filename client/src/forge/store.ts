// The forge's published renders. The site carries a manifest (`renders.json`, tools/forge/publish.py) naming R2's
// public address, the pack index and the figure's indexes, each by the hash of its bytes; a strip's bytes are read
// out of its pack a block at a time, each block kept by the browser. Where the site carries no manifest (the dev
// server, a pull request's build), or R2 does not answer, every strip is its own file beside the indexes.
import { contentBytes, type Fetched } from './contentCache.ts';

/** Where the forge's renders are published: the public base, the pack index and the indexes, each named by its hash. */
export interface Manifest {
  readonly base: string;
  readonly index: string;
  readonly tables: Readonly<Record<string, string>>;
}

/** The pack index: each pack's key, and each picture's pack, byte offset, length and type. */
export interface PackIndex {
  readonly packs: readonly string[];
  readonly pictures: Readonly<Record<string, readonly [number, number, number, string]>>;
}

/** Where a picture lies: its URL, its byte range in it (null: the whole file) and its type. */
export interface StripWhere {
  readonly url: string;
  readonly range: string | null;
  readonly type: string;
}

/** The URL and byte range a picture lies at, or null where the index has no such picture. */
export function pictureRange(manifest: Manifest, index: PackIndex, path: string): StripWhere | null {
  const entry = index.pictures[path];
  const pack = entry ? index.packs[entry[0]] : undefined;
  if (!entry || pack === undefined) return null;
  const [, offset, length, type] = entry;
  return { url: manifest.base + pack, range: `bytes=${offset}-${offset + length - 1}`, type };
}

/** Two pictures lying side by side in one pack, as a strip and its depth do, as one range: where it lies, which of
 *  the two comes first, and how many of its bytes are the first's. Null for two that do not touch. */
export function joinedRange(
  one: StripWhere,
  other: StripWhere,
): { readonly where: StripWhere; readonly oneFirst: boolean; readonly split: number } | null {
  if (one.url !== other.url || one.type !== other.type || !one.range || !other.range) return null;
  const [oneStart, oneEnd] = rangeOf(one.range);
  const [otherStart, otherEnd] = rangeOf(other.range);
  const oneFirst = oneEnd + 1 === otherStart;
  if (!oneFirst && otherEnd + 1 !== oneStart) return null;
  const [start, end] = oneFirst ? [oneStart, otherEnd] : [otherStart, oneEnd];
  const split = oneFirst ? oneEnd - oneStart + 1 : otherEnd - otherStart + 1;
  return { where: { url: one.url, range: `bytes=${start}-${end}`, type: one.type }, oneFirst, split };
}

/** A range's first and last byte (`bytes=first-last`). */
function rangeOf(range: string): readonly [number, number] {
  const [first = Number.NaN, last = Number.NaN] = range.replace('bytes=', '').split('-').map(Number);
  return [first, last];
}

/** Packs are read a block of this many bytes at a time, each kept by the browser: the pictures a figure's moves ask
 *  for together lie together in a pack, so a burst of them comes in one request, and from the disk after. */
export const BLOCK_BYTES = 256 * 1024;
/** The blocks held here too, the latest asked for, so a burst reads each block once. */
const BLOCKS_HELD = 16;

type Read = (url: string, range: readonly [number, number]) => Promise<Fetched>;

/** A pack's bytes read a block at a time. */
export class PackBlocks {
  private readonly read: Read;
  private readonly held = new Map<string, Promise<{ readonly start: number; readonly bytes: ArrayBuffer }>>();

  constructor(read: Read = contentBytes) {
    this.read = read;
  }

  /** Bytes `first` to `last` (both included) of the pack at `url`, from the blocks they lie in. */
  async bytes(url: string, first: number, last: number): Promise<ArrayBuffer> {
    const wanted = new Uint8Array(last - first + 1);
    for (let block = Math.floor(first / BLOCK_BYTES); block <= Math.floor(last / BLOCK_BYTES); block++) {
      const { start, bytes } = await this.block(url, block);
      const [from, to] = [Math.max(first, block * BLOCK_BYTES), Math.min(last + 1, (block + 1) * BLOCK_BYTES)];
      if (from < start || to > start + bytes.byteLength)
        throw new Error(`${url} sent ${bytes.byteLength} bytes from ${start}, short of ${from}-${to - 1}`);
      wanted.set(new Uint8Array(bytes, from - start, to - from), from - first);
    }
    return wanted.buffer;
  }

  private block(url: string, block: number) {
    const key = `${url} ${block}`;
    const kept = this.held.get(key);
    this.held.delete(key);
    const reading =
      kept ??
      this.read(url, [block * BLOCK_BYTES, (block + 1) * BLOCK_BYTES - 1]).then(({ bytes, total }) => ({
        // A server that sent the whole pack for the range sent it from its start.
        start: bytes.byteLength === total ? 0 : block * BLOCK_BYTES,
        bytes,
      }));
    this.held.set(key, reading);
    // One that failed is asked for afresh the next time.
    reading.catch(() => this.held.get(key) === reading && this.held.delete(key));
    for (const oldest of this.held.keys()) {
      if (this.held.size <= BLOCKS_HELD) break;
      this.held.delete(oldest);
    }
    return reading;
  }
}

const blocks = new PackBlocks();

/** A picture's bytes from where it lies: out of its pack, or its own file fetched whole. */
export async function stripBytes(where: StripWhere): Promise<ArrayBuffer> {
  if (!where.range) {
    const answer = await fetch(where.url);
    if (!answer.ok) throw new Error(`${where.url} answered ${answer.status}`);
    return answer.arrayBuffer();
  }
  const [first, last] = rangeOf(where.range);
  return blocks.bytes(where.url, first, last);
}

/** The forge's renders under `root` (ending in a slash): published, by the manifest there, or the files there. */
export class ForgeStore {
  private readonly root: string;
  private readonly manifest: Manifest | null;
  private readonly index: PackIndex | null;

  private constructor(root: string, manifest: Manifest | null, index: PackIndex | null) {
    [this.root, this.manifest, this.index] = [root, manifest, index];
  }

  /** The renders under `root`: published where the site carries a manifest and R2 answers, else the files there,
   *  which the site carries too, so a bucket that will not answer this page leaves it as it was. */
  static async open(root: string): Promise<ForgeStore> {
    const answer = await fetch(`${root}renders.json`).catch(() => null);
    if (!answer?.ok) return new ForgeStore(root, null, null);
    const manifest = (await answer.json()) as Manifest;
    const index = await jsonAt<PackIndex>(manifest.base + manifest.index).catch((error: unknown) => {
      console.warn("R2 did not answer for the forge's renders; reading the site's own files:", error);
      return null;
    });
    return index ? new ForgeStore(root, manifest, index) : new ForgeStore(root, null, null);
  }

  /** One of the forge's indexes, `looks` (the figure's) or `fp` (first person's); null where there is none. */
  async table(name: string): Promise<unknown> {
    if (!this.manifest) {
      const answer = await fetch(`${this.root}${name === 'looks' ? '' : `${name}/`}looks.json`);
      return answer.ok ? answer.json() : null;
    }
    const key = this.manifest.tables[name];
    return key ? jsonAt(this.manifest.base + key) : null;
  }

  /** Where a strip by the forge's path lies; null where nothing was rendered there. */
  where(path: string): StripWhere | null {
    if (this.manifest && this.index) return pictureRange(this.manifest, this.index, path);
    return { url: `${this.root}${path}`, range: null, type: 'image/png' };
  }
}

/** A JSON file R2 keeps under its hash, from the browser's storage once kept there. */
async function jsonAt<T>(url: string): Promise<T> {
  return JSON.parse(new TextDecoder().decode((await contentBytes(url)).bytes)) as T;
}
