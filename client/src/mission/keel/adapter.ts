// Keel Yard's adapter onto Vessel Kit's materials (the adapter `installKeel` wraps in The Hollow Orbit's
// `assets/keel.js`): a fresh library whose chosen deck surfaces are the yard's, on their original UVs.
import { wrapMap } from './ink.ts';
import type { makeMaterials } from './pixels.ts';
import { createYard } from './yard.ts';

/** `make` with the deck's surfaces in `replace` painted by the yard instead, each key's tile by its yard id; the
 *  exterior's are left as Vessel makes them. */
export function adaptMaterials(
  make: typeof makeMaterials,
  replace: Readonly<Record<string, string>>,
): typeof makeMaterials {
  return function (seed, faction, hullName, exterior, wear, setup, only) {
    if (exterior) return make(seed, faction, hullName, exterior, wear, setup, only);
    const kept = only && Object.fromEntries(Object.entries(only).filter(([key]) => !Object.hasOwn(replace, key)));
    const assets = make(seed, faction, hullName, exterior, wear, setup, kept);
    const yard = createYard({ seed: assets.seed >>> 0, wear: assets.wear, faction: assets.faction });
    for (const [key, id] of Object.entries(replace)) {
      if (only && !Object.hasOwn(only, key)) continue;
      const { w, h, base } = yard.tile(id);
      assets.tiles[key] = { w, h, canvas: wrapMap(base, w, h) };
    }
    return assets;
  };
}
