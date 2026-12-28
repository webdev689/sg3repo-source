// The mission worker already made a complete survey. Send its arrays as one
// structured clone so a site in an itinerary, a tunnel station and a landmark
// entrance are still references into the same survey when the page receives it.
import { settle } from './cityPlace.ts';
import { planCity, type City } from './cityPlan.ts';
import { defaults, landform, landKey, type Shape } from './geography.ts';
import { planHold } from './holdPlan.ts';
import { sample, step } from './land.ts';
import type { Province } from './provinces.ts';
import { generateRegion, regionHeight, streetFloor, type Region } from './regions.ts';
import type { Detail } from './rockRelief.ts';
import type { SharedLand } from './watershed.ts';

type Survey = Pick<
  Region,
  | 'seed'
  | 'shape'
  | 'radius'
  | 'nodes'
  | 'roads'
  | 'sites'
  | 'itinerary'
  | 'trails'
  | 'heights'
  | 'lanes'
  | 'low'
  | 'high'
  | 'water'
  | 'reserved'
  | 'tunnel'
  | 'otherPasses'
  | 'outskirts'
  | 'missionSeed'
> & { landmarks: Omit<Region['landmarks'][number], 'city'>[]; detail: Detail };

export interface RegionCopy {
  readonly version: 1;
  readonly runoff: SharedLand;
  readonly survey: Survey;
  readonly city?: City;
}

/** No arrays are detached from the mission. The city plan is plain data, unlike
 * its frame and its queries. Leave those and the ground samplers in this thread. */
export function packRegion(region: Region): RegionCopy {
  const {
    seed,
    shape,
    radius,
    nodes,
    roads,
    sites,
    itinerary,
    trails,
    heights,
    lanes,
    low,
    high,
    water,
    reserved,
    tunnel,
    otherPasses,
    outskirts,
    missionSeed,
    detail,
    land,
  } = region;
  const runoff = land.runoff;
  if (!runoff || !detail) throw new Error('Missing terrain in a region survey');
  const city = region.landmarks.find((h) => h.city)?.city?.plan;
  const landmarks = city ? region.landmarks.map(({ city: _city, ...h }) => h) : region.landmarks;
  return {
    version: 1,
    runoff,
    survey: {
      seed,
      shape,
      radius,
      nodes,
      roads,
      sites,
      itinerary,
      trails,
      heights,
      lanes,
      low,
      high,
      water,
      reserved,
      tunnel,
      otherPasses,
      outskirts,
      landmarks,
      detail,
      ...(missionSeed === undefined ? {} : { missionSeed }),
    },
    ...(city ? { city } : {}),
  };
}

/** A landing can have an open-country city or a hold using the same underlying
 * rock. Reuse only the watershed if the walled plans differ. */
function matches(copy: RegionCopy, seed: number, shape: Shape, radius: number, town?: typeof planCity) {
  const { survey, city } = copy;
  if (copy.version !== 1 || survey?.seed !== seed || survey.shape !== shape || survey.radius !== radius) return false;
  const size = ((2 * radius) / step + 1) ** 2;
  if (
    !(survey.heights instanceof Float32Array) ||
    survey.heights.length !== size ||
    !(survey.lanes instanceof Float32Array) ||
    survey.lanes.length !== size ||
    !(survey.reserved instanceof Uint8Array) ||
    survey.reserved.length !== size ||
    !(survey.detail?.lift instanceof Int8Array) ||
    survey.detail.lift.length !== size ||
    !(survey.detail.grain instanceof Uint8Array) ||
    survey.detail.grain.length !== size ||
    !(survey.detail.deposit instanceof Int8Array) ||
    survey.detail.deposit.length !== size
  )
    return false;
  if (
    !survey.roads?.length ||
    !survey.nodes?.length ||
    !survey.landmarks?.length ||
    survey.sites?.length !== 6 ||
    survey.itinerary?.length !== 4 ||
    !Array.isArray(survey.trails) ||
    !Array.isArray(survey.tunnel) ||
    !Array.isArray(survey.otherPasses) ||
    !survey.otherPasses.every((pass) => Array.isArray(pass) && pass.length >= 13) ||
    !Array.isArray(survey.outskirts)
  )
    return false;
  if (shape !== 'Fallen city') return !city;
  if (!city || city.seed !== survey.landmarks.find((h) => h.kind === 'city')?.seed) return false;
  if (town && town !== planCity && town !== planHold) return false;
  return !!city.keep === (town === planHold);
}

export function readRegion(
  province: Province,
  seed: number,
  shape: Shape = defaults[province.terrain],
  radius: 1024 | 1472 = 1024,
  town?: typeof planCity,
  copy?: RegionCopy,
): Region {
  const water = copy?.runoff;
  const length = ((2 * (radius + 64)) / step + 1) ** 2;
  if (
    !copy ||
    water?.key !== landKey(province, seed, shape, radius) ||
    !(water.bed instanceof Float32Array) ||
    water.bed.length !== length ||
    !(water.soil instanceof Float32Array) ||
    water.soil.length !== length ||
    !(water.flow instanceof Uint16Array) ||
    water.flow.length !== length ||
    !(water.catchment instanceof Uint8Array) ||
    water.catchment.length !== length
  )
    return generateRegion(province, seed, shape, radius, town);
  if (!matches(copy, seed, shape, radius, town)) return generateRegion(province, seed, shape, radius, town, water);

  const { survey, city } = copy;
  const { land, raw } = landform(province, seed, shape, radius, water);
  const site = survey.landmarks.find((h) => h.kind === 'city');
  const place = city && site ? settle(site, site.angle, site.seed, radius > 1024 ? 1.22 : 1, () => city) : undefined;
  const landmarks = place ? survey.landmarks.map((h) => (h === site ? { ...h, city: place } : h)) : survey.landmarks;
  const count = (2 * radius) / step + 1;
  const floor = streetFloor((x, z) => sample(survey.heights, x, z, count), place);
  const height = regionHeight(radius, survey.detail, floor, raw);
  return {
    ...survey,
    province,
    land,
    raw,
    landmarks,
    roadDistance: (x, z) => sample(survey.lanes, x, z, count),
    height,
    bed: streetFloor(height, place, true),
  };
}
