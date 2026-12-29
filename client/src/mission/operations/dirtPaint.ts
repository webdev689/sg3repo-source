// The ground of a dirt road, painted once for each planet: the ruts that wheels press into it and what they throw up
// beside them, stones, washboard, standing water or dried mud, and torn edges with the land in the gaps. The relief of
// it lies on the right half of the sheet, for the field's shader to light by the sun (`dirtLight.ts`).
import { cl, mix, sm } from '../field/kit.ts';
import { dirtColumns, dirtLane, dirtRows } from '../render/dirtLight.ts';
import { tone, earth } from './ecology.ts';
import { noise, random } from './land.ts';
import { cast, type Province } from './provinces.ts';
import { band } from './terrainBands.ts';

/** Ruts lie `rut` pixels from the middle, `wide` to a side and `deep` metres. A surface is unbroken to `whole` pixels
 *  from the middle; without it only its ruts are bare. */
const kinds = {
  Gravel: { rut: 21, wide: 7, deep: 0.05, stones: 4000, whole: 57, sway: 10 },
  'Twin track': { rut: 25, wide: 6.5, deep: 0.1, stones: 2300, whole: 46, sway: 15 },
  'Wheel track': { rut: 18, wide: 6, deep: 0.05, stones: 1500, whole: 0, sway: 7 },
};
export type DirtKind = keyof typeof kinds;
export const isDirt = (style: string): style is DirtKind => style in kinds;
/** How the shader knows a road of dirt, and where its wheels run (`roadFilm.ts`). */
export const dirtProfile = (kind: DirtKind) => {
  const at = kinds[kind].rut / half;
  return [3, at, at] as const;
};

/** Metres one pixel spans, across and along. */
const across = 7 / dirtLane;
export const along = 1 / 16;
const middle = (dirtColumns - 1) / 2,
  half = dirtLane / 2,
  size = dirtColumns * dirtRows;
const inside = (at: number, count: number) => Math.max(0, Math.min(count - 1, at));

type Ground = ReturnType<typeof shaped>;

/** The road's own wear, 0 at either end of a sheet, where every surface of a planet is the same crushed stone. */
const wearAt = (y: number) => sm((Math.min(y, dirtRows - 1 - y) - 36) / 149);

/** How high each pixel stands over the ground, in metres, and what pressed it there. */
function shaped(world: Province, kind: DirtKind, seed: number) {
  const { rut, wide, deep, whole, sway } = kinds[kind];
  const wet = world.climate === 'rain' || world.climate === 'gale';
  const gravel = kind === 'Gravel';
  const r = random(seed),
    n = noise(seed + 41);
  const high = new Float32Array(size),
    pressed = new Float32Array(size),
    /** How far the nearest rut lies, in widths of it. */
    away = new Float32Array(size).fill(9),
    /** 1 under standing water, less in a hollow it has dried out of. */
    pool = new Float32Array(size),
    broad = new Float32Array(size),
    lumps = new Float32Array(size);
  const grain = Float32Array.from(high, () => r() - 0.5);
  const [broadly, lumpy, chipped] = [29, 9, 3.4].map((scale, i) => band(n, dirtColumns, scale, i + 1, 1, 0));
  const hollows = Array.from({ length: 26 }, () => ({
    side: r() < 0.5 ? -1 : 1,
    y: 190 + r() * (dirtRows - 380),
    long: 10 + r() ** 2 * 44,
    out: 4.4 + r() * 3.6,
    deep: 0.02 + r() * 0.035,
  }));
  for (let y = 0; y < dirtRows; y++) {
    const [a, b, c] = [broadly!(y), lumpy!(y), chipped!(y)];
    broad.set(a, y * dirtColumns);
    lumps.set(b, y * dirtColumns);
    const own = whole ? wearAt(y) : 1;
    const drift = (n(y, 0, 67, 6) - 0.5) * sway;
    const paths = [-1, 1].map((side) => ({
      at: side * (rut + (n(y, side, 26, 7) - 0.5) * 3) + drift,
      deep: deep * own * (0.5 + 0.95 * n(y, side, 83, 8)),
      wide: wide * (0.82 + 0.4 * n(y, side, 37, 9)),
      fresh: own * sm((n(y, side, 58, 10) - 0.3) * 4),
      hollows: hollows.filter((h) => h.side === side && Math.abs(h.y - y) < h.long * 1.4),
    }));
    // Somebody pulled over here and there: a shallower pair of ruts wanders off the first.
    const stray = gravel ? 0.45 * own * sm((n(y, 0, 120, 11) - 0.5) * 5) : 0,
      aside = (n(y, 0, 150, 12) - 0.5) * 44;
    const washboard = gravel ? 0.008 * own * sm((n(y, 0, 110, 13) - 0.48) * 6) : 0;
    for (let x = 0; x < dirtColumns; x++) {
      const k = x + y * dirtColumns;
      let h = (b[x]! - 0.5) * 0.028 + (c[x]! - 0.5) * 0.012 + grain[k]! * 0.003,
        press = 0;
      for (const path of paths) {
        const d = x - middle - path.at,
          off = Math.abs(d) / path.wide;
        if (off < 2.6) {
          away[k] = Math.min(away[k]!, off);
          const floor = 1 - sm((off - 0.5) / 0.72);
          h = h * (1 - 0.72 * floor) - path.deep * floor;
          h += path.deep * 0.42 * Math.exp(-(((off - 1.5) / 0.4) ** 2)) * (0.35 + 1.2 * b[x]!);
          // The lugs of a tread meet in the middle of the wheel.
          if (off < 0.92 && (y + Math.abs(d) * 0.8) % 5 < 2) h -= 0.013 * path.fresh;
          press = Math.max(press, floor * own);
        }
        for (const hollow of path.hollows) {
          const q = 1 - (d / hollow.out) ** 2 - ((y - hollow.y) / hollow.long) ** 2 + (c[x]! - 0.5) * 0.5;
          if (q <= 0) continue;
          const level = -path.deep - hollow.deep * 0.62;
          h -= hollow.deep * sm(q * 2.2) * own;
          pool[k] = wet ? sm((level - h) * 160 + 0.5) : sm(q * 2) * 0.75;
          if (wet) h = Math.max(h, level);
        }
        if (stray) {
          const floor = stray * (1 - sm((Math.abs(d - aside) / path.wide - 0.45) / 0.8));
          h -= path.deep * floor;
          press = Math.max(press, floor);
        }
      }
      high[k] = h + washboard * press * Math.sin(y * 0.6 + b[x]! * 2.4);
      pressed[k] = press;
    }
  }
  return { high, pressed, away, pool, broad, lumps, grain, r };
}

/** Lays loose stones on it. Gives the colour of the one over each pixel, 0 where none is. */
function strewn(kind: DirtKind, { high, pressed, pool, r }: Ground, rock: number, loam: number) {
  const { stones, rut } = kinds[kind];
  const lying = new Uint32Array(size);
  for (let i = 0; i < stones; i++) {
    const x = Math.floor(r() * dirtColumns),
      y = Math.floor(r() * dirtRows),
      out = Math.abs(x - middle);
    // Wheels crush what lies in their way, or throw it to the side.
    const loose = out > half * 0.78 || (kind !== 'Gravel' && out < rut * 0.4);
    const radius = 0.5 + (loose ? 2.2 : 1.1) * r() ** 2.4,
      rises = radius * across * (0.26 + 0.3 * r()) * (1 - 0.7 * pressed[x + y * dirtColumns]!),
      colour = tone(rock, r() < 0.7 ? loam : 0x5c5955, r() * 0.6, 0.86 + 0.34 * r()) || 1,
      squat = 0.75 + r() * 0.5,
      reach = Math.ceil(radius + 0.5);
    if (pool[x + y * dirtColumns]! > 0.8) continue;
    for (let v = Math.max(0, y - reach); v <= Math.min(dirtRows - 1, y + reach); v++)
      for (let u = Math.max(0, x - reach); u <= Math.min(dirtColumns - 1, x + reach); u++) {
        const round = 1 - (((u - x) * squat) ** 2 + ((v - y) / squat) ** 2) / radius ** 2;
        if (round <= 0 && (u !== x || v !== y)) continue;
        const k = u + v * dirtColumns;
        high[k]! += rises * Math.sqrt(Math.max(0.3, round));
        lying[k] = colour;
      }
  }
  return lying;
}

/** How far each pixel of dried mud lies inside its plate, 0 on the crack round it. */
function plates(r: () => number) {
  const cell = 6,
    wide = Math.ceil(dirtColumns / cell) + 2;
  const hearts = Float32Array.from({ length: 2 * wide * (Math.ceil(dirtRows / cell) + 2) }, r);
  return (x: number, y: number) => {
    const [i, j] = [Math.floor(x / cell), Math.floor(y / cell)];
    let first = 9,
      second = 9;
    for (let b = j; b <= j + 2; b++)
      for (let a = i; a <= i + 2; a++) {
        const k = 2 * (a + b * wide);
        const d = Math.hypot(a - 1 + hearts[k]! - x / cell, b - 1 + hearts[k + 1]! - y / cell);
        if (d < first) [first, second] = [d, first];
        else if (d < second) second = d;
      }
    return second - first;
  };
}

/** Paints a sheet `2 * dirtColumns` across and `dirtRows` long. */
export function paintDirt(world: Province, kind: DirtKind, pixels: Uint8ClampedArray) {
  const { rut, whole } = kinds[kind];
  const gravel = kind === 'Gravel',
    wet = world.climate === 'rain' || world.climate === 'gale',
    ice = world.climate === 'snow',
    dry = world.climate === 'dust' || world.climate === 'ash';
  const seed = (world.land[2] ^ world.land[0]) + kind.length * 907;
  const ground = shaped(world, kind, seed),
    { high, pressed, away, pool, broad, lumps, grain } = ground;
  const loam = tone(world.land[0], cast(world, earth[world.terrain].bare), 0.6, wet ? 0.88 : 1),
    rock = tone(world.land[4], 0xa19886, 0.54);
  const lying = strewn(kind, ground, rock, loam),
    plate = plates(random(seed ^ 0x51f3));
  // Wheels press the same earth darker. Only rain turns it to mud.
  const packed = wet && !gravel ? 0x2a221c : tone(loam, 0x2b2724, gravel ? 0.5 : 0.62),
    dust = tone(loam, tone(rock, 0xd8cdb8, 0.4), gravel ? 0.6 : 0.36),
    body = gravel ? tone(loam, rock, 0.5) : loam,
    grass = tone(world.land[1], world.land[2], 0.34),
    snow = cast(world, 0xaab9c0);
  for (let y = 0; y < dirtRows; y++) {
    const own = whole ? wearAt(y) : 1,
      ends = whole ? 0 : 1 - sm((Math.min(y, dirtRows - 1 - y) - 2) / 60);
    // Rows and columns some pixels off, or the sheet's last.
    const row = (by: number) => (inside(y + by, dirtRows) - y) * dirtColumns;
    const [back2, on2, back6, on6] = [row(-2), row(2), row(-6), row(6)];
    for (let x = 0; x < dirtColumns; x++) {
      const k = x + y * dirtColumns,
        out = Math.abs(x - middle),
        h = high[k]!,
        wide = broad[k]!,
        lump = lumps[k]!,
        fleck = grain[k]!,
        press = pressed[k]!,
        held = pool[k]!;
      const to = (x + y * 2 * dirtColumns) * 4,
        beside = to + dirtColumns * 4;
      // Rain gathers in a rut before it lies anywhere else.
      pixels[beside + 2] = wet && held > 0.5 ? 255 : 170 * cl(press * 0.8 - h * 4);
      pixels[beside + 3] = 255;
      // Clods and dust thin out over the land beside the road, and over what grows between the wheels.
      const crown = gravel ? 0 : 1 - sm((out - rut * 0.18) / (rut * 0.5));
      const bare = whole
        ? Math.max(sm((out - whole) / (middle - whole)), crown * 0.56 * own)
        : Math.max(sm((away[k]! - 0.75) / 1.5), ends);
      const solid = whole && own < 0.35 && out < half;
      // The filter averages colour by how much of it there is, so a clear pixel has none.
      if (!solid && bare > 0.12 && bare > lump * 0.55 + wide * 0.2 + (fleck + 0.5) * 0.25) continue;
      // The sky lights a hollow less than what stands over the ground round it.
      const left = k - x,
        near = high[left + inside(x - 2, dirtColumns)]! + high[left + inside(x + 2, dirtColumns)]!,
        far = high[left + inside(x - 6, dirtColumns)]! + high[left + inside(x + 6, dirtColumns)]!;
      const round = (near + high[k + back2]! + high[k + on2]!) * 0.15 + (far + high[k + back6]! + high[k + on6]!) * 0.1;
      const open = Math.max(0.5, Math.min(1.14, 1 - (round - h) * 9));
      let colour = tone(body, packed, press * (gravel ? 0.5 : 0.74) * (0.7 + 0.5 * wide));
      colour = tone(colour, dust, cl(h * 16 + (lump - 0.42) * 0.9) * (1 - press) * 0.62);
      if (gravel && fleck > 0.12) colour = tone(colour, rock, (fleck - 0.1) * 1.5 * (1 - 0.6 * press));
      let shade = open * (0.86 + 0.22 * wide + fleck * (gravel ? 0.2 : 0.15) + (lump - 0.5) * 0.12);
      // The land's own growth stands between the wheels of a track, and in along its edges.
      const growth = whole ? Math.max(crown * 0.86, sm((out - whole) / 22) * 0.6) * own : 0;
      if (growth + (lump - 0.5) * 0.9 + (wide - 0.5) * 0.5 + fleck * 0.35 > 0.62)
        colour = tone(colour, tone(grass, world.land[1], wide, 0.86 + fleck * 0.5), 0.5 + 0.4 * lump);
      if (lying[k]) {
        colour = lying[k];
        shade = Math.max(0.8, open) * (0.95 + fleck * 0.12);
      }
      if (wet && held > 0) {
        colour = held > 0.5 ? tone(0x23231f, 0x3b352c, lump) : tone(colour, 0x2c2620, 0.55);
        if (held > 0.5) shade = 1;
      } else if (dry && held + press * 0.5 * sm((wide - 0.45) * 5) > 0.3) {
        // Where water stood last, the mud splits into plates as it dries.
        colour = tone(colour, dust, 0.36);
        if (plate(x, y) < 0.16) {
          high[k] = h - 0.014;
          colour = tone(colour, 0x2b201a, 0.52);
        }
      }
      if (ice) {
        const lies = sm((lump * 0.6 + wide * 0.55 + h * 5 + fleck * 0.3 - 0.52 - press * 0.7) * 4);
        colour = tone(colour, snow, lies * 0.82);
        shade = mix(shade, 1, lies * 0.4);
      }
      colour = tone(colour, 0, 0, shade);
      if (own < 1) {
        const shared = tone(0x494641, rock, 0.31, 0.97 + fleck * 0.22 + (lump - 0.5) * 0.14);
        colour = tone(shared, colour, sm(own + (lump - 0.5 + fleck * 0.4) * own * (1 - own) * 3));
      }
      pixels[to] = colour >> 16;
      pixels[to + 1] = (colour >> 8) & 255;
      pixels[to + 2] = colour & 255;
      pixels[to + 3] = 255;
    }
  }
  for (let y = 0; y < dirtRows; y++) {
    const back = y ? dirtColumns : 0,
      on = y + 1 < dirtRows ? dirtColumns : 0;
    for (let x = 0; x < dirtColumns; x++) {
      const k = x + y * dirtColumns,
        to = (k + (y + 1) * dirtColumns) * 4;
      const right = high[x + 1 < dirtColumns ? k + 1 : k]!,
        left = high[x ? k - 1 : k]!;
      pixels[to] = 128 + ((right - left) / (2 * across)) * 127;
      pixels[to + 1] = 128 + ((high[k + on]! - high[k - back]!) / (2 * along)) * 127;
    }
  }
}
