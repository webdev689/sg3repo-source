// The arms' pictures, as The Hollow Orbit's `arms/arms.js` prepares them: one skin tone's hands live at a time, a new
// tone replacing them once its pictures are ready, and the icon strips beside them.
// The script decoded them as it loaded; the port fetches them from the art the first time the arms are asked for.
import { artPicture, artTable, retryMs } from '../fetch.ts';
import { loadItems } from '../itemArt.ts';
import { ordnanceArt } from './ordnanceArt.ts';
import { loadBlade } from './blade.ts';
import { loadFirearms } from './firearmAtlas.ts';
import { guns, type Clip } from './guns.ts';
import { handSheet, handsOf, type Hands, type HandTable } from './hands.ts';
import { clamp, type Signal } from './painter.ts';

/** The tables of `arms.js`'s ARMORY the drawing reads (`tools/stargrim/derive_arms.py`). */
export interface Armory extends Signal {
  clips: Record<string, Record<string, Clip>>;
}

/** A skin tone's pictures: once loaded, the hands that hold no gun. */
export interface Tone {
  tone: number;
  loaded: Promise<void>;
  /** When pictures that failed may be asked for again, on `performance.now()`'s clock. */
  retryAt: number;
  hands?: Hands;
}

// arms.js marks the surfaces it reads back `willReadFrequently`. Chromium rasterises an OffscreenCanvas so marked
// unlike the page's canvases (a rotated hand lands on other texels), so the port leaves the hint off a surface drawn
// turned. One only copied into, `read`, takes it as arms.js gave it, so reading it back never waits on the GPU.
/** A 2D surface of `w`×`h`, drawn without smoothing, kept where reading it back is quick where `read`. */
export function page(w: number, h: number, read = false): OffscreenCanvasRenderingContext2D {
  const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: read })!;
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

/** ARMORY's tables, once loaded. */
export let ARMORY!: Armory;
/** The tone drawn now. */
export let live: Tone | null = null;
/** The tone last asked for. */
let requested: Tone | null = null;
/** The small icon strip, and each gun's large icon as the world's pickup shows it. */
export const iconAtlas: { small?: ImageBitmap; wind?: ImageBitmap } = {},
  pickups: Record<string, OffscreenCanvas> = {};

let table: Promise<Armory> | undefined, handTable: Promise<HandTable>;
function armory(): Promise<Armory> {
  if (!table) {
    table = artTable<Armory>('mission/arms/armory').then((t) => {
      for (const [id, g] of Object.entries(guns)) g.clips = t.clips[id] ?? g.clips;
      return (ARMORY = t);
    });
    handTable = artTable<HandTable>('mission/arms/hands');
  }
  return table;
}

/** The tone `n` names: 'Bionic' steel, a skin tone 0 to 6, else 2. */
export const getTone = (n: unknown) => (n === 'Bionic' ? 6 : Number.isInteger(n) ? clamp(n as number, 0, 6) : 2);

/** Loads tone `n`'s pictures, which replace the live tone's once all are ready, unless another is asked for first.
 *  A draw asks each frame, so pictures on their way are waited for, and ones that failed are left for `retryMs`. */
export function prepare(n?: unknown): Promise<void> {
  void boot();
  const tone = getTone(n);
  if (requested?.tone === tone && performance.now() < requested.retryAt) return requested.loaded;
  if (live?.tone === tone) {
    requested = live;
    return live.loaded;
  }
  const entry: Tone = (requested = { tone, loaded: Promise.resolve(), retryAt: Infinity });
  const sheet = artPicture(`mission/arms/hands-${handSheet(tone)}`);
  entry.loaded = Promise.all([armory(), sheet]).then(async ([, sheet]) => {
    entry.hands = await handsOf(await handTable, sheet, tone);
    if (requested === entry) live = entry;
  });
  entry.loaded.catch((cause: unknown) => {
    entry.retryAt = performance.now() + retryMs;
    console.warn("Could not load the hands' pictures:", cause);
  });
  return entry.loaded;
}

let started = false,
  ready: Promise<void>;
/** Starts the arms as `arms.js` did as it loaded: tone 2, the icon strips and each gun's pickup picture. */
export function boot(): Promise<void> {
  if (!started) {
    started = true;
    loadItems();
    // Warm the shared tank, drum and pickup sheet without blocking the player's issued weapon.
    ordnanceArt();
    ready = Promise.all([
      prepare(2),
      artPicture('mission/arms/icons'),
      artPicture('mission/arms/large'),
      artPicture('mission/traversal/boost-wind'),
      loadFirearms(),
      loadBlade(),
    ]).then(([, small, large, wind]) => {
      iconAtlas.small = small;
      iconAtlas.wind = wind;
      for (const [id, g] of Object.entries(guns)) {
        if (56 * g.icon >= large.height) continue;
        const ctx = page(128, 56, true);
        ctx.drawImage(large, 0, 56 * g.icon, 128, 56, 0, 0, 128, 56);
        pickups[id] = ctx.canvas;
      }
    });
  }
  return ready;
}
