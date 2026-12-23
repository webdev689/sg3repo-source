// Stargrim Armory v13 R5, the data part of the native first-person adapter.
// Decode the chosen view rather than expanding every weapon and scope at boot.
import { prepareFlashes } from './sightFlash.ts';
import { viewKey } from '../../platform/armory.ts';
import { artTable, retryMs } from '../fetch.ts';

type Belt = [number, number, (number | null)[]];
export type Tile = [number, number, number, Belt?];
export type Clip = { ms: readonly number[]; total: number };
interface Sequence extends Clip {
  cells: Tile[];
  fluid?: number[][];
}
export interface Firearm {
  icon: string;
  icon64?: string;
  zoom: number;
  start: number;
  feed?: boolean;
  held: Tile;
  fluid?: number[];
  rest: Sequence;
  aim: Sequence;
  fire: Clip & {
    frames: [number, number, Tile | null, Tile | null, Tile?][];
    maps?: number[][];
    reflection?: Tile;
  };
  reload: Sequence & {
    quickdraw?: Tile[];
    colors?: number[];
    refillAt?: number;
    glass?: string[];
    gauge?: number[][];
    decoded?: Uint32Array[];
  };
  /** Six skin tones, drawn over the bionic arm in the gun's own art. Null where a frame shows no arm. */
  hands?: {
    held: Tile;
    rest: Tile | null;
    fire: (Tile | null)[];
    aim: (Tile | null)[];
    reload: (Tile | null)[];
    quickdraw?: Tile[];
  }[];
}
export interface GunAtlas {
  at: [number, number, number, number, number][];
  views: Record<string, Firearm>;
  atlases: string[];
}

// The authored receiver and flash share pages across sights. Include the
// ten belt patches, the short and long cylinders and all six skin layers.
export function pagesFor(art: GunAtlas, view: Firearm) {
  const pages = new Set<number>();
  function add(tile?: Tile | null) {
    if (!tile) return;
    pages.add(art.at[tile[0]]![0]);
    for (const id of tile[3]?.[2] ?? []) if (id !== null) pages.add(art.at[id]![0]);
  }
  add(view.held);
  add(view.fire.reflection);
  for (const [, , flash, casing, body] of view.fire.frames) {
    add(flash);
    add(casing);
    add(body);
  }
  for (const c of [view.aim, view.reload, view.rest]) c.cells.forEach(add);
  view.reload.quickdraw?.forEach(add);
  for (const hands of view.hands ?? []) {
    add(hands.held);
    add(hands.rest);
    for (const cells of [hands.fire, hands.reload, hands.aim, hands.quickdraw]) cells?.forEach(add);
  }
  return pages;
}

const image = (encoded: string) => {
  const bytes = atob(encoded);
  const png = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) png[i] = bytes.charCodeAt(i);
  return createImageBitmap(new Blob([png], { type: 'image/png' }));
};
const icons = new Map<Firearm, { full: ImageBitmap; small: ImageBitmap }>();
export let atlas: GunAtlas | undefined;
export const pages = new Map<number, ImageBitmap>();
let active: Firearm | undefined;
let requested: { view: Firearm; weapon: string; sight: number } | undefined;

export function lookup(weapon: string, sight: number): Firearm | undefined {
  const views = atlas?.views;
  return views?.[viewKey(weapon, sight)] ?? views?.[weapon];
}
export function firearmIcon(weapon: string, sight: number, small = false): ImageBitmap | undefined {
  const view = lookup(weapon, sight);
  const icon = view && icons.get(view);
  return small ? icon?.small : icon?.full;
}

export function prepareView(view: Firearm) {
  for (const clip of [view.fire, view.rest, view.aim, view.reload]) clip.total = clip.ms.reduce((a, b) => a + b, 0);
  const r = view.reload;
  if (r.glass)
    r.decoded = r.glass.map((encoded) => {
      const bytes = atob(encoded),
        map = new Uint32Array(bytes.length);
      for (let i = 0; i < map.length; i += 3) {
        map[i] = bytes.charCodeAt(i) | (bytes.charCodeAt(i + 1) << 8);
        const n = bytes.charCodeAt(i + 2);
        map[i + 1] = n & 127;
        map[i + 2] = r.colors![n >>> 7]!;
      }
      return map;
    });
}

export async function loadFirearms() {
  const data = await artTable<GunAtlas>('mission/arms/firearms');
  await Promise.all(
    Object.values(data.views).map(async (view) => {
      prepareView(view);
      const full = await image(view.icon);
      icons.set(view, { full, small: view.icon64 ? await image(view.icon64) : full });
    }),
  );
  atlas = data;
}

// Serialize decodes so rapidly cycling through a locker cannot leave stale
// pages attached, or decode every weapon in parallel on a phone. One that fails
// is tried again after a pause, the gun left undrawn until it decodes.
let decoding = false,
  retryAt = 0;
async function preparePages(art: GunAtlas) {
  decoding = true;
  try {
    while (requested && requested.view !== active) {
      const { view, weapon, sight } = requested;
      const want = pagesFor(art, view);
      active = undefined;
      for (const [id, picture] of pages)
        if (!want.has(id)) {
          picture.close();
          pages.delete(id);
        }
      await Promise.all(
        Array.from(want, async (id) => {
          if (!pages.has(id)) pages.set(id, await image(art.atlases[id]!));
        }),
      );
      prepareFlashes(art, pages, view, weapon, sight);
      active = view;
    }
  } finally {
    decoding = false;
  }
}
export function selectView(weapon: string, sight: number) {
  const view = lookup(weapon, sight);
  if (!atlas || !view) return;
  if (requested?.view !== view) requested = { view, weapon, sight };
  if (active === view) return view;
  if (!decoding && performance.now() >= retryAt)
    void preparePages(atlas).catch((cause: unknown) => {
      retryAt = performance.now() + retryMs;
      console.warn('Could not decode ' + weapon + ' firearm sheet:', cause);
    });
  return undefined;
}
