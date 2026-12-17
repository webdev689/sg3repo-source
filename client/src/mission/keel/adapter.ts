// Keel Yard's adapter onto Vessel Kit's materials (the adapter `installKeel` wraps in The Hollow Orbit's
// `assets/keel.js`): a fresh library whose chosen deck surfaces are the yard's, on their original UVs.
import { wrapMap } from './ink.ts';
import type { Materials, makeMaterials, Tile } from './pixels.ts';
import { createYard, type YardTile } from './yard.ts';

/** Which Vessel surfaces the yard replaces, by key, and which yard tiles it adds as `keel_<id>`. */
export interface Recipe {
  add?: readonly string[];
  replace?: Readonly<Record<string, string>>;
}

/** A canvas of the RGBA `data`, refused unless it fills `w` by `h`. */
function canvas(data: Uint8ClampedArray, w: number, h: number): OffscreenCanvas {
  if (!(data instanceof Uint8ClampedArray) || data.length !== w * h * 4)
    throw new Error('Expected a full RGBA texture');
  return wrapMap(data, w, h);
}

function material(key: string, { w, h, base, normal, orm, emit }: YardTile): Tile {
  // Only RGB indicates a lit texel. Vessel uses 'keys' for a separate
  // emissive mask with repeating UVs, true for full-bright fitted screens.
  const lit = emit.some((v, i) => v !== 0 && i % 4 !== 3);
  return {
    key,
    w,
    h,
    metres: w / 64,
    alpha: false,
    emission: lit ? 'keys' : false,
    canvas: canvas(base, w, h),
    normal: canvas(normal, w, h),
    orm: canvas(orm, w, h),
    emit: lit ? canvas(emit, w, h) : null,
  };
}

/** `makeMaterials` with the recipe's surfaces made by the yard; the exterior's are left as Vessel makes them. */
export function adaptMaterials(
  make: typeof makeMaterials,
  { add = [], replace = {} }: Recipe = {},
): typeof makeMaterials {
  const slots: [string, string, boolean][] = [
    ...Object.entries(replace).map(([key, id]): [string, string, boolean] => [key, id, true]),
    ...add.map((id): [string, string, boolean] => ['keel_' + id, id, false]),
  ];
  return function (...args): Materials {
    const assets = make(...args);
    const { tiles, colors, seed, wear, faction, exterior } = assets;
    if (exterior || !slots.length) return assets;
    const only = args[6]; // Vessel's optional subset, normally atlas.json.tiles
    const yard = createYard({ seed: seed >>> 0, wear, faction });
    for (const [key, id, swap] of slots) {
      if (only && !Object.hasOwn(only, key)) continue;
      const prev = tiles[key];
      if (swap) {
        if (!Object.hasOwn(colors, key) || !prev?.normal || !prev.orm || prev.alpha || prev.emission)
          throw new Error('Expected an opaque Vessel deck surface: ' + key);
      } else if (Object.hasOwn(tiles, key)) {
        throw new Error('Duplicate material: ' + key);
      }
      const tile = yard.tile(id);
      if (swap && prev && (prev.w !== tile.w || prev.h !== tile.h || prev.metres !== tile.w / 64))
        throw new Error(`UV mismatch: ${key} (${prev.w}x${prev.h}) cannot use ${id} (${tile.w}x${tile.h})`);
      tiles[key] = material(key, tile);
    }
    return assets;
  };
}
