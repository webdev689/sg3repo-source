// The arms' pictures, as The Hollow Orbit's `arms/arms.js` prepares them: one skin tone's weapon sheets and
// hands live at a time, a new tone replacing them once all of its pictures are ready, and the icon strips beside them.
// The script decoded them as it loaded; the port fetches them from the art the first time the arms are asked for.
import type { ArtName } from '../../platform/art.ts';
import { artBytes, artPicture, artTable, retryMs } from '../fetch.ts';
import { loadItems } from '../itemArt.ts';
import { loadBlade } from './blade.ts';
import { loadFirearms } from './firearmAtlas.ts';
import { guns, type Clip } from './guns.ts';
import { handSheet, handsOf, type Hands, type HandTable } from './hands.ts';
import { clamp, type Signal } from './painter.ts';

/** The tables of `arms.js`'s ARMORY the drawing reads (`tools/stargrim/derive_arms.py`). */
export interface Armory extends Signal {
  clips: Record<string, Record<string, Clip>>;
  beacon: { colors: number[][] };
  art: [string, number][][];
}

/** A skin tone's pictures: its weapon sheets by gun and clip, and, once loaded, the hands that hold no gun. */
export interface Tone {
  tone: number;
  sheets: Record<string, ImageBitmap>;
  loaded: Promise<void>;
  /** When pictures that failed may be asked for again, on `performance.now()`'s clock. */
  retryAt: number;
  hands?: Hands;
}

const TONES = [
  'mission/arms/tone-0',
  'mission/arms/tone-1',
  'mission/arms/tone-2',
  'mission/arms/tone-3',
  'mission/arms/tone-4',
  'mission/arms/tone-5',
  'mission/arms/tone-6',
] as const satisfies readonly ArtName[];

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
/** The key of the weapon cel the view holds: '' after anything else drew into the shared cel. */
export const shown = { last: '' };
/** The small icon strip, and each gun's large icon as the world's pickup shows it. */
export const iconAtlas: { small?: ImageBitmap; wind?: ImageBitmap } = {},
  pickups: Record<string, OffscreenCanvas> = {};

const image = (src: Blob | ArrayBuffer) =>
  createImageBitmap(src instanceof Blob ? src : new Blob([src], { type: 'image/png' })).catch(() => {
    throw new Error('Could not decode first-person sheet');
  });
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
  const entry: Tone = (requested = { tone, sheets: {}, loaded: Promise.resolve(), retryAt: Infinity });
  const packed = artBytes(TONES[tone]!);
  packed.catch(() => undefined); // It may fail before the tables are in, which is when it is heard.
  entry.loaded = armory()
    .then(async (t) => {
      const pack = await packed;
      let at = 0;
      await Promise.all(
        t.art[tone]!.map(async ([key, size]) => {
          const start = at;
          at += size;
          // The Gatling and its tone-specific hands still use the original pack.
          if (key.startsWith('Gatling')) entry.sheets[key] = await image(pack.slice(start, at));
        }),
      );
    })
    .then(async () => {
      if (requested !== entry) return;
      entry.hands = await handsOf(await handTable, await artPicture(`mission/arms/hands-${handSheet(tone)}`), tone);
      if (requested !== entry) return;
      live = entry;
      shown.last = '';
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
