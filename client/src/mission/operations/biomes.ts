// Local habitats on the same parent rock. The three descriptions are the drainage,
// the open mid-slope and the wind-exposed ridge, in order. The grain of a world
// persists when a region's formation changes.
import { cl, sm } from '../field/kit.ts';
import type { Operation } from './layout.ts';
import { histories } from './geology.ts';
import { gridOf, step } from './land.ts';

function profile(
  low: string,
  middle: string,
  high: string,
  throwMetres: number,
  repose: number,
  soilDepth: number,
  cover: number,
  sediment: number,
) {
  return { low, middle, high, throwMetres, repose, soilDepth, cover, sediment };
}

// Approximate displacement along the local fault in metres, stable rise/run for
// loose deposits, soil depth at a sheltered bench, plant cover, sediment colour.
export const biomes: Record<string, ReturnType<typeof profile>> = {
  briar: profile('Reed marsh', 'Thorn scrub', 'Shale barrens', 3.9, 0.62, 0.75, 0.97, 0x676042),
  tern: profile('Glacial outwash', 'Granite moraine', 'Ice divide', 7.4, 0.88, 0.34, 0.95, 0x829eab),
  rusk: profile('Ash basin', 'Buried lava field', 'Basalt mesa', 6.1, 0.71, 0.24, 0.8, 0x975835),
  mire: profile('Peat bog', 'Drowned woodland', 'Salt ridge', 2.1, 0.47, 0.96, 0.88, 0x514637),
  bastion: profile('Dry floodplain', 'Sandstone bench', 'Pinnacle field', 6.2, 0.66, 0.37, 0.91, 0xd8a56d),
  suture: profile('Violet wash', 'Splintered upland', 'Gneiss spine', 7.8, 0.89, 0.41, 1.14, 0x786175),
  kestrel: profile('Storm hollow', 'Wind-cut heath', 'Fulgurite ridge', 5.5, 0.78, 0.64, 0.9, 0x53677b),
  juniper: profile('Chalk fen', 'Old-growth grove', 'Chalk scar', 3.4, 0.56, 0.89, 1.16, 0x696548),
  nacre: profile('Tidal shelf', 'Coastal heath', 'Chalk headland', 4.9, 0.61, 0.58, 0.85, 0xc5b689),
  thorn: profile('Shard wash', 'Fracture field', 'Quartzite needles', 8.3, 0.94, 0.27, 1.02, 0x8e586f),
  parch: profile('Salt pan', 'Dust steppe', 'Eroded tableland', 2.7, 0.52, 0.46, 0.81, 0xdeab77),
  sylva: profile('Fern hollow', 'Canopy forest', 'Granite tors', 4.8, 0.83, 0.79, 1.25, 0x5d653b),
  cress: profile('Reed lagoon', 'Coastal woodland', 'Granite headland', 5.8, 0.78, 0.73, 1.17, 0x8d8a63),
  flint: profile('Thaw basin', 'Blue moraine', 'Scoured crag', 6.4, 0.82, 0.39, 0.82, 0x779baa),
  anvil: profile('Basalt floodplain', 'Slag terrace', 'Columnar escarpment', 7.3, 0.86, 0.22, 0.87, 0x985829),
  brindle: profile('Gravel fan', 'Banded foothills', 'Gneiss tor', 5.3, 0.81, 0.35, 1.02, 0xae8567),
  vitria: profile('Glass flats', 'Quartz garden', 'Faceted ridge', 5.1, 0.83, 0.54, 1.21, 0x87809e),
  marl: profile('Loam flats', 'Ochre scrub', 'Sandstone ledges', 2.9, 0.59, 0.87, 0.97, 0xa67c43),
  castor: profile('Storm wash', 'Basalt heath', 'Lightning scarp', 5.9, 0.75, 0.49, 0.81, 0x5b726b),
  calyx: profile('Red tidal pool', 'Salt scrub', 'Basalt stack', 5.4, 0.79, 0.58, 1, 0xa27561),
  orra: profile('Frost hollow', 'Silt tundra', 'Shale crest', 3.6, 0.58, 0.56, 1.19, 0x9298a7),
  spar: profile('Cinder trough', 'Riven foothills', 'Quartzite wall', 8.6, 0.98, 0.2, 0.73, 0x7e4031),
  cairn: profile('Gravel outwash', 'Lichen slope', 'Granite cirque', 6.8, 0.87, 0.52, 1.17, 0x888981),
  vigil: profile('Squall basin', 'Exposed moor', 'Chalk rampart', 3.5, 0.54, 0.78, 1.13, 0x767b9a),
  eidolon: profile('Silt basin', 'Fossil woodland', 'Tilted shale', 3.2, 0.57, 0.67, 0.93, 0xa77465),
  ember: profile('Burnt hollow', 'Charred scree', 'Granite dome', 4.7, 0.89, 0.32, 1.06, 0x675055),
  moth: profile('Chalk pan', 'Pale dunes', 'Chalk bluff', 4.3, 0.6, 0.38, 0.96, 0xd5bc91),
  chime: profile('Shard flats', 'Resonant shelf', 'Quartz spire', 7.1, 0.91, 0.36, 0.91, 0x716998),
  lark: profile('Moss hollow', 'River woodland', 'Gneiss crown', 4.2, 0.72, 0.83, 1.08, 0x576447),
  fallow: profile('Playa', 'Dry grassland', 'Sandstone mesa', 3.3, 0.58, 0.63, 1.22, 0xe1b974),
  farwatch: profile('Ice basin', 'Frozen lava field', 'Basalt icefall', 7.2, 0.85, 0.31, 0.75, 0x7296af),
};

/** Incident sunlight at the local growing season, before the time-of-day shader.
 * The normal faces the same solar bearing as the ground painter. */
export function habitatAt(op: Operation, k: number, y: number, dx: number, dz: number, roots: number, grain: number) {
  const p = biomes[op.province.id]!;
  const incline = dx * dx + dz * dz;
  const sun = cl((0.62 + 0.45 * dx + 0.71 * dz) / Math.sqrt(1 + incline));
  const debris = (op.detail?.deposit?.[k] ?? 0) / 100;
  const ledge = sm((incline - 0.12) * 2.2);
  const wet = cl(roots * (1.11 - 0.34 * sun) + (1 - sm(y / 6)) * 0.28 + debris * 0.14);
  const soil = cl(
    p.soilDepth * (0.66 + grain * 0.52) + 0.31 * wet + 0.35 * debris - 0.68 * ledge - 0.14 * sm((y - 68) / 80),
  );
  const fertile = cl((0.29 + 0.71 * soil) * (0.31 + 0.91 * wet) * (0.57 + 0.56 * sun) * (1 - 0.77 * ledge));
  const flora = Math.min(1.5, Math.max(0.3, p.cover * (0.64 + fertile + (0.16 * grain - 0.08))));
  const exposed = y + (14 * grain - 7) > 53 * histories[op.province.id]!.uplift || incline > 0.33;
  const name = exposed ? p.high : y < 10 || (wet > 0.55 && y < 37) ? p.low : p.middle;
  return { name, wet, soil, sun, fertile, flora };
}

export function terrainHabitat(op: Operation, x: number, z: number) {
  const { extent, count } = gridOf(op);
  const index = (v: number) => Math.max(0, Math.min(count - 1, Math.round((v + extent) / step)));
  const k = index(x) + count * index(z);
  const dx = (op.height(x + step, z) - op.height(x - step, z)) / (step * 2);
  const dz = (op.height(x, z + step) - op.height(x, z - step)) / (step * 2);
  return habitatAt(op, k, op.height(x, z), dx, dz, op.land.habitat?.(x, z) ?? 0.45, op.land.grain(x, z));
}
