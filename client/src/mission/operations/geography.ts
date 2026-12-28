import { watershed, type SharedLand } from './watershed.ts';
import { histories } from './geology.ts';
import { outcrop } from './bedrock.ts';
import { network } from './network.ts';
import { landscape, random } from './land.ts';
import type { Province, Terrain } from './provinces.ts';
import { settle } from './cityPlace.ts';
import type { planCity } from './cityPlan.ts';

export const formations = [
  'Timberline',
  'Switchbacks',
  'Archipelago',
  'Rift canyon',
  'Impact basin',
  'Sea cliffs',
  'Lava branches',
  'Fallen city',
] as const;
export type Shape = (typeof formations)[number];
export const defaults: Record<Terrain, Shape> = {
  spore: 'Timberline',
  frost: 'Switchbacks',
  cinder: 'Lava branches',
  ocean: 'Archipelago',
  desert: 'Impact basin',
  crystal: 'Fallen city',
  storm: 'Sea cliffs',
};
export const setting: Record<Shape, string> = {
  'Timberline':
    'Follow the logging roads from the tree line to the old farms. Branch tracks enter the forest where the pavement runs out.',
  'Switchbacks': 'A covered pass shelters the road. Use the high shoulders of the range to look down into the valley.',
  'Archipelago':
    'A drowned range breaks the surface in scattered islands. Look out across the channels for the offshore loading station.',
  'Rift canyon': 'A ravine winds through layered rock. The high crossings link two shelves above the canyon floor.',
  'Impact basin': 'A fractured rim overlooks a broad bowl. Look for gaps in the rim where the rock has given way.',
  'Sea cliffs':
    'A broken shelf separates the coastal road from the water. Look seaward for a loading platform beyond the headlands.',
  'Lava branches': 'Hot fissures divide the field into basalt shelves. Follow the hard crust upstream to the fork.',
  'Fallen city':
    'A walled city, empty and still standing. Red growth spreads from the scar it tore through the blocks.',
};

// Keep the gate roads clear of the survey edge. Compare the elevations of the corners,
// the middle and the approaches before levelling the best site for the original plan.
function citySite(raw: ReturnType<typeof watershed>, seed: number, radius: number, town?: typeof planCity) {
  const r = random(seed ^ 0x274fa752);
  const scale = radius > 1024 ? 1.22 : 1;
  let best = Infinity,
    parcel: { x: number; y: number; z: number; angle: number } | undefined;
  for (let i = 0; i < 48; i++) {
    const x = (r() - 0.5) * 130,
      z = (r() - 0.5) * 130;
    const angle = Math.floor(r() * 4) * Math.PI * 0.5 + (r() - 0.5) * 0.26;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    let sum = 0,
      squares = 0,
      moisture = 0;
    for (let j = -2; j <= 2; j++)
      for (let k = -2; k <= 2; k++) {
        const a = x + scale * (j * c * 126 - k * s * 114),
          b = z + scale * (k * c * 114 + j * s * 126);
        const h = raw(a, b);
        sum += h;
        squares += h * h;
        moisture += raw.habitat(a, b);
      }
    const y = Math.max(16, sum / 25);
    const cost = squares - 2 * sum * y + 25 * y * y + 3 * moisture;
    if (cost < best) {
      best = cost;
      parcel = { x, y, z, angle };
    }
  }
  return settle(parcel!, parcel!.angle, seed + 90437, scale, town);
}

export function landKey(province: Province, seed: number, shape: Shape, radius: number) {
  return [province.id, seed, shape, radius].join('/');
}

/** The original ground and its queries, usable on either side of the worker boundary. */
export function landform(province: Province, seed: number, shape: Shape, radius: number, saved?: SharedLand) {
  const base = landscape(seed),
    scale = radius / 1024;
  const bedrock = outcrop(province, seed, shape, scale, base.n);
  const raw = watershed(
    bedrock,
    radius,
    province.terrain,
    histories[province.id],
    landKey(province, seed, shape, radius),
    saved,
  );
  const habitat = raw.habitat;
  return {
    land: { ...base, formation: shape, habitat, runoff: raw.data, survey: raw.survey, bedding: bedrock.bedding },
    raw,
    habitat,
    scale,
  };
}

export function geography(
  province: Province,
  seed: number,
  shape: Shape,
  radius: number,
  town?: typeof planCity,
  saved?: SharedLand,
) {
  const ground = landform(province, seed, shape, radius, saved);
  const place = shape === 'Fallen city' ? citySite(ground.raw, seed, radius, town) : undefined;
  const roads = network(ground.raw, ground.habitat, shape, seed, radius, place);
  return { ...ground, ...roads, place };
}
