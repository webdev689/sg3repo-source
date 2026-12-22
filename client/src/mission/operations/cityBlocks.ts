// The lots use SiteKit's mirrored coordinates. Both the service doors and the
// tower shells refer to the same street grid, even on a rotated pad.
import { random } from './land.ts';
import { char, glass, sides, type Colony } from './colony.ts';
import { bone, coal, frame, lamp, orange, rust, signal, steel, trim, yellow } from './siteKit.ts';
import type { Colour } from '../render/g.ts';

export const cityLots = sides.flatMap((s) =>
  [-30, 0, 29].flatMap((z) => (z === 0 ? [16] : [16, 40]).map((x) => ({ x: x * s, z }))),
);
export const loadingBay = { x: 16, z: 36.6, width: 6, height: 3.1, back: 29, base: 0.06 } as const;
export const blockWidth = 16.4,
  blockDepth = 15.2;

const storey = 3.76;

// Nominal roof planes in lot order. Their own stream keeps collision and
// façade massing aligned when a painter adds extra blinds or fan blades.
export function cityHeights(seed: number): number[] {
  const roll = random(seed ^ 0x735f307);
  return cityLots.map(({ x, z }) => {
    let floors = z < 0 ? 7 : 5;
    if (Math.abs(x) === 16) {
      if (z < 0) floors = x > 0 ? 15 : 10;
      else if (z === 0) floors = x < 0 ? 9 : 7;
      else floors = 4;
    }
    return (floors + Math.floor(roll() * 3)) * storey;
  });
}

function frontage(c: Colony, x: number, z: number, failed: boolean) {
  const { box, quad, stripe, accent, paint } = c;
  const dock = x === loadingBay.x && z === loadingBay.back;
  const front = z + blockDepth / 2;
  // The receiving floor belongs to the street. Splitting the foundation and
  // both jambs leaves an actual room when its armour is gone.
  if (dock) {
    const bay = loadingBay;
    const w = (blockWidth - bay.width) / 2,
      v = (z + front) / 2;
    box(x, 1.8, z - 3.8, blockWidth, 3.68, 7.6, frame);
    box(x, 3.43, v, bay.width, 0.54, 7.6, coal);
    box(x, -0.07, v, 6, 0.26, 7.6, 0x424c4d);
    for (const s of sides) {
      box(x + (s * (bay.width + w)) / 2, 1.8, v, w, 3.68, 7.6, frame);
      box(x + s * 3.21, 1.66, front + 0.12, 0.41, 3.24, 0.39, steel);
      box(x + s * 3.21, 2.63, front + 0.33, 0.21, 0.57, 0.08, signal);
      box(x + s * 2.42, 1.5, z + 0.16, 0.33, 2.9, 0.27, paint);
      box(x + s * 2.46, 0.083, v, 0.12, 0.025, 7.41, yellow);
      box(x + s * 1.84, 3.07, v, 0.3, 0.19, 5.7, lamp);
      box(x + s * 2.92, 0.34, v, 0.18, 0.48, 7.1, steel);
    }
    box(x, 1.73, z + 0.09, 3.91, 2.6, 0.24, coal);
    for (let i = 0; i < 6; i++) box(x, 0.61 + i * 0.39, z + 0.24, 3.62, 0.31, 0.11, steel);
    stripe(x, 2.86, z + 0.34, 3.7);
    c.crate(x - 1.53, z + 1.22, accent, 0.06);
    c.crate(x - 1.38, z + 1.24, steel, 1.04);
    c.crate(x + 1.38, z + 1.28, paint, 0.06);
    box(x, 3.39, front + 0.26, 6.95, 0.42, 0.54, coal);
    stripe(x, 3.26, front + 0.55, 6.5);
  } else {
    box(x, 1.8, z, blockWidth, 3.68, blockDepth, frame);
    box(x, 1.63, front + 0.08, 7.83, 3.26, 0.28, coal);
    if (Math.abs(x) === 40) {
      for (let i = 0; i < 7; i++) box(x, 0.32 + i * 0.41, front + 0.24, 7.44, 0.33, 0.14, steel);
      stripe(x, 0.24, front + 0.34, 7.1, accent);
    } else {
      for (const s of sides) {
        box(x + s * 0.76, 1.42, front + 0.27, 1.43, 2.56, 0.13, steel);
        box(x + s * 0.76, 1.92, front + 0.37, 1.08, 0.83, 0.095, glass);
        box(x + s * 2.71, 1.76, front + 0.29, 1.91, 1.81, 0.15, failed ? char : 0x55908a);
        box(x + s * 2.71, 0.72, front + 0.27, 2.03, 0.22, 0.27, paint);
      }
    }
    box(x, 3.45, front + 0.81, 10.68, 0.3, 2.47, paint);
    box(x, 3.2, front + 1.8, 9.86, 0.21, 0.24, failed ? rust : lamp);
    box(x, 0.057, z, 17.64, 0.174, 16.08, 0x33373a);
  }
  for (const s of sides) {
    const edge = x + s * 5.79;
    box(edge, 1.68, front + 0.19, 1.43, 3.41, 0.59, steel);
    box(edge, 1.71, front + 0.51, 0.98, 1.91, 0.09, coal);
    for (let j = 0; j < 4; j++)
      quad(
        [edge - 0.34, 1.08 + j * 0.38, front + 0.57],
        [edge + 0.34, 1.08 + j * 0.38, front + 0.57],
        [edge + 0.34, 1.22 + j * 0.38, front + 0.57],
        [edge - 0.34, 1.22 + j * 0.38, front + 0.57],
        trim,
      );
    const curb = x + s * 8.21;
    box(curb, 1.76, z, 0.25, 2.58, 12.42, coal);
    for (let i = -2; i <= 2; i++) {
      const u = curb + s * 0.15,
        q = z + i * 2.33;
      quad(
        [u, 0.77, q - 1.08],
        [u, 0.77, q + 1.08],
        [u, 2.81, q + 1.08],
        [u, 2.81, q - 1.08],
        i === 0 ? paint : failed ? char : glass,
      );
      if (i === 0) box(u + s * 0.03, 2.89, q, 0.22, 0.25, 1.99, failed ? rust : signal);
    }
  }
}

function rooftop(c: Colony, x: number, z: number, h: number, terminal: boolean) {
  const { box, bar, paint, accent, drum, rnd } = c;
  const high = z < 0;
  box(x + 1.85, h + 1.48, z, 5.29, 2.57, 7.9, paint);
  box(x + 1.85, h + 2.86, z, 5.65, 0.35, 8.33, frame);
  for (let j = 0; j < 5; j++) box(x + 1.86, h + 3.12, z - 2.58 + j * 1.29, 4.41, 0.34, 0.71, trim);
  if (terminal) {
    // Finned mast and suspended rack. It gives the main exchange a
    // distinct bearing even when the lower streets are lost in fog.
    for (const s of sides) {
      box(x + s * 3.85, h + 3.3, z - 3.7, 1.37, 6.64, 1.53, frame);
      box(x + s * 3.85, h + 5.67, z - 2.87, 0.79, 2.01, 0.22, accent);
      bar([x + s * 3.85, h + 6.66, z - 3.7], [x, h + 12.6, z - 3.7], 0.16, steel);
    }
    box(x, h + 6.64, z - 3.7, 9.43, 0.65, 2.14, paint);
    for (let i = -2; i <= 2; i++) {
      const m = 8.77 + 5.1 * (1 - Math.abs(i) / 2) + rnd() * 2;
      drum(x + i * 1.33, z - 3.7, h + 6.83, h + m, 0.14, steel, 4);
      box(x + i * 1.33, h + m, z - 3.7, 0.44, 0.6, 0.44, i === 0 ? signal : orange);
    }
    for (let i = 0; i < 3; i++) box(x, h + 8.13 + i * 1.5, z - 3.7, 6.73 - i * 1.42, 0.16, 0.27, bone);
  } else {
    const side = x < 0 ? -1 : 1;
    for (let j = -1; j <= 1; j++) {
      const u = x - 2.73,
        v = z + j * 3.18;
      drum(u, v, h + 0.11, h + 1.49, 1.39, steel, 7);
      drum(u, v, h + 1.49, h + 1.61, 1.07, coal, 7);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        box(u + Math.cos(a) * 0.42, h + 1.67, v - Math.sin(a) * 0.42, 0.89, 0.13, 0.27, trim, a);
      }
    }
    const mast = high ? 10 : 4.22 + 5 * rnd();
    bar([x - 4, h + 0.18, z + 4 * side], [x - 4, h + mast, z + 4 * side], 0.14, steel);
    box(x - 4, h + mast, z + 4 * side, 0.44, 0.46, 0.44, orange);
    for (let i = 0; i < 2; i++) box(x - 4, h + mast - 1 - i * 1.17, z + 4 * side, 2.74, 0.15, 0.16, trim);
  }
}

export function tower(c: Colony, x: number, z: number, height: number, ripped: boolean) {
  const { box, quad, bar, rnd, paint, accent, wallTint } = c;
  const terminal = x === 16 && z < 0;
  const floors = Math.round(height / storey);
  const podium = Math.min(floors - 2, terminal ? 8 : z === 0 ? 4 : 3);
  const inset = terminal ? 1.76 : Math.abs(x) === 40 ? 1.22 : 0.71;
  const plaster = rnd() < 0.45 ? wallTint : paint;
  const metal = plaster === paint ? steel : paint;
  frontage(c, x, z, ripped);
  for (let j = 1; j < floors; j++) {
    const y = j * storey,
      cut = j > podium ? inset : 0;
    const w = 8.16 - cut,
      d = 7.4 - cut;
    const floorPaint = j === podium + 1 || j === 1 || j % 5 === 0 ? metal : steel;
    const lip = j === podium + 1 ? inset + 0.54 : 0.34;
    box(x, y, z, 2 * (w + lip), 0.45, 2 * (d + lip), floorPaint);
    if (ripped && j >= floors - 2) {
      for (let k = 0; k < 5; k++)
        box(x + (k - 2) * (w - 0.36) * 0.5, y + 1.86, z - d + 0.56, 0.54, 3.82, 0.65, wallTint);
      for (const s of sides) box(x + s * (w - 0.36), y + 1.86, z + d - 0.41, 0.53, 3.83, 0.57, wallTint);
      box(x - 1.3, y + 0.61, z, w, 0.56, d * 1.56, trim, 0.21, 0, -0.14);
      continue;
    }
    // The dark body is the recessed glazing. Glazing panels are single
    // faces under projecting slab edges and the continuous window fins.
    box(x, y + 1.83, z, 2 * w, 3.53, 2 * d, coal);
    for (const s of sides) {
      const front = z + s * (d + 0.035),
        side = x + s * (w + 0.035);
      const stripe = j % 4 === 0 ? metal : plaster;
      quad(
        [x - w, y + 0.24, front],
        [x + w, y + 0.24, front],
        [x + w, y + 0.91, front],
        [x - w, y + 0.91, front],
        stripe,
      );
      quad([side, y + 0.24, z - d], [side, y + 0.24, z + d], [side, y + 0.91, z + d], [side, y + 0.91, z - d], stripe);
      const live = !ripped && rnd() > 0.51;
      for (let k = 0; k < 6; k++) {
        const a = (k - 3) / 3,
          b = (k - 2) / 3;
        const shade = (): Colour =>
          live && rnd() < 0.2 ? (rnd() < 0.72 ? lamp : 0x78b7bb) : rnd() < 0.45 ? 0x3b5055 : glass;
        const u = x + w * a + 0.14,
          v = x + w * b - 0.14,
          q = z + d * a + 0.15,
          r = z + d * b - 0.15;
        const y0 = y + 1.03,
          y1 = y + 3.22;
        quad([u, y0, front], [v, y0, front], [v, y1, front], [u, y1, front], shade());
        quad([side, y0, q], [side, y0, r], [side, y1, r], [side, y1, q], shade());
        if (rnd() < 0.33) {
          const h = y1 - 0.2 - rnd() * 1.14;
          quad(
            [u, h, front + s * 0.032],
            [v, h, front + s * 0.032],
            [v, y1, front + s * 0.032],
            [u, y1, front + s * 0.032],
            rnd() < 0.53 ? steel : char,
          );
        }
      }
    }
    if (j % 3 === 2 && j < floors - 2) {
      const u = x + 1.98,
        v = z + d + 0.93;
      box(u, y + 0.14, v, 6.52, 0.29, 2.16, frame);
      box(u, y + 0.83, v + 1.03, 6.48, 1.12, 0.14, metal);
      box(u, y + 1.35, v + 1.12, 6.57, 0.18, 0.23, trim);
      for (const s of sides) box(u + 3.16 * s, y + 0.84, v, 0.14, 1.13, 1.99, steel);
    }
  }
  for (const upper of [false, true]) {
    const lo = upper ? (podium + 1) * storey : 3.68;
    const hi = Math.min(upper ? height : (podium + 1) * storey, ripped ? height - 7.39 : height);
    if (hi - lo < 0.05) continue;
    const w = 8.16 - (upper ? inset : 0),
      d = 7.4 - (upper ? inset : 0);
    for (const s of sides) {
      for (let i = -3; i <= 3; i++)
        box(
          x + (i * w) / 3,
          (lo + hi) / 2,
          z + s * (d + 0.079),
          Math.abs(i) === 3 ? 0.63 : 0.18,
          hi - lo,
          0.35,
          i === 0 ? metal : frame,
        );
      box(x + s * (w + 0.12), (lo + hi) / 2, z, 0.44, hi - lo, 1.56, metal);
      box(x + s * (w + 0.39), (lo + hi) / 2, z, 0.18, hi - lo - 0.15, 0.46, accent);
    }
  }
  const sign = x - Math.sign(x) * 6.42,
    flagZ = z + 7.95;
  box(sign, 7.41, flagZ, 1.76, 6.27, 0.98, frame);
  box(sign, 7.41, flagZ + 0.52, 1.52, 5.97, 0.19, ripped ? rust : accent);
  for (let k = 0; k < 3; k++) box(sign, 8.71 - k * 0.87, flagZ + 0.65, 1.07, 0.27, 0.11, bone, 0, 0, -0.39);
  if (ripped) {
    for (let k = 0; k < 16; k++) {
      const u = x - 6 + 12 * rnd(),
        v = z + (k % 2 ? 5 : -5);
      bar([u, height - 4.02, v], [u + rnd() * 3 - 1.5, height + rnd() * 4, v + rnd() * 4 - 2], 0.096, rust, 3);
    }
    box(x - 3.41, height - 0.7, z, 8.74, 0.72, 14.2, steel, 0, 0.31, -0.19);
  } else {
    box(x, height, z, 17.25 - inset * 2, 0.65, 15.53 - inset * 2, frame);
    rooftop(c, x, z, height, terminal);
  }
}

// Route the district's steam main across the rear side street high enough for
// a cargo truck. Cable trays, paired pipes and shutoff wheels share the same
// trellis, so none of the services are suspended between unrelated buildings.
function utilityBridge(c: Colony, s: number) {
  const { box, bar, cable, accent, paint } = c;
  const x = s * 28,
    z = s < 0 ? 29 : -30,
    h = s < 0 ? 7.61 : 11.37;
  box(x, h, z, 8.96, 0.47, 3.51, frame);
  for (const d of sides) {
    const v = z + d * 1.54;
    box(x, h + 2.8, v, 8.93, 0.26, 0.32, paint);
    for (let i = 0; i < 4; i++) {
      const u = x - 4.06 + i * 2.03;
      bar([u, h + 0.19, v], [u + 2.03, h + 2.72, v], 0.087, trim, 3);
      box(u, h + 1.41, v, 0.16, 2.78, 0.16, steel);
    }
    bar([x - 4.46, h + 1.27, z + d * 0.66], [x + 4.46, h + 1.27, z + d * 0.66], 0.41, d < 0 ? steel : accent, 6);
    for (const b of [-3, 0, 3]) {
      bar([x + b - 0.12, h + 1.27, z + d * 0.66], [x + b + 0.12, h + 1.27, z + d * 0.66], 0.52, frame, 6);
      box(x + b, h + 0.58, z + d * 0.66, 0.28, 0.95, 0.36, coal);
    }
  }
  cable([x - 4.45, h - 0.22, z], [x + 4.45, h - 0.22, z], 0.84, 0.085);
  box(x, h - 0.32, z + 1.37, 2.98, 0.19, 0.17, lamp);
}

// Shelter on the quiet side of the service lane. The rear glass is broken
// into two triangular pieces on Suture, with the route board left standing.
function shelter(c: Colony, x: number, z: number) {
  const { box, quad, tri, accent, paint } = c;
  const damaged = c.world === 'suture' || c.world === 'rusk';
  box(x, 0.13, z, 7.68, 0.19, 2.85, steel);
  for (const s of sides) {
    box(x + s * 3.43, 1.62, z - 0.81, 0.23, 3.03, 0.23, frame);
    box(x + s * 3.43, 1.62, z + 0.72, 0.18, 2.92, 0.18, steel);
    box(x + s * 1.91, 0.52, z - 0.11, 0.18, 0.69, 0.75, frame);
  }
  box(x, 0.81, z - 0.11, 5.59, 0.17, 0.76, paint);
  box(x, 3.11, z, 7.85, 0.23, 2.96, paint);
  box(x, 3.03, z + 1.45, 7.91, 0.43, 0.21, accent);
  box(x, 2.81, z + 1.43, 6.81, 0.09, 0.16, lamp);
  for (let j = 0; j < 3; j++) {
    const u = x - 3.41 + j * 2.26,
      v = z - 0.86;
    if (j === 1 && damaged) {
      tri([u, 0.39, v], [u + 2.19, 0.39, v], [u, 0.82, v], glass);
      tri([u + 2.19, 1.91, v], [u + 2.19, 2.9, v], [u + 0.62, 2.9, v], glass);
    } else quad([u, 0.39, v], [u + 2.19, 0.39, v], [u + 2.19, 2.9, v], [u, 2.9, v], 0x35575a);
  }
  box(x + 2.57, 1.87, z + 0.56, 1.41, 1.62, 0.28, coal);
  box(x + 2.58, 2.41, z + 0.72, 1.17, 0.29, 0.067, accent);
  for (let i = 0; i < 4; i++)
    box(x + 2.5, 2.03 - i * 0.21, z + 0.72, 0.72 + i * 0.09, 0.076, 0.04, i === 1 ? signal : trim);
}

export function cityStreet(c: Colony) {
  const { box, quad, paint, accent, rnd } = c;
  // Inlaid tram crossings and paired tyre wear. Wear varies spatially
  // without reseeding a street when the player's camera changes.
  for (const s of sides) {
    utilityBridge(c, s);
    for (const z of [-30, 0, 29]) {
      const x = s * 6.78;
      box(x, 0.106, z, 1.37, 0.19, 18.67, steel);
      for (let i = 0; i < 8; i++) {
        const v = z - 8.25 + i * 2.35;
        box(x, 0.207, v, 1.26, 0.06, 2.25, rnd() < 0.34 ? 0x5b615d : 0x676b60);
      }
      for (const d of [-1, 1]) {
        const v = z + d * 7.26;
        box(s * 5.58, 0.067, v, 0.66, 0.069, 2.04, coal);
        for (let i = 0; i < 7; i++) box(s * 5.58, 0.11, v + 0.26 * (i - 3), 0.59, 0.044, 0.09, trim);
      }
    }
    for (const z of [-14.5, 14.6]) {
      // Traffic heads over the stop line. The arms leave the gantry
      // clearance independent of the tap or firing direction.
      const u = s * 5.97,
        v = z - 3.03 * s;
      box(u, 2.97, v, 0.29, 5.98, 0.28, frame);
      box(u, 0.52, v, 0.48, 1.07, 0.51, steel);
      box(s * 4.19, 5.87, v, 3.89, 0.22, 0.29, steel);
      box(s * 2.93, 5.37, v, 0.57, 1.52, 0.48, coal);
      for (let j = 0; j < 3; j++)
        box(
          s * 2.93,
          5.8 - j * 0.44,
          v + s * 0.27,
          0.31,
          0.26,
          0.13,
          j === 0 ? (z < 0 ? rust : orange) : j === 1 ? char : s < 0 ? signal : glass,
        );
      box(s * 4.28, 5.36, v, 1.56, 0.83, 0.26, paint);
      box(s * 4.28, 5.38, v + s * 0.17, 1.26, 0.24, 0.12, accent);
      box(s * 2.01, 0.08, v, 3.56, 0.024, 0.21, bone);
    }
    for (const track of [1, 2.97]) {
      for (let i = 0; i < 19; i++) {
        const z = -38.9 + 4.11 * i;
        if (Math.abs(Math.abs(z + 1.95) - 15) < 3.23) continue;
        const q = s * (track + 0.18 * Math.sin(z * 0.16));
        const l = q - 0.21 - rnd() * 0.079,
          r = q + 0.21 + rnd() * 0.069;
        quad(
          [l, 0.058, z],
          [r, 0.058, z],
          [r + 0.08, 0.058, z + 3.98],
          [l + 0.18, 0.058, z + 3.98],
          i % 5 ? 0x393a3b : 0x3d3e3f,
        );
      }
    }
    // Curbside switch cabinets, base vents and painted power feeds.
    for (const z of [-24, 6, 34]) {
      const u = 6.72 * s;
      box(u, 0.99, z, 0.79, 1.65, 1.37, frame);
      box(u, 0.92, z, 0.85, 1.08, 1.42, paint);
      box(u, 1.59, z, 0.9, 0.14, 1.46, accent);
      for (let j = 0; j < 4; j++) box(u - s * 0.43, 0.66 + j * 0.15, z, 0.09, 0.073, 0.86, coal);
    }
  }
  shelter(c, -12.3, -9.85);
  // Parallel crossing ribs approach the freight lift. A van can still
  // drive straight into the armoured bay.
  for (const x of [12.71, 19.29]) {
    box(x, 0.076, 38.79, 0.16, 0.039, 3.23, yellow);
    box(x, 0.46, 38, 0.32, 0.94, 0.32, frame);
    box(x, 0.83, 38, 0.34, 0.21, 0.34, orange);
  }
}
