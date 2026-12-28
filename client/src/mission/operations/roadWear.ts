import { rutProfiles, surfacePass } from '../render/roadFilm.ts';
// The road atlas is built with the same field canvases and UV calls as the relay apron.
// One painting per world and material is shared by all its roads. The seeded alignment,
// broken shoulders, verge growth and scree are individual to each stretch.
import { rgba, sm } from '../field/kit.ts';
import type { Picture } from '../render/g.ts';
import { tone, earth } from './ecology.ts';
import { noise, random } from './land.ts';
import { band } from './terrainBands.ts';
import type { Operation, Road } from './layout.ts';
import { isHighway } from './highways.ts';
import { cast, type Province } from './provinces.ts';

export type RoadStyle = 'Freight' | 'Broken asphalt' | 'Gravel' | 'Twin track' | 'Causeway' | 'Highway';
const spurs: RoadStyle[] = ['Gravel', 'Twin track', 'Broken asphalt', 'Gravel', 'Twin track', 'Gravel'];
const trunk: RoadStyle[] = ['Freight', 'Broken asphalt', 'Gravel', 'Freight'];

/** A change of mission or travel direction cannot resurface a link. Count spurs independently
 * of the freight route, so a network with six service links always carries all three surfaces. */
export function roadStyle(op: Operation, road: Road, index: number): RoadStyle {
  if (road.line.some((p) => p.bridge)) return 'Causeway';
  if (isHighway(op, road)) return 'Highway';
  let rank = 0;
  for (let i = 0; i < index; i++) {
    const earlier = op.roads[i]!;
    if (earlier.minor === road.minor && !earlier.line.some((p) => p.bridge)) rank++;
  }
  const table = road.minor ? spurs : trunk;
  const shift = Math.imul(op.seed ^ op.province.land[2], 0x1f123bb5) >>> 0;
  return table[(rank + shift) % table.length]!;
}

export const stripWidth = 128,
  stripHeight = 2048;
/** The surfaces of the last two planets, 1 MB each, the later planet last. */
const atlasKey = (world: Province) => world.id + (surfacePass ? '/film' : '');
const atlas = new Map<string, Map<RoadStyle, Picture>>();

/** Paints one of the surfaces a region's roads need and nothing has asked for yet, some 0.1 s of work, and says
 *  whether there was one. */
export function paintAhead(op: Operation) {
  const needs: RoadStyle[] = op.roads.flatMap((road, i) => (road.street ? [] : [roadStyle(op, road, i)]));
  // A causeway on the highway still has broad asphalt approaches at both ends.
  if (op.roads.some((road) => isHighway(op, road))) needs.push('Highway');
  // Gravel edges every road but a track.
  const style = [...needs, 'Gravel' as const].find((kind) => !atlas.get(atlasKey(op.province))?.has(kind));
  if (style) roadPainting(op.province, style);
  return !!style;
}

/** A 128 m strip. The two 12 m aprons share the same crushed aggregate across material changes. */
export function roadPainting(world: Province, style: RoadStyle) {
  const sheets = atlas.get(atlasKey(world)) ?? new Map<RoadStyle, Picture>(),
    known = sheets.get(style);
  atlas.delete(atlasKey(world));
  atlas.set(atlasKey(world), sheets);
  if (atlas.size > 2) atlas.delete(atlas.keys().next().value!);
  if (known) return known;
  const sheet = rgba(stripWidth, stripHeight),
    ctx = sheet.getContext('2d')!;
  const pixels = ctx.createImageData(stripWidth, stripHeight);
  paintStrip(world, style, pixels.data);
  ctx.putImageData(pixels, 0, 0);
  if (surfacePass) {
    // Distances from centreline in fractions of the half-width, matching the paint below.
    const profile =
      style === 'Twin track'
        ? ([3, 0.39, 0.39] as const)
        : style === 'Gravel'
          ? ([3, 0.34, 0.34] as const)
          : style === 'Highway'
            ? ([2, 14 / 64, 34 / 64] as const)
            : ([2, 0.25, 0.75] as const);
    rutProfiles.set(sheet, profile);
  }
  sheets.set(style, sheet);
  return sheet;
}

export function paintStrip(world: Province, style: RoadStyle, pixels: Uint8ClampedArray) {
  const mud = style === 'Twin track',
    gravel = style === 'Gravel',
    worn = style === 'Broken asphalt';
  const loose = gravel || mud,
    deck = style === 'Causeway',
    highway = style === 'Highway';
  const wet = world.climate === 'rain' || world.climate === 'gale',
    ice = world.climate === 'snow';
  const seed = (world.land[2] ^ world.land[0]) + style.length * 831;
  const rand = random(seed),
    field = noise(seed + 779);
  // The same lattice as the point samples, now evaluated once per row of paving.
  const subgrade = band(field, stripWidth, 28, 1, 1, 0);
  const chips = band(field, stripWidth, 6, 2, 1, 0);
  const rivulets = band(field, stripWidth, 9, 131, 1, 0);
  const loam = tone(world.land[0], cast(world, earth[world.terrain].bare), 0.6, wet ? 0.88 : 1);
  // Wheels press the same earth darker. Only rain turns it to mud.
  const packed = wet && mud ? 0x251f1b : mud ? tone(loam, 0x242327, 0.66) : 0x242327;
  const stone = tone(world.land[4], 0xa19886, 0.54);
  const bed = mud
    ? loam
    : gravel
      ? tone(loam, stone, 0.58)
      : worn
        ? 0x575653
        : deck
          ? 0x535453
          : highway
            ? 0x414447
            : 0x454648;
  const shoulder = ice ? cast(world, 0x9aafb8) : tone(loam, stone, gravel ? 0.3 : 0.1);
  // Paint traffic lines, rain-filled holes and repair edges into the substrate.
  // A separate sloped quad over a warped road panel can cut through the opposite
  // triangle of the panel, even if each of its vertices clears the ground.
  const faults = random(seed ^ 0x1fa52);
  const damage = Array.from({ length: 32 }, (_, i) => {
    const side = faults() < 0.5 ? -1 : 1;
    const type = faults();
    const repair = type < (worn ? 0.23 : 0.08);
    const radius = repair ? 11 + faults() * 11 : 4 + faults() * 7;
    return {
      active: !loose && !deck && type < (worn ? 0.74 : 0.135),
      repair,
      radius,
      x: side * (repair ? 22 + faults() * 12 : 14 + faults() * 26),
      y: i * 64 + 28 + faults() * 8,
      stretch: repair ? 18 + faults() * 10 : radius * (0.9 + faults() * 0.59),
      palette: faults(),
      tilt: (faults() - 0.5) * 0.28,
    };
  });
  const ink = (x: number, y: number, c: number) => {
    if (x < 0 || x >= stripWidth || y < 0 || y >= stripHeight) return;
    const k = (Math.floor(x) + Math.floor(y) * stripWidth) * 4;
    pixels[k] = c >> 16;
    pixels[k + 1] = (c >> 8) & 255;
    pixels[k + 2] = c & 255;
    pixels[k + 3] = 255;
  };
  for (let y = 0; y < stripHeight; y++) {
    const substrate = subgrade(y),
      flecks = chips(y),
      runoff = rivulets(y * 0.42);
    const flaw = damage[Math.floor(y / 64)]!;
    const emergence = sm((Math.min(y, stripHeight - 1 - y) - 36) / 149);
    const wear = field(y, 0, 94, 309);
    const meander = (field(y, 0, 61, 6) - 0.5) * (mud ? 17 : gravel ? 10 : 3);
    const spread = field(y, 0, 23, 5);
    const rutCentre = mud ? 24 + spread * 2 : gravel ? 20 + spread * 3 : 16;
    const trough = field(y, 0, 67, 11);
    const split = field(y, 0, 18, 29);
    for (let x = 0; x < stripWidth; x++) {
      const u = x - 63.5;
      const hard = substrate[x]!,
        fine = flecks[x]!,
        grain = rand() - 0.5;
      const wash = runoff[x]!;
      const chip = (fine - 0.5) * 0.64 + (hard - 0.5) * 0.36 + grain * 0.18;
      const drift = u - meander + chip * (mud ? 6 : 2);
      // Keep wheel tracks inside the highway's painted margins, clear of its breakdown strip.
      const centre = highway ? (Math.abs(drift) < 24 ? 14 : 34) : loose || Math.abs(drift) < 32 ? rutCentre : 48;
      const track = Math.abs(Math.abs(drift) - centre);
      const rim = sm(
        (Math.abs(u) - (mud ? 36 : gravel ? 45 : worn ? 51 : 61) + chip * (worn ? 49 : loose ? 29 : 12)) /
          (loose ? 22 : 7),
      );
      const pressed = sm(((mud ? 10 : gravel ? 8 : 6) - track + chip * 4) / (loose ? 6 : 5));
      let colour = bed;
      if (mud) {
        const median = sm((18 - Math.abs(drift) + chip * 18) / 13);
        colour = tone(colour, world.land[1], median * (0.19 + 0.54 * hard));
      }
      if (worn && hard + chip > 0.91) colour = tone(colour, 0x8d7d65, 0.49);
      if (deck && y % 64 < 2) colour = y % 64 === 0 ? 0x242b2e : 0x82817a;
      if (loose && wash + chip > 0.91) colour = tone(colour, stone, 0.38);
      colour = tone(colour, shoulder, rim * (deck ? 0.14 : 0.77));
      const factor = 0.89 + 0.2 * hard + (fine - 0.5) * 0.14 + grain * (loose ? 0.29 : 0.16) + (wash - 0.5) * 0.16;
      const scar = pressed * (mud ? 0.72 : gravel ? 0.38 : worn ? 0.19 : 0.16);
      colour = tone(colour, packed, scar, factor);
      // Aggregate piles against the outside of the compressed tyre path. The broken edge catches silt.
      if (!deck) {
        const lip = sm(1 - Math.abs(track - (loose ? 8 : 5) - chip * 2) * 0.35);
        const grit = sm((fine + 0.44 * grain - 0.49) * 3);
        const eroded = sm((wash + chip * 0.56 - 0.56) * 3.4) * rim;
        if (lip > 0) colour = tone(colour, stone, lip * grit * (loose ? 0.38 : 0.19));
        if (eroded > 0) colour = tone(colour, loam, eroded * 0.63, 1 - eroded * 0.22);
        if (!loose && pressed > 0.31) colour = tone(colour, 0x26272b, pressed * (0.09 + 0.19 * wash));
      }
      if (loose && track < 8 && track > 6) colour = tone(colour, stone, pressed * 0.52);
      if (loose && pressed > 0.48) {
        const tread = Math.floor(y + Math.abs(drift) * 0.66) % 9;
        if (tread <= 1) colour = tone(colour, 0x181d1e, wet && mud ? 0.39 : 0.15);
        if (tread === 2) colour = tone(colour, stone, mud ? 0.17 : 0.06);
        if (mud && track < 5 && trough > 0.6) colour = tone(colour, 0x251c13, 0.33);
      }
      if (!loose) {
        const offset = Math.abs(u);
        const damageAt = x < 64 ? split : trough;
        const weathering = 0.28 * wear + 0.44 * hard + 0.28 * damageAt + grain * 0.15;
        // Chip the paint before cutting through it with repairs and cracks.
        const stripe = highway ? offset >= 47 && offset < 49 : offset >= 55 && offset < 58;
        if (highway && offset > 49) {
          const grit = sm((offset - 49 + chip * 6) / 15);
          colour = tone(colour, stone, (0.14 + 0.23 * wash) * grit);
        }
        // A single cool grey broken divider identifies the through route. Leave the
        // local roads unlined down the middle and blend every marking out at joins.
        const divider = highway && offset < 1 && (y + 12) % 144 < 48;
        if ((stripe || divider) && weathering > (worn ? 0.59 : 0.29)) {
          const strength = worn ? 0.58 : highway ? 0.75 : 0.62;
          colour = tone(colour, 0xd6d8d4, sm((weathering - (worn ? 0.56 : 0.24)) * 4.4) * strength);
        }
        if (deck) {
          // Bolted expansion joint across the deck.
          const along = y % 256;
          if (along < 5) colour = along === 0 ? 0x8c8d84 : along === 4 ? 0x575a57 : 0x22272b;
          if (offset > 35 && along >= 6 && along < 9 && x % 8 < 2) colour = 0x272621;
        }
        if (flaw.active) {
          const dz = y - flaw.y;
          const ax = Math.abs(u - flaw.x + flaw.tilt * dz) / flaw.radius,
            az = Math.abs(dz) / flaw.stretch;
          const fraction = flaw.repair ? Math.max(ax, az) + chip * 0.1 : Math.hypot(ax, az) + chip * 0.45;
          if (fraction < 1) {
            const lip = fraction > (flaw.repair ? 0.9 : 0.81);
            if (flaw.repair) {
              colour = lip ? 0x29282a : tone(0x333337, 0x49494b, flaw.palette, 0.91 + 0.18 * wash + grain * 0.14);
              if (!lip && (x + 2 * y) % 23 === 2 && grain > 0.2) colour = tone(colour, stone, 0.21);
            } else if (lip) {
              colour = tone(0x292424, 0x877965, sm(dz * 0.27 + 0.5), factor);
            } else {
              colour =
                wet && flaw.palette > 0.26
                  ? tone(0x343332, 0x809392, 0.46 + 0.23 * wash, 0.98 + grain * 0.08)
                  : tone(0x2b2323, loam, 0.28, factor);
              if (wet && dz < 0 && fraction > 0.69) colour = tone(colour, 0x191c1d, 0.65);
              if (wet && dz > 0 && fraction > 0.69 && grain > 0.09) colour = tone(colour, 0xb1b9b7, 0.46);
            }
          }
        }
        if (worn && rim > 0.21) colour = tone(colour, shoulder, sm((rim + 0.7 * chip - 0.34) * 2.6));
      }
      if (wet && loose && trough + 0.21 * split > 0.86 && track + chip * 6 < (mud ? 6 : 3))
        colour = tone(0x343631, 0x829998, 0.43 + 0.19 * fine);
      if (ice) colour = tone(colour, 0xb7c8ce, sm((wash + chip + 0.35 * rim - 0.61 - pressed * 0.26) * 2.8) * 0.7);
      // Keep the join's apron and deck intact. Broken aggregate and washed-in
      // soil interrupt the hard outer strip before the grass beyond the berm.
      if (surfacePass && !deck) {
        const out = Math.abs(u);
        const bank = sm((out - (highway ? 47 : loose ? 42 : 53) + 12 * chip + 11 * (wash - 0.5)) / 10);
        if (bank > 0) {
          const clast = sm((fine + 0.5 * grain - 0.53) * 4);
          const silt = tone(shoulder, loam, wash, 0.79 + 0.39 * hard);
          const edge = tone(silt, stone, clast * 0.88, 0.86 + 0.26 * grain);
          colour = tone(colour, edge, bank * 0.89);
        }
        if (!loose) {
          const fissure = sm((0.046 - Math.abs(0.6 * fine + 0.4 * wash - 0.51)) * 26) * sm((hard - 0.45) * 4);
          colour = tone(colour, 0x171b1d, 0.58 * fissure, 1 + 0.19 * grain - 0.09 * pressed);
        }
        if (wet && out > 46 && hard + 0.47 * wash > 1.02 && grain > 0.17) {
          const leaf = tone(world.land[1], 0xaa6836, wash, 0.64 + 0.26 * fine);
          colour = tone(colour, leaf, bank * 0.87);
        }
      }
      if (emergence < 1) {
        // Merge the worn shoulders and outgoing traffic at junctions. Edges reach
        // the new material unevenly, keeping the end of a track free of a hard seam.
        const shared = tone(0x494641, stone, 0.31, 0.97 + grain * 0.18 + chip * 0.14);
        colour = tone(shared, colour, sm(emergence + (chip * 1.23 + wash - 0.5) * emergence * (1 - emergence) * 2.1));
      }
      ink(x, y, colour);
    }
  }
  // Stone, aggregate, flaked bitumen and the light-catching side of a chip.
  for (let k = 0; k < (loose ? 2400 : worn ? 1230 : 460); k++) {
    const y = Math.floor(rand() * stripHeight),
      x = Math.floor(rand() * stripWidth);
    const c = tone(stone, bed, 0.12 + 0.76 * rand(), 0.55 + 0.68 * rand());
    ink(x, y, c);
    if (rand() > 0.61) {
      ink(x + 1, y, c);
      ink(x, y + 1, tone(c, 0x16191a, 0.44));
      if (rand() > 0.67) ink(x, y - 1, tone(c, 0xc9b790, 0.38));
    }
  }
  if (loose || deck) return;
  // A frost line propagates under the road surface, splitting around old patches.
  for (let k = 0; k < (worn ? 42 : 9); k++) {
    let x = rand() * stripWidth,
      y = rand() * stripHeight;
    const dx = rand() - 0.5,
      dy = rand() - 0.5,
      len = 14 + Math.floor(rand() * 90);
    const scale = Math.hypot(dx, dy) || 1;
    let a = 0,
      b = 0;
    for (let i = 0; i < len; i++) {
      if (i % 5 === 0) {
        a = (rand() - 0.5) * 1.56;
        b = (rand() - 0.5) * 1.56;
      }
      x += dx / scale + a;
      y += dy / scale + b;
      if (i % 7 !== 0) ink(x + 0.9, y + 0.9, 0x817971);
      ink(x, y, 0x222526);
      if (worn && i < len * 0.67) ink(x - 0.7, y - 0.7, 0x2c2b2a);
      if (i % 17 === 0) {
        const side = rand() > 0.5 ? 1 : -1;
        for (let n = 0; n < 6; n++) ink(x + (n * side * dy) / scale + rand(), y - (n * side * dx) / scale, 0x282725);
      }
    }
  }
}
