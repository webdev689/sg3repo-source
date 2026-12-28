// Bake the final survey's visual colours once, after grading and before any ground tile is built.
import { cl, mix, sm } from '../field/kit.ts';
import { biomes, habitatAt } from './biomes.ts';
import { hash } from './facades.ts';
import { gridOf, step, type XZ } from './land.ts';
import { band, grainBand } from './terrainBands.ts';
import { surveyOffset } from './watershed.ts';
import { gapTo, type Region } from './regions.ts';
import { zones, tint } from './districts.ts';
import { drain } from './drainage.ts';
import { fabric } from './rockRelief.ts';
import type { Bedding } from './geology.ts';
import { cast, type Terrain } from './provinces.ts';

const blend = (a: number, b: number, t: number, shade: number) =>
  Math.max(0, Math.min(255, Math.round(mix(a & 255, b & 255, t) * shade)));
export function tone(a: number, b: number, t: number, shade = 1) {
  return (blend(a >> 16, b >> 16, t, shade) << 16) | (blend(a >> 8, b >> 8, t, shade) << 8) | blend(a, b, t, shade);
}
/** What the planets of a terrain share, under the colours of their own land: worn earth, a foot trail, the shore, the
 *  gravel beside a road, and the beds a cliff shows where they are not its cap rock. */
export const earth: Record<Terrain, { bare: number; trail: number; shore: number; berm: number; bed?: number }> = {
  spore: { bare: 0x68594a, trail: 0x916649, shore: 0x655342, berm: 0x716047 },
  ocean: { bare: 0x68594a, trail: 0x916649, shore: 0x655342, berm: 0x716047 },
  frost: { bare: 0x7d8486, trail: 0x8396a0, shore: 0x728995, berm: 0x8b8985, bed: 0x8ba5c0 },
  desert: { bare: 0x9a6f48, trail: 0x916649, shore: 0x655342, berm: 0xb17c4d, bed: 0xe3a262 },
  cinder: { bare: 0x68594a, trail: 0x916649, shore: 0x492523, berm: 0x4a3932, bed: 0x934728 },
  crystal: { bare: 0x68594a, trail: 0x916649, shore: 0x655342, berm: 0x716047 },
  storm: { bare: 0x4f5361, trail: 0x6a6c7c, shore: 0x4b5268, berm: 0x5b5f6d },
};
/** Where the ground is trodden or built on, sample by sample: nothing loose lies or grows there. */
export function worn(op: Region) {
  const { count, extent } = gridOf(op),
    wear = op.reserved.slice();
  for (const line of op.trails)
    for (const v of line) wear[Math.round((v.x + extent) / step) + count * Math.round((v.z + extent) / step)] = 1;
  return wear;
}

// What is carried downhill, from peat in a wet forest to wind-scoured salt in a dry wash.
// The same per-planet shifts as the beds and the shore keep two worlds of one climate distinct.
const sediment: Record<Terrain, number> = {
  spore: 0x354339,
  ocean: 0x465347,
  frost: 0xe0edf1,
  desert: 0xe2c18c,
  cinder: 0x897970,
  crystal: 0xa2647e,
  storm: 0x353e55,
};

// Colour of a newly broken edge and the relative contrast of bedding planes in its parent rock.
const mineral: Record<Bedding['rock'], readonly [colour: number, contrast: number]> = {
  granite: [0xb7ac9b, 0.48],
  shale: [0x5b6567, 1.22],
  chalk: [0xe2d8b8, 0.86],
  basalt: [0x353840, 0.74],
  sandstone: [0xd49159, 1.26],
  quartzite: [0xb69db0, 0.83],
  gneiss: [0x968d9e, 1.16],
};

/** The same outcrop crosses the last detailed tile and the foot of the distant mountains. */
export function strataOf({ province: p, land: { bedding } }: Pick<Region, 'province' | 'land'>) {
  const [fresh, contrast]: readonly [number, number] = bedding ? mineral[bedding.rock] : [p.land[4], 1];
  const stone = tone(p.land[3], fresh, 0.19),
    cap = tone(p.land[4], fresh, 0.22);
  return { fresh, contrast, stone, cap };
}

export function paintField(op: Region) {
  const { count, extent } = gridOf(op);
  const { heights: h, land, province: p } = op;
  const albedo = new Uint32Array(h.length),
    puddle = new Uint8Array(h.length);
  // Habitat describes the valley before grading. The visible sediment also follows the road cuts and fills.
  // Drain the finished grade once, consuming each catchment in place to leave the existing packed colour.
  const runoff = new Float32Array(albedo.buffer);
  const { survey, bedding } = land;
  const grainOfRock = fabric(p, op.seed),
    home = biomes[p.id]!;
  drain(h, count, runoff, survey);
  const wear = worn(op);
  const mask = zones(op);
  const yards: Parameters<typeof gapTo>[0][] = [...op.landmarks.filter((h) => h.kind !== 'platform'), ...op.outskirts];
  const farm = op.landmarks.find((h) => h.kind === 'village');
  // How far feet and wheels have worn the ground: whole inside a yard, and gone in tongues a few metres past it.
  const row: typeof yards = [];
  const usedAt = (x: number, z: number) => {
    let most = 0;
    for (const h of row) {
      if (Math.abs(h.x - x) > h.radius + 30) continue;
      const gap = gapTo(h, x, z);
      if (gap < 30) most = Math.max(most, 1 - sm((gap + 5 - 34 * (land.n(x, z, 27, 611) - 0.34)) / 15));
    }
    return most;
  };
  // A city's ground, a farm's and a scar's are the same on every planet.
  const cover = tint.map((colour, zone) => (zone > 3 && zone < 7 ? colour : cast(p, colour))),
    { bed } = earth[p.terrain],
    [bare, trail, coast, berm] = (['bare', 'trail', 'shore', 'berm'] as const).map((part) =>
      cast(p, earth[p.terrain][part]),
    ) as [number, number, number, number];
  const { fresh, contrast, stone, cap } = strataOf(op);
  const shore = land.formation === 'Lava branches' ? earth.cinder.shore : coast,
    beds = tone(bed === undefined ? p.land[4] : cast(p, bed), fresh, 0.27),
    thicket = cast(p, 0x30483b),
    silt = cast(p, sediment[p.terrain]),
    scree = tone(stone, bare, 0.42);
  // Project the same dip as the fine cliff shader. Group beds for colour so a broad band spans
  // several survey samples even where the mountain face turns steeply away from the eye.
  const dipX = bedding ? -bedding.z * bedding.dip : 0.051,
    dipZ = bedding ? bedding.x * bedding.dip : -0.036,
    layers = (Math.PI * 2) / Math.max(30, (bedding?.spacing ?? 5) * 8),
    retention = bedding?.moisture ?? 0.6;
  const grainRow = grainBand(land.n, count),
    country = band(land.n, count, 94, 392);
  const ray: number[] = [],
    inverse: number[] = [],
    reach: number[] = [];
  for (let k = 2; k <= 42; k += k < 9 ? 2 : 4) {
    ray.push(k * count + Math.round(k * 0.56));
    inverse.push(1 / ((k + 1) * step));
    reach.push(k);
  }
  for (let j = 0; j < count; j++) {
    const z = j * step - extent,
      grains = grainRow(z),
      broad = country(z),
      offset = survey ? surveyOffset(survey, count, j) : 0;
    let samples = 0;
    // Test dirt only against yards that intersect this row. The city radius encloses all its corners.
    row.length = 0;
    for (const yard of yards) if (Math.abs(yard.z - z) <= yard.radius + 30) row.push(yard);
    for (let i = 0; i < count; i++) {
      const idx = i + j * count,
        x = i * step - extent,
        y = h[idx]!;
      const west = h[idx - (i ? 1 : 0)]!,
        east = h[idx + (i < count - 1 ? 1 : 0)]!,
        north = h[idx - (j ? count : 0)]!,
        south = h[idx + (j < count - 1 ? count : 0)]!;
      const dx = (east - west) / (step * 2),
        dz = (south - north) / (step * 2);
      const tilt = Math.sqrt(dx * dx + dz * dz),
        grain = grains[i]!;
      const g = broad[i]!,
        roots = survey ? survey.soil[idx + offset]! : (land.habitat?.(x, z) ?? 0.45),
        field = mix(g, grain, 0.38),
        level = (y + field * 30) / 95;
      let colour = tone(
        p.land[1],
        p.land[2],
        p.terrain === 'frost' ? sm((level - 0.31) * 3) : sm((field - 0.12) * 1.26 + level * 0.23),
      );
      // Skip a full blend on dry upland, as well as zero-weight thicket and cliff layers.
      const upland = (y + 4 * grain - 1) / 10;
      if (upland < 1) colour = tone(p.land[0], colour, sm(upland));
      if (p.climate === 'rain') {
        if (g + roots > 0.86) colour = tone(colour, thicket, sm((g + roots - 0.86) * 1.9) * 0.68);
      } else if (roots > 0.26) colour = tone(colour, p.land[0], sm((roots - 0.26) * 2) * 0.38);
      const cut = sm((tilt - 0.28 + grain * 0.14 + 0.075 * (retention * 0.55 - roots)) * 1.8);
      const rise = y + x * dipX + z * dipZ + 16 * g + 6 * grain;
      const shelf = cut ? Math.sin(rise * (layers * 2.32) + g) : 0;
      if (cut) colour = tone(colour, tone(stone, cap, 0.18 + shelf * 0.12 * contrast + g * 0.17), cut);
      if (y > 75) colour = tone(colour, p.land[4], sm((y - 75) / 83) * (0.8 - cut * 0.63));
      if (y > 0 && !wear[idx]) {
        const habitat = habitatAt(op, idx, y, dx, dz, roots, grain);
        const depth = (op.detail?.deposit?.[idx] ?? 0) / 100;
        const peat = p.climate === 'rain' ? sm((habitat.wet - 0.46) * 2.6) * (1 - 0.62 * habitat.sun) : 0;
        // Moss establishes on the damp, shaded side of exposed beds. On dry,
        // bare faces the fresh scar shows through a trail of fallen material.
        const moss = peat * sm((grain - 0.15) * 2.6) * (1 - 0.6 * cut);
        const faded = sm((0.55 - habitat.soil) * 2 + 0.43 * habitat.sun);
        const stain = sm((habitat.wet + grain - 0.77) * 1.43);
        const weathering = cl(0.29 * faded + 0.5 * sm(Math.abs(depth) * 3.4) + stain * 0.12);
        colour = tone(colour, depth < 0 ? beds : home.sediment, weathering, 1 - 0.1 * stain - 0.08 * peat);
        if (moss > 0) colour = tone(colour, thicket, 0.59 * moss);
      }
      const zone = mask[idx]!;
      const worn = usedAt(x, z),
        verge = op.lanes[idx]!;
      // The same hollow catches sediment where the grade eases and exposes broken stone on its steep sides.
      // Sample the bend of the land at 4 and 16 m. A flat hillside has zero curvature however steep it is.
      let relief = 1;
      if (y > 0 && !wear[idx] && zone !== 4 && verge > 9 && i >= 4 && j >= 4 && i + 4 < count && j + 4 < count) {
        const local = (west + east + north + south) * 0.25 - y,
          wide = (h[idx - 4]! + h[idx + 4]! + h[idx - count * 4]! + h[idx + count * 4]!) * 0.25 - y;
        const bend = local * 0.66 + wide * 0.13,
          hollow = sm(bend),
          crest = sm(-bend),
          natural = sm((verge - 9) / 10) * (1 - worn) * sm(y / 5);
        const area = runoff[idx]!,
          flow = cl((area - 5) / (area + 24)),
          gather = flow * (0.38 + 0.62 * hollow),
          settled = natural * gather * (1 - sm((tilt - 0.05) * 2.8)),
          talus = natural * hollow * sm((tilt - 0.13) * 4) * (1 - cut);
        // Potential for standing water, blown snow or dust at the actual corner. Climate decides what settles.
        const basin = cl(0.54 * flow + 0.75 * hollow + 0.37 * roots + 0.2 * grain - 0.45 * crest);
        puddle[idx] = Math.round(255 * natural * sm((0.44 - tilt) * 2.6) * basin);
        if (settled) colour = tone(colour, silt, settled * 0.82);
        if (talus) colour = tone(colour, scree, talus * 0.46);
        // Long-lived water darkens the soil below the scarp even between weather fronts.
        const damp = roots * retention * (1 - cut);
        relief += natural * (0.1 * crest - 0.14 * hollow - 0.075 * gather * cut - 0.11 * damp);
      }
      if (zone && zone !== 6)
        colour = tone(
          colour,
          cover[zone]!,
          (zone === 5 ? 0.62 : zone === 4 ? 0.76 : zone === 2 ? 0.5 : zone === 8 ? 0.79 : 0.38) * (1 - 0.5 * cut),
        );
      if (zone === 4 && farm) colour = cropped(farm, x, z, colour);
      if (worn) colour = tone(colour, bare, 0.65 * worn);
      if (wear[idx] === 1 || wear[idx] === 3) colour = tone(colour, trail, 0.46);
      // Bedding follows a gently folded plane through the slopes. Use wide layers on
      // very steep ground so each band spans several four-metre samples.
      if (cut > 0) {
        const era = (op.detail?.grain[idx] ?? 128) / 255;
        const wave = grainOfRock.planes(x, y, z, era - 0.5);
        const course = 0.5 + 0.5 * Math.sin(layers * rise + 0.88 * Math.sin(rise * 0.05) + wave * 2.4);
        const exposed = sm((course - 0.38) * 2.1) * sm((grain - 0.205) * 2.65);
        const seam = sm((0.26 - course) * 4);
        const bands = cut * contrast;
        colour = tone(colour, beds, bands * exposed * (p.terrain === 'desert' ? 0.4 : 0.28), 1 - bands * 0.19 * seam);
      }
      const trace = land.runoff?.flow[idx + offset] ?? 0;
      if (trace && y > 0 && verge > 12 && !op.reserved[idx]) {
        const erosion = sm(((trace >>> 8) - 9) / 39),
          sediment = ((trace >>> 4) & 15) / 15;
        colour = tone(colour, shore, 0.48 * sediment + 0.24 * erosion, 1 - 0.2 * erosion);
      }
      if (zone !== 6 && y < 6) {
        const bank = sm((4.8 + 4.5 * (grain - 0.5) - y) * 0.38);
        colour = tone(colour, shore, 0.55 * bank, 1 - 0.23 * bank);
      }
      // Dust and disturbed earth continue past the shoulder in irregular patches,
      // tapering to the local soil before the trees and undergrowth close in.
      if (verge < 20 && zone !== 6 && y > 1) {
        const blend = sm((14.5 + 8 * (grain - 0.5) - verge) * 0.14) * (1 - cut);
        colour = tone(colour, berm, 0.53 * blend);
      }
      // Sweep back towards the local solar bearing. Narrow crevices stay in shade.
      let occlusion = 0;
      while (samples < ray.length && j >= reach[samples]! && i >= reach[samples]! * 0.56) samples++;
      for (let k = 0; k < samples; k++) occlusion = Math.max(occlusion, (h[idx - ray[k]!]! - y) * inverse[k]! - 0.26);
      const lambert = (0.54 * dx + 0.88 * dz + 0.4) / Math.sqrt(1 + tilt * tilt);
      const factor =
        (0.82 + 0.34 * lambert + 0.22 * (grain - 0.5) + cut * 0.043 * shelf) * (1 - 0.27 * cl(occlusion * 2.2));
      albedo[idx] = tone(colour, colour, 0, factor * relief);
    }
  }
  return { albedo, wear, mask, puddle };
}

// The land round a town is let in strips. Each has its own crop, and a dark balk of grass divides it from the next.
const crops = [0xb0985a, 0x8f9046, 0x6f5a3c, 0xa88a44, 0x76823f, 0x7d6a48] as const;
function cropped(farm: XZ & { angle: number; seed: number }, x: number, z: number, under: number): number {
  const c = Math.cos(farm.angle),
    s = Math.sin(farm.angle);
  const u = (x - farm.x) * c + (z - farm.z) * s,
    v = (z - farm.z) * c - (x - farm.x) * s;
  const row = Math.floor(v / 44),
    along = u / (52 + 22 * hash(farm.seed, row)) + 5 * hash(farm.seed, row, 1),
    plot = Math.floor(along);
  const edge = Math.min(v / 44 - row, 1 - v / 44 + row) * 44,
    side = Math.min(along - plot, 1 - along + plot) * 60;
  const crop = tone(under, crops[Math.floor(hash(farm.seed, row, 2, plot) * crops.length)]!, 0.78);
  return tone(crop, 0x47542f, 0.72 * (1 - sm(Math.min(edge, side) / 5.5)));
}
