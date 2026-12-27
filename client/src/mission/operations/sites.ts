// Road-facing facilities for Operations. Local +z is the approach and -z the service yard.
// All geometry is fixed relative to the pad, so the caller can cache a site without capturing a camera.
import { cos, sin, tau, vein } from '../field/kit.ts';
import type { G, Point } from '../render/g.ts';
import {
  bone,
  coal,
  frame,
  lamp,
  orange,
  rust,
  signal,
  siteKit,
  steel,
  trim,
  yellow,
  type SiteKit,
} from './siteKit.ts';

// Three legs leave the front open under the dish, looking through its braced lower stage to the rear hatch.
function relay(site: SiteKit) {
  const { box, bar, mat, cable, cabin, quad, rnd, stripe } = site;
  const column = (i: number, j: number): Point => {
    const r = 5.8 - j * 0.94;
    return [sin((i * tau) / 3) * r, j * 6.1, -11 - cos((i * tau) / 3) * r];
  };
  mat(0, -11, 12, 13);
  cabin(0, -11, rust);
  box(0, 4.1, -11, 6.9, 1.46, 5.33, frame);
  box(0, 4.93, -11, 7.6, 0.3, 6.7, rust);
  stripe(0, 3.71, -8.32, 3.4);
  for (let i = 0; i < 3; i++) {
    const [u, , v] = column(i, 0);
    box(u, 1.06, v, 1.61, 2.2, 1.61, steel);
    for (let j = 0; j < 5; j++) {
      const a = column(i, j),
        b = column(i + 1, j),
        c = column(i, j + 1),
        d = column(i + 1, j + 1);
      bar(a, c, 0.38 - 0.036 * j, j === 3 ? bone : orange);
      bar(c, d, 0.21, frame);
      if (j || i !== 1) {
        bar(a, d, 0.14, rust, 3);
        bar(b, c, 0.14, j % 2 ? bone : orange, 3);
      }
    }
  }
  box(0, 30.65, -11, 3.6, 0.45, 3.6, frame);
  bar([0, 30.79, -11], [0, 37, -11], 0.18, bone);
  box(0, 37, -11, 0.43, 0.62, 0.43, '#ff4522');
  for (const side of [-1, 1]) {
    box(1.32 * side, 29.8, -10.38, 0.52, 3.1, 0.46, bone);
    bar([side * 0.72, 30.5, -11], [side * 2.31, 34.4, -11], 0.083, trim);
  }
  // Stamped reflectors step from a graphite hub to a rolled edge. Three rods carry the receiver at the focus.
  const tilt = 0.28 + rnd() * 0.34,
    panelCount = 18;
  const rim = (i: number, r: number, rise: number): Point => {
    const elev = r * cos((i * tau) / panelCount);
    return [
      r * sin((i * tau) / panelCount),
      21 + elev * cos(tilt) + rise * sin(tilt),
      -6.43 - elev * sin(tilt) + rise * cos(tilt),
    ];
  };
  bar([0, 21, -11], rim(0, 0, 0.46), 0.93, frame, 8);
  for (let i = 0; i < panelCount; i++) {
    const a = rim(i, 6.95, 1.91),
      b = rim(i + 1, 6.95, 1.91);
    quad(
      rim(i, 0.78, 0.03),
      rim(i + 1, 0.78, 0.03),
      rim(i + 1, 3.5, 0.49),
      rim(i, 3.5, 0.49),
      i % 2 ? '#949f9d' : trim,
    );
    quad(rim(i, 3.5, 0.49), rim(i + 1, 3.5, 0.49), b, a, i % 3 ? bone : '#aeb8b3');
    quad(a, b, rim(i + 1, 7.05, 1.56), rim(i, 7.05, 1.56), rust);
    bar(a, b, 0.11, frame, 3);
    if (i % 3 === 0) bar(rim(i, 0.77, 0), a, 0.063, steel, 3);
    if (i % 6 === 0) bar(a, rim(0, 0, 5.81), 0.097, frame, 3);
  }
  bar(rim(0, 0, 5.36), rim(0, 0, 6.42), 0.46, orange, 6);
  bar(rim(0, 0, 6.42), rim(0, 0, 6.59), 0.31, lamp, 6);
  // Paired uplink cabinets and an exposed plinth follow the cable trench to the field transmitter.
  for (const side of [-1, 1]) {
    const u = 9.1 * side;
    mat(u, -2.9, 2.73, 3.41);
    box(u, 1.37, -3.39, 2.17, 2.72, 1.76, steel);
    box(u, 2.42, -3.39, 2.33, 0.41, 1.91, rust);
    for (let i = 0; i < 4; i++) {
      const y = 0.28 + i * 0.39;
      quad([u - 0.86, y, -2.47], [u + 0.86, y, -2.47], [u + 0.86, y + 0.21, -2.47], [u - 0.86, y + 0.21, -2.47], coal);
    }
    box(u, 2.13, -2.48, 0.83, 0.08, 0.12, signal);
    bar([u, 0.41, -4.11], [side * 3.3, 0.41, -8.7], 0.22, frame);
    bar([u, 0.41, -4.11], [u, 1.01, -4.11], 0.22, frame);
  }
  cabin(14, -5, orange);
  bar([14, 3.45, -5], [14, 9, -5], 0.1, coal);
  cable([14, 8, -5], column(1, 2), 2.7);
  const pole = -15 + rnd() * 2;
  bar([pole, 0, -4], [pole, 12, -4], 0.18, frame);
  cable([pole, 11.8, -4], column(2, 2), 2.5);
  for (let i = 0; i < 3; i++) {
    box(pole, 10 + i * 0.86, -4, 2.47 - i * 0.41, 0.12, 0.16, bone);
  }
}

function works(site: SiteKit) {
  const { drum, skin, bar, box, mat, rnd, cable, quad } = site;
  const tower = (u: number, w: number, h: number, r: number, paint: string) => {
    drum(u, w, -0.45, 0.78, r + 0.61, frame);
    skin(u, w, 0.72, h - 1.1, r, r, steel, '#5e6b6b');
    skin(u, w, h - 1.1, h, r, 0.63 * r, trim);
    drum(u, w, h - 0.1, h + 0.2, 0.68 * r, frame);
    for (const level of [0.19, 0.52, 0.8]) {
      const y = level * h;
      skin(u, w, y, y + 0.92, r + 0.039, r + 0.039, paint);
      drum(u, w, y - 0.32, y, r + 0.54, frame);
      for (const dx of [-1, 1]) box(u + dx * r * 0.62, y + 0.15, w + 0.86 * r, 0.52, 0.42, 0.43, yellow);
    }
    for (const dx of [-1, 1]) {
      const x = u + dx * r * 0.36;
      bar([x, -0.08, w + r + 0.59], [x, h, w + r + 0.59], 0.11, bone);
      bar([x, h, w + r + 0.59], [x, h, w], 0.11, bone);
    }
    const left = u - r * 0.36,
      right = u + r * 0.36,
      front = w + r + 0.61;
    for (let i = 0.47; i < h; i += 0.66) {
      quad([left, i, front], [right, i, front], [right, i + 0.087, front], [left, i + 0.087, front], frame);
    }
    bar([u, h, w], [u, h + 1.27, w], 0.41, steel, 6);
    box(u, h + 1.43, w, 0.52, 0.37, 0.52, '#ff5324');
  };
  tower(-3, -10, 27, 2.45, orange);
  tower(4.5, -13, 17 + rnd() * 5, 1.81, bone);
  tower(-12.7, -6, 9 + rnd() * 3, 3.2, rust);
  cable([-3, 26, -10], [4.5, 16, -13], 2.2);
  // Return manifolds branch off the large still. Their hand wheels are accessible from the front of the court.
  for (const side of [-1, 1]) {
    const u = -11.62 + side * 1.01;
    bar([u, 1.36, -5.7], [u, 1.36, -0.07], 0.41, frame, 6);
    bar([u, 1.36, -0.18], [u, 1.36, 0.46], 0.12, trim);
    bar([u, 0, -0.74], [u, 1.39, -0.74], 0.31, rust, 6);
    const tooth = (i: number): Point => [u + 0.54 * cos((i * tau) / 8), 1.36 + 0.54 * sin((i * tau) / 8), 0.42];
    for (let i = 0; i < 8; i++) {
      bar(tooth(i), tooth(i + 1), 0.084, orange, 3);
      if (i === 0 || i === 2) bar(tooth(i), tooth(i + 4), 0.061, rust, 3);
    }
  }
  // A raised pipe rack connects the plant to the tanker bay. Its uprights leave a service passage on either side.
  for (let i = 0; i < 3; i++) {
    const z = -5.2 - i * 1.16;
    bar([-3, 6, z], [14, 6, z], 0.41, i === 2 ? orange : trim, 6);
    if (i === 0) bar([-3, 6, z], [-3, 6, -10], 0.51, steel, 6);
    bar([14, 6, z], [14, 1, z], 0.44, rust, 6);
    for (const x of [2.4, 10, 13.7]) bar([x, 6, z], [x + 0.22, 6, z], 0.53, frame, 6);
  }
  for (const x of [1.8, 10.7]) {
    box(x, 5.39, -6.37, 0.46, 0.43, 4.24, frame);
    for (const z of [-4.68, -8.04]) box(x, 2.61, z, 0.36, 5.39, 0.42, frame);
  }
  mat(14, -4.5, 5.3, 7);
  box(14, 0.81, -6.34, 3.7, 1.58, 4.3, steel);
  for (const x of [12.8, 15.2]) {
    box(x, 0.91, -2.14, 0.44, 1.81, 0.58, yellow);
    box(x, 1.3, -2.14, 0.49, 0.35, 0.63, coal);
  }
}

function siphon(site: SiteKit) {
  const { bar, box, drum, skin, tri, quad, rnd, cable } = site;
  drum(0, -11, -0.21, 0.21, 6.6, coal, 16);
  skin(0, -11, 0.25, 2.51, 5.53, 3.76, rust, orange);
  drum(0, -11, 2.48, 2.71, 4.31, frame);
  drum(0, -11, 2.61, 17.9, 1.72, steel);
  for (let i = 0; i < 8; i++) {
    drum(0, -11, 3.54 + i * 1.51, 4.24 + i * 1.51, 2.05, i % 2 ? coal : rust);
  }
  for (const s of [-1, 1]) {
    for (const end of [-1, 1]) {
      const a: Point = [s * 6, 0, -11 + end * 4],
        b: Point = [s * 3, 19, -11 + end * 2.5];
      bar(a, b, 0.76, frame);
      bar([s * 3.32, 17.2, a[2]], [s * 5.6, 1, -11 - end * 4], 0.31, orange);
      box(a[0], 0.71, a[2], 2.57, 1.47, 2.7, steel);
      bar([0, 18, -11], b, 0.54, trim);
    }
    cable([s * 3, 19, -8.5], [s * 6, 3, -7], 2.4, 0.13);
  }
  box(0, 19, -11, 8.8, 2.01, 6.42, rust);
  box(0, 20.15, -11, 9.4, 0.49, 6.74, frame);
  box(0, 19, -7.71, 5.8, 0.69, 0.22, coal);
  // The upper drill rail was torn off diagonally. Only one end of the service bridge is still supported.
  bar([3.76, 9.3, -8.22], [14.76, 0.25, -5.51], 0.42, frame);
  bar([4.18, 9.3, -12.71], [15.17, 0.25, -9.84], 0.42, frame);
  for (let i = 0; i < 13; i++) {
    const t = (i + 0.5) / 13;
    box(3.98 + t * 11, 9.37 - 9.05 * t, -10.46 + 2.81 * t, 0.86, 0.27, 4.37, i % 5 ? steel : yellow, 0, 0, -0.69);
  }
  cable([4.12, 9.81, -8.22], [15.01, 0.67, -5.51], 1.69, 0.093);
  // The drill has picked up a crown of faceted growths. A thin hot bevel runs up the lit side of each.
  for (let i = 0; i < 26; i++) {
    const a = (tau * i) / 26,
      reach = 3.2 + rnd() * 2.9;
    const h = i % 3 ? rnd() * 4.3 : rnd() * 4.5 + 3.6;
    const pt = (r: number, v: number, d: number): Point => [r * cos(a) - d * sin(a), v, -11 + r * sin(a) + d * cos(a)];
    const apex = pt(reach, 16 + h, 0);
    const root = [pt(2.75, 12, 0.39), pt(2.13, 13, 0.63), pt(1.34, 12, 0), pt(2.48, 13, -0.54)];
    for (let j = 0; j < 4; j++) tri(root[j]!, root[(j + 1) % 4]!, apex, vein[[6, 3, 1, 5][j]!]!);
    tri(pt(2.75, 12.1, 0.4), pt(2.8, 12.1, 0.34), apex, vein[7]!);
  }
  // Roots split into a red exposed rib, a dark leading face and a line of mineral teeth against the drill.
  for (let i = 0; i < 13; i++) {
    const a = (tau * i) / 13;
    const tip = 4.6 + rnd() * 13,
      length = 8.4 + rnd() * 1.88;
    const pt = (r: number, v: number, w: number): Point => [r * cos(a) - w * sin(a), v, -11 + r * sin(a) + w * cos(a)];
    const root = Math.min(length, sin(a) > 0.8 ? 7.4 : 10.3);
    const hull: Point[] = [
      [root, -0.16, 1.36],
      [root * 0.95, tip * 0.28, 1.1],
      [root * 0.74, tip * 0.75, 0.76],
      [3.32, tip, 0.41],
      [1.43, tip - 1.32, 0.07],
    ];
    let last: Point[] | undefined;
    for (const [r, h, w] of hull) {
      const ring = [pt(r + w, h, 0), pt(r, h, w), pt(r - w, h, 0), pt(r, h, -w)];
      if (last)
        for (let j = 0; j < 4; j++) {
          const k = (j + 1) % 4;
          quad(last[j]!, ring[j]!, ring[k]!, last[k]!, vein[[3, 1, 7, 2][j]!]!);
        }
      last = ring;
    }
    for (let j = 0; j < 4; j++) {
      const r = root * (0.64 + 0.15 * rnd()),
        v = 1.4 + rnd() * 5,
        d = (j - 1.5) * 0.89;
      const spike = pt(r + 0.91, v, d + 0.42);
      for (let k = 0; k < 4; k++) {
        const base = (l: number) => pt(r + cos((l * tau) / 4) * 0.79, -0.19, d + sin((l * tau) / 4) * 0.74);
        tri(base(k), base(k + 1), spike, vein[[5, 3, 1, 6][k]!]!);
      }
    }
  }
}

// The flat receiver apron leaves its centre clear for the mission's induction pad and its moving arms.
function dock(site: SiteKit) {
  const { skin, bar, box, drum, mat, stripe, cable, rnd } = site;
  drum(0, 0, -0.18, 0.079, 8.84, frame, 24);
  skin(0, 0, 0.081, 0.081, 3.09, 7.38, steel, '#39474b', 24);
  skin(0, 0, 0.089, 0.089, 3.12, 3.38, signal, coal, 24);
  skin(0, 0, 0.09, 0.09, 7.71, 8.22, yellow, coal, 24);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    box(5.34 * sin(a), 0.092, 5.34 * cos(a), 0.13, 0.021, 3.68, frame, -a);
    box(6.72 * sin(a), 0.101, 6.72 * cos(a), 0.58, 0.021, 0.23, bone, -a);
    box(3.9 * sin(a), 0.116, 3.9 * cos(a), 0.77, 0.026, 0.32, coal, -a);
    box(3.9 * sin(a), 0.137, 3.9 * cos(a), 0.58, 0.023, 0.18, signal, -a);
  }
  for (const s of [-1, 1]) {
    mat(s * 8, -8.5, 4.1, 5.9);
    box(s * 8, 1.9, -8.5, 3.3, 3.9, 4.8, steel);
    box(s * 8, 3.92, -8.5, 3.7, 0.46, 5.2, frame);
    for (const w of [-10, -7]) {
      bar([s * 8, 3.6, w], [s * 8, 9, w], 0.88, frame);
      bar([s * 8, 8.6, w], [s * 4.3, 11, w], 0.91, steel);
      bar([s * 6.6, 4, w], [s * 6.6, 8.08, w], 0.34, bone);
    }
    for (let i = 0; i < 4; i++) box(s * 8, 1.01 + i * 0.48, -6, 2.39, 0.23, 0.24, coal);
    stripe(s * 8, 3.73, -5.88, 3.5);
    box(s * 8, 6.5, -6.18, 0.34, 3.9, 0.11, signal);
    box(s * 8, 9.07, -8.54, 1.61, 0.43, 4.6, orange);
    for (const end of [-1, 1]) {
      const x = s * 12,
        z = end * 5.4;
      drum(x, z, -0.2, 0.58, 0.81, coal, 6);
      drum(x, z, 0.48, 6.21, 0.23, trim, 6);
      box(x, 5.35, z, 0.72, 1.17, 0.62, frame);
      for (const face of [-1, 1]) box(x, 5.35, z + face * 0.32, 0.42, 0.78, 0.06, signal);
      box(x, 6.06, z, 1.17, 0.2, 0.9, coal);
    }
    cable([s * 12, 5.9, -5.4], [s * 8, 8.61, -7], 1.2);
    for (let j = 0; j < 4; j++) {
      box(s * 4.37, 0.06, 9.8 + j * 3, 0.48, 0.22, 1.07, frame);
      box(s * 4.37, 0.2, 9.8 + j * 3, 0.26, 0.09, 0.74, lamp);
    }
  }
  box(0, 10.96, -8.49, 10.38, 1.42, 4.8, frame);
  box(0, 10.97, -6.03, 8.83, 0.45, 0.21, signal);
  box(0, 10.1, -8.5, 6.44, 0.37, 3.8, steel);
  // The back of the gate carries the cable trays that feed the receiver.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const u = s * (6.8 + i * 1.38);
      bar([u, 1.03, -10.71], [u, 1.03, -13.2], 0.36, frame, 6);
      bar([u, 1.03, -13.2], [u, 0, -13.2], 0.36, steel, 6);
    }
    box(s * 7.53, 1.09, -13.19, 2.26, 0.29, 0.62, yellow);
    bar([s * 5.45, 0.21, -6.1], [s * 6.9, 1.11, -8.4], 0.34, steel, 6);
  }
  const side = rnd() < 0.5 ? 1 : -1;
  site.cabin(15 * side, 0, trim);
}

// Two-ply canvas with an open entrance, sag between ribs and pegs outboard of the guy lines.
function shelter(site: SiteKit, x: number, z: number, colour: string) {
  const { quad, bar, tri } = site;
  site.store(x + 1.64, z - 2.76, 'cabinet');
  const panel = (i: number, k: number): Point => {
    const sag = i % 2 ? 0.21 : 0;
    return [
      x + [-3.2, -2.58, 0, 2.58, 3.2][k]!,
      [-0.12, 2.55, 3.41, 2.55, -0.12][k]! - (k === 2 ? 0 : sag),
      z - 4.5 + i * 1.5,
    ];
  };
  for (let i = 0; i <= 6; i++) {
    for (let k = 0; k < 4; k++) {
      const a = panel(i, k),
        b = panel(i, k + 1);
      if (i < 6) quad(a, b, panel(i + 1, k + 1), panel(i + 1, k), i === 1 && k === 2 ? rust : colour);
      if (i % 2 === 0) bar(a, b, 0.073, frame);
    }
  }
  for (const end of [0, 6]) {
    tri(panel(end, 1), panel(end, 2), panel(end, 3), colour);
    for (const side of [-1, 1]) {
      const upper = panel(end, side === 1 ? 3 : 1),
        lower = panel(end, side === 1 ? 4 : 0);
      const u = x + side * 1.17,
        w = lower[2];
      quad(lower, upper, [u, 2.55, w], [u, 0, w], colour);
      bar([u, 0, w], [u, 2.55, w], 0.081, bone);
      bar(upper, [x + side * 4, 0, w], 0.046, coal);
    }
  }
  bar([x, 3.41, z - 4.58], [x, 3.41, z + 4.58], 0.1, coal);
  bar([x - 0.92, 2.54, z + 4.49], [x + 0.92, 2.54, z + 4.49], 0.085, lamp);
}

function drop(site: SiteKit) {
  const { box, bar, mat, quad, cable, crate, rnd, cabin } = site;
  const paint = rnd() < 0.45 ? '#786848' : '#556059';
  shelter(site, -11, -3, paint);
  shelter(site, 11, -3, paint);
  cabin(0, -13, orange);
  for (const s of [-1, 1]) {
    const u = s * 5.85;
    bar([u, 0, -9], [u, 6, -9], 0.11, steel);
    box(u, 5.75, -9, 1.31, 0.71, 0.56, frame);
    box(u, 5.75, -8.68, 1.11, 0.5, 0.12, lamp);
    cable([u, 5.15, -9], [s * 10.9, 3.37, -7.51], 0.59);
    crate(s * 12, -1.4, steel);
    mat(s * 5.49, 8.6, 2.31, 4.8);
    box(s * 5.49, 0.29, 8.58, 2.06, 0.47, 4.39, steel);
    box(s * 5.49, 0.57, 8.58, 1.86, 0.17, 4.18, coal);
    for (let i = 0; i < 4; i++) box(s * 5.49, 0.7, 7.08 + i, 1.54, 0.15, 0.24, yellow);
  }
  cable([-5.85, 5.15, -9], [5.85, 5.15, -9], 0.92);
  for (let i = 1; i < 5; i++) {
    const t = i / 5;
    const x = (t - 0.5) * 11.7,
      h = 5.15 - 3.68 * t * (1 - t);
    box(x, h - 0.24, -9, 0.32, 0.52, 0.37, frame);
    box(x, h - 0.52, -9, 0.27, 0.15, 0.29, lamp);
  }
  // A dispatch aerial opposite the tripods carries a pair of broad panel antennas and a direction arm.
  const antenna = 11 + rnd() * 2;
  mat(antenna, -12, 3.8, 4.3);
  box(antenna, 1.19, -12, 2.32, 2.37, 2.24, steel);
  bar([antenna, 2.4, -12], [antenna, 11.32, -12], 0.22, frame);
  bar([antenna - 1.6, 9.2, -12], [antenna + 1.6, 9.2, -12], 0.18, frame);
  for (const s of [-1, 1]) {
    box(antenna + s * 1.51, 9.37, -12, 0.56, 3.23, 0.54, bone);
    box(antenna + s * 1.51, 8.22, -12, 0.61, 0.34, 0.58, orange);
    bar([antenna, 7.2, -12], [antenna + s * 1.51, 9.2, -12], 0.13, steel);
    cable([antenna, 8.22, -12], [antenna + s * 3.24, 0, -14.39], 0.34);
  }
  box(antenna, 11.4, -12, 0.38, 0.4, 0.41, '#ff662a');
  cable([antenna, 4.79, -12], [5.85, 5.15, -9], 0.78);
  // The wind sock identifies the camp from beyond the tent roofs.
  const u = -12.2;
  bar([u, 0, -11.4], [u, 11.4, -11.4], 0.16, bone);
  for (let i = 0; i < 5; i++) {
    const pt = (j: number, k: number): Point => {
      const r = 0.67 - j * 0.059;
      return [u + j * 0.92, 10.4 - j * j * 0.046 + r * cos((k * tau) / 6), -11.4 + r * sin((k * tau) / 6)];
    };
    for (let k = 0; k < 6; k++) quad(pt(i, k), pt(i, k + 1), pt(i + 1, k + 1), pt(i + 1, k), i % 2 ? bone : orange);
  }
  box(u, 11.61, -11.4, 0.41, 0.39, 0.41, '#ff4522');
}

// A ruptured long-haul tanker. The jib sheared off the recovery trailer and the slung load spilled on impact.
function cache(site: SiteKit) {
  const { box, bar, mat, crate, tri, rnd, cable, stripe } = site;
  const tire = (u: number, w: number, side: number) => {
    const q = (d: number): Point => [u, 1.02, w + d * side];
    bar(q(-0.39), q(0.39), 1.04, coal, 9);
    bar(q(0.33), q(0.49), 0.58, steel, 8);
    bar(q(0.45), q(0.57), 0.24, frame, 6);
  };
  // Spilled coolant fans out beneath the rupture. The far edge follows the recovery trailer's gouge.
  const spill = Array.from({ length: 19 }, (_, i): Point => {
    const a = (i * tau) / 19,
      reach = 0.72 + rnd() * 0.28;
    return [6.44 + 3.71 * reach * cos(a), 0.041, -6.79 + 5.01 * reach * sin(a)];
  });
  for (let i = 0; i < spill.length; i++)
    tri([6.44, 0.041, -6.79], spill[i]!, spill[(i + 1) % spill.length]!, i % 4 ? '#222329' : '#282932');
  for (let i = 0; i < 2; i++) {
    const dx = 10.9 + i * 2.98;
    box(dx, 0.001, 7.59, 0.58, 0.026, 7.34, '#413a35', 0.22);
    for (let k = 0; k < 6; k++) box(dx + 0.27 - k * 0.14, 0.024, 6.41 + k * 0.67, 0.49, 0.026, 0.14, frame, 0.31);
  }
  mat(0, -9, 18.4, 5, '#342e2a');
  box(0, 1.51, -9, 17.94, 0.61, 3.04, frame);
  for (const s of [-1, 1]) {
    for (const x of [-7.6, -4.83, 4.97, 7.47]) tire(x, -9 + s * 1.56, s);
  }
  box(-6.48, 2.46, -9, 4.51, 1.79, 3.68, rust);
  box(-5.9, 3.92, -9, 2.96, 1.24, 3.51, coal);
  box(-5.98, 4.66, -9, 3.54, 0.27, 3.91, frame);
  box(-8.87, 2.43, -9, 0.37, 1.08, 2.81, coal);
  for (const s of [-1, 1]) {
    box(-6, 3.95, -9 + s * 1.77, 2.58, 0.84, 0.07, '#394b50');
    box(-6.62, 3.93, -9 + s * 1.84, 0.21, 1.35, 0.15, rust);
    box(-8.91, 2.41, -9 + s * 1.51, 0.28, 0.32, 0.36, s > 0 ? lamp : frame);
  }
  bar([-3.66, 3.64, -9], [8.61, 3.64, -9], 1.87, trim, 12);
  for (const x of [-3.61, -2.95, 0.6, 5.24, 8.06])
    bar([x, 3.64, -9], [x + 0.45, 3.64, -9], 1.96, x > 0 ? rust : frame, 12);
  box(2.33, 5.67, -9, 5.2, 0.37, 1.32, frame);
  box(2.31, 3.5, -7.12, 3.62, 0.96, 0.17, coal);
  stripe(2.31, 3.47, -7.02, 3.1);
  // An offset black scar and outturned shell fragments at the rupture.
  box(6.38, 3.39, -7.17, 1.31, 1.08, 0.26, coal);
  for (let i = 0; i < 8; i++) {
    const p = (j: number): Point => [6.38 + 0.77 * sin((j * tau) / 8), 3.39 + 0.62 * cos((j * tau) / 8), -7.13];
    tri(
      p(i),
      p(i + 1),
      [6.38 + 1.23 * sin((i * tau) / 8), 3.51 + cos((i * tau) / 8), -6.19 + rnd() * 0.48],
      i % 2 ? steel : frame,
    );
  }
  box(13, 0.76, 1.5, 3.12, 0.89, 8.52, steel);
  box(13, 1.26, 1.5, 3.54, 0.22, 8.91, frame);
  for (const x of [11.3, 14.7]) {
    for (const z of [-1.2, 4]) bar([x - 0.26, 0.67, z], [x + 0.26, 0.67, z], 0.74, coal, 8);
  }
  crate(13, 3.85, rust, 1.39);
  bar([13, 1, 0], [13, 4.6, 0], 0.81, frame);
  bar([13, 4.14, 0], [6.7, 0.22, 1.74], 0.45, yellow);
  cable([13, 4.69, 0], [6.7, 0.23, 1.74], 0.96);
  const drumX = -12.78;
  mat(drumX, -3.74, 5.2, 6.74);
  for (const dx of [-1, 1]) {
    for (const dz of [-1, 1]) {
      const x = drumX + dx * 1.12,
        z = -3.74 + dz * 1.36;
      site.drum(x, z, 0.021, 1.97, 0.86, dz > 0 ? rust : steel, 8);
      site.drum(x, z, 1.57, 1.88, 0.89, dx === dz ? yellow : coal, 8);
      site.drum(x, z, 1.91, 2.08, 0.74, frame, 8);
    }
  }
  for (let i = 0; i < 22; i++) {
    box(
      6 + rnd() * 4,
      rnd() * 0.13,
      -5 + rnd() * 11,
      0.28 + rnd() * 0.87,
      0.26,
      0.45,
      i % 4 ? frame : rust,
      rnd() * tau,
      0.13,
      rnd() * 0.62,
    );
  }
}

// Stagger the field barriers by one service bay so each side has a different covered approach.
function verge(site: SiteKit, kind: string) {
  const { box, wall, crate, bar, rnd } = site;
  const colour = kind === 'dock' ? signal : kind === 'siphon' ? '#ff7156' : lamp;
  const outer = 12 + rnd() * 1.5;
  for (const s of [-1, 1]) {
    const x = s * (kind === 'drop' ? 10.3 : 8.35 + rnd() * 1.1);
    const w = outer + s * (kind === 'dock' || kind === 'cache' ? 1.4 : 3);
    if (kind === 'cache' && s < 0) {
      // The cable barrier failed, leaving the two lower posts canting in the direction of travel.
      box(x, 0.53, w, 3.4, 0.71, 0.69, frame, 0.31, 0.12, -0.24);
      box(x + 2.7, 0.32, w + 1.44, 1.1, 0.81, 0.72, steel, 0.64, 0.1, -0.45);
    } else if (kind !== 'siphon' || s > 0) wall(x, w);
    else {
      for (let j = 0; j < 11; j++) {
        const u = x + (rnd() - 0.5) * 4.32,
          v = w + (rnd() - 0.5) * 2.73;
        const apex: Point = [u + 0.74, 0.94 + rnd() * 3.82, v - 1.4];
        const pt = (k: number): Point => [u + cos((k * tau) / 5) * 0.77, -0.16, v + sin((k * tau) / 5) * 0.68];
        for (let k = 0; k < 5; k++) site.tri(pt(k), pt(k + 1), apex, vein[[4, 7, 3, 1, 2][k]!]!);
      }
    }
    const offset = (kind === 'drop' ? 14.5 : 14.87) * s;
    const high = rnd() > 0.46;
    const end = kind === 'drop' ? 5.7 + rnd() * 1.23 : (kind === 'cache' ? 8.91 : 6.6) + rnd() * 4.03;
    crate(offset, end, high ? rust : steel);
    if (s > 0) site.store(offset - s * 1.84, end, kind === 'cache' ? 'safe' : 'locker');
    else crate(offset - s * 1.84, end, steel);
    if (high) crate(offset, end, frame, 0.99);
    const u = s * (kind === 'drop' ? 8.71 : 6.18);
    const h = 2.73 + rnd() * 1.65;
    bar([u, -0.23, 19.31], [u, h, 19.31], 0.108, frame);
    box(u, 0.56, 19.31, 0.49, 1.24, 0.49, steel);
    box(u, h, 19.31, 0.91, 0.58, 0.42, coal);
    box(u, h, 19.54, 0.71, 0.31, 0.08, colour);
    box(u, 1.14, 19.31, 0.55, 0.24, 0.55, yellow);
    for (let i = 0; i < (kind === 'cache' ? 12 : 5); i++) {
      box(
        s * (5.1 + rnd() * 7.91),
        0.04,
        16.9 + rnd() * 2.1,
        0.14 + rnd() * 0.57,
        0.12,
        0.21,
        i % 3 ? frame : steel,
        rnd() * 3,
        rnd() * 0.24,
      );
    }
  }
  if (kind === 'relay' || kind === 'works' || kind === 'siphon') {
    const x = 5.32,
      z = 2 + rnd() * 3.2;
    box(x, 0.21, z, 1.76, 0.53, 1.26, frame);
    box(x, 1.09, z, 1.43, 1.41, 0.81, steel);
    box(x, 1.5, z + 0.45, 1.31, 0.86, 0.28, coal);
    box(x, 1.51, z + 0.6, 0.92, 0.47, 0.06, '#2e635e');
    for (let i = 0; i < 3; i++)
      box(x - 0.16 + i * 0.1, 1.65 - i * 0.13, z + 0.64, 0.47 + i * 0.17, 0.041, 0.025, signal);
    box(x, 1.09, z + 0.51, 1.45, 0.16, 0.49, trim);
    box(x, 1.97, z, 1.61, 0.14, 1.37, yellow);
    for (let i = 0; i < 5; i++) box(x - 0.44 + i * 0.21, 0.69, z + 0.41, 0.11, 0.31, 0.045, coal);
  }
}

/** Build a facility on a level 25 m radius pad, with its entrance along (-sin(angle), cos(angle)). */
export function drawSite(g: G, kind: string, x: number, y: number, z: number, angle: number, seed: number): void {
  const site = siteKit(g, x, y, z, angle, seed);
  switch (kind) {
    case 'relay':
      relay(site);
      break;
    case 'works':
      works(site);
      break;
    case 'siphon':
      siphon(site);
      break;
    case 'dock':
      dock(site);
      break;
    case 'drop':
      drop(site);
      break;
    case 'cache':
      cache(site);
      break;
    default:
      throw new Error('Unknown Operations facility ' + kind);
  }
  verge(site, kind);
}
