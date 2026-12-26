// The arms' pictures, as The Hollow Orbit's `arms/arms.js` prepares them: one skin tone's weapon sheets and throwing
// hands live at a time, a new tone replacing them once all of its pictures are ready, and the icon strips beside them.
// The script decoded them as it loaded; the port fetches them from the art the first time the arms are asked for.
import type { ArtName } from '../../platform/art.ts';
import { artBytes, artPicture, artTable, retryMs } from '../fetch.ts';
import { loadItems } from '../itemArt.ts';
import { loadBlade } from './blade.ts';
import { loadFirearms } from './firearmAtlas.ts';
import { guns, type Clip } from './guns.ts';
import { clamp, type Signal } from './painter.ts';

/** The tables of `arms.js`'s ARMORY the drawing reads (`tools/stargrim/derive_arms.py`). */
export interface Armory extends Signal {
  clips: Record<string, Record<string, Clip>>;
  beacon: { poses: number[][][]; colors: number[][] };
  clasp: { cell: [number, number]; pivot: [number, number]; ring: [number, number] };
  art: [string, number][][];
}

/** A skin tone's pictures: its weapon sheets by gun and clip, and, once loaded, its throwing and frag hands. */
export interface Tone {
  tone: number;
  sheets: Record<string, ImageBitmap>;
  loaded: Promise<void>;
  /** When pictures that failed may be asked for again, on `performance.now()`'s clock. */
  retryAt: number;
  hand?: OffscreenCanvas[];
  fragHands?: OffscreenCanvas[];
  clasp?: OffscreenCanvas;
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
/** The 192×108 cel the held weapon, the beacon throw and the frag throw each paint in. */
export const rawCel = page(192, 108);

const image = (src: Blob | ArrayBuffer) =>
  createImageBitmap(src instanceof Blob ? src : new Blob([src], { type: 'image/png' })).catch(() => {
    throw new Error('Could not decode first-person sheet');
  });
let table: Promise<Armory> | undefined, throwArt: Promise<ImageBitmap>, claspArt: Promise<ImageBitmap>;
function armory(): Promise<Armory> {
  if (!table) {
    table = artTable<Armory>('mission/arms/armory').then((t) => {
      for (const [id, g] of Object.entries(guns)) g.clips = t.clips[id] ?? g.clips;
      return (ARMORY = t);
    });
    throwArt = artPicture('mission/arms/beacon');
    claspArt = artPicture('mission/arms/clasp');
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
      entry.hand = makeToss(await throwArt, tone);
      entry.fragHands = makeToss(await throwArt, tone, 88);
      entry.clasp = closedHand(await claspArt, tone);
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

// Each palm is a native, uncropped master. The steel track uses its own
// original contours. Register the exposed thumb pad to the cap, never to
// a bounding box which would change as the fingers unfold.
const padXY = [
  [97, 77],
  [99, 78],
  [108, 78],
  [111, 80],
  [113, 79],
  [109, 81],
  [110, 80],
  [110, 80],
  [109, 80],
  [110, 78],
  [109, 79],
  [109, 80],
];
function makeToss(atlas: ImageBitmap, tone: number, extra = 0): OffscreenCanvas[] {
  const { poses, colors } = ARMORY.beacon,
    steel = tone === 6;
  const ramp = steel ? null : new Map(colors[2]!.map((c, i) => [c, colors[tone]![i]!]));
  return poses.map((pair, i) => {
    const [x, y, w, h, u, v] = pair[+steel]! as [number, number, number, number, number, number];
    const tile = page(w, h, true);
    tile.drawImage(atlas, x, y, w, h, 0, 0, w, h);
    if (!steel && tone !== 2) {
      const pixels = tile.getImageData(0, 0, w, h),
        a = new Uint32Array(pixels.data.buffer);
      for (let j = 0; j < a.length; j++) if (a[j]) a[j] = ramp!.get(a[j]!) ?? a[j]!;
      tile.putImageData(pixels, 0, 0);
    }
    // The hand atlas ends at the bottom of a reload frame. Only the
    // unjointed part of the original forearm repeats beyond that edge.
    const width = 172 + extra,
      height = 158 + extra,
      paper = page(width, height);
    const [ax, ay] = padXY[i]! as [number, number],
      dx = 122 + extra + u - ax,
      dy = 52 + v - ay;
    const [back, down] = i === 0 ? [6, 5] : i === 1 ? [8, 6] : i === 2 ? [8, 4] : [8, 4];
    // Wrap only past the two atlas trim edges. Extending the entire rectangle
    // would duplicate a knuckle in the forearm on the steeper wrist poses.
    const src = tile.getImageData(0, 0, w, h),
      dst = paper.createImageData(width, height);
    const from = new Uint32Array(src.data.buffer),
      to = new Uint32Array(dst.data.buffer);
    for (let y0 = 0; y0 < height; y0++)
      for (let x0 = 0; x0 < width; x0++) {
        const px = x0 - dx,
          py = y0 - dy;
        if (px >= 0 && py < h) continue;
        const slices = extra ? 3 : 1;
        const step = Math.ceil(slices * Math.max(0, (2 - px) / back, (py - h + 3) / down)) / slices;
        const ix = px + Math.round(step * back),
          iy = py - Math.round(step * down);
        if (ix >= 0 && ix < w && iy >= 0 && iy < h) {
          const c = from[iy * w + ix]!;
          if (c) to[y0 * width + x0] = c;
        }
      }
    paper.putImageData(dst, 0, 0);
    paper.drawImage(tile.canvas, dx, dy);
    return paper.canvas;
  });
}

// The thumb, four curled fingertips, heel of the palm and shell share
// one illustrated silhouette. Only the exact original skin ramp is replaced.
function closedHand(atlas: ImageBitmap, tone: number): OffscreenCanvas {
  const [w, h] = ARMORY.clasp.cell,
    plate = page(w, h, true);
  plate.drawImage(atlas, tone === 6 ? w : 0, 0, w, h, 0, 0, w, h);
  if (tone !== 6 && tone !== 2) {
    const ramp = ARMORY.beacon.colors,
      swap = new Map(ramp[2]!.map((c, i) => [c, ramp[tone]![i]!]));
    const frame = plate.getImageData(0, 0, w, h),
      p = new Uint32Array(frame.data.buffer);
    for (let i = 0; i < p.length; i++) p[i] = swap.get(p[i]!) ?? p[i]!;
    plate.putImageData(frame, 0, 0);
  }
  return plate.canvas;
}
