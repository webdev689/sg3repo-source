// Walk past a series of rooms seen through cut-outs in the hull. Each compartment
// goes back into the wall. The rail stays on the collision line through its length.
import type { G, Point } from '../render/g.ts';
import type { Stop } from '../passages.ts';
import { torn } from './tornRoof.ts';
import { skin } from './skins.ts';
import { stamp } from './stamps.ts';
import { spike } from './crystal.ts';
import { seal, plate, brass, verdigris, abyss, bone } from './insignia.ts';
import { TAU, cold, copper, iron, edge, steel, seed, black, dark, warm, wire } from './kit.ts';
import { circuits } from './ductTrim.ts';

function wall(g: G, a: Stop, b: Stop, sign: number) {
  const z = (a.z + b.z) * 0.5;
  const at = (u: number, h: number, d: number): Point => [a.x + sign * (a.r + d), a.y + h, z + sign * u];
  const box = (u: number, h: number, d: number, w: number, height: number, depth: number, c: string) =>
    g.box(...at(u, h, d), depth, height, w, c);
  const panel = (u: number, h: number, d: number, w: number, height: number, p: OffscreenCanvas) =>
    g.tile(
      p,
      at(u - w / 2, h + height / 2, d),
      at(u + w / 2, h + height / 2, d),
      at(u + w / 2, h - height / 2, d),
      at(u - w / 2, h - height / 2, d),
    );
  return { at, box, panel, span: (a.z - b.z) / 2 };
}
type Bay = ReturnType<typeof wall>;

function frame(g: G, { at, box, panel, span }: Bay, hue: string) {
  for (const j of [-1, 1]) {
    const x = j * (span - 0.11);
    panel((j * span) / 2, 2.41, 1.7, span + 0.02, 4.29, skin('wall', 0));
    box(x, 2.45, 0.88, 0.22, 4.27, 1.91, iron);
    box(x, 2.38, -0.03, 0.14, 3.83, 0.116, plate);
    box(x, 2.84, -0.099, 0.071, 1.14, 0.021, hue);
    for (const v of [1.08, 3.85]) box(x, v, -0.084, 0.158, 0.096, 0.032, brass);
    // The sills end inside the posts, clear of their outer faces.
    box(0, 2.42 + j * 2.014, 0.78, span * 2 - 0.02, 0.22, 1.86, plate);
    box(0, 2.42 + j * 1.92, 0.23, span * 2 - 0.02, 0.196, 0.49, black);
    box(0, 2.42 + j * 1.76, 0.35, span * 1.87, 0.082, 0.15, hue);
  }
  for (const y of [0.84, 1.09]) g.rod(at(-span, y, 0), at(span, y, 0), 0.043, y === 1.09 ? brass : steel, 6);
  for (let u = -span + 0.28; u < span; u += 1.11) box(u, 0.762, 0.015, 0.068, 0.79, 0.075, iron);
}

function triage(g: G, { at, box, panel, span }: Bay, sign: number) {
  const r = seed(831 + sign);
  if (sign > 0) {
    // One harness cut loose. A flat trace on the monitor still glows.
    for (const x of [-1.94, 1.45]) {
      box(x, 1.08, 0.88, 2.36, 0.17, 0.81, iron);
      box(x, 1.21, 0.81, 2.18, 0.136, 0.74, '#899886');
      for (const s of [-1, 1]) {
        box(x + s * 0.93, 0.85, 0.88, 0.12, 0.52, 0.55, steel);
        box(x + s * 0.94, 1.31, 0.88, 0.17, 0.13, 0.72, steel);
      }
      for (const off of [-0.63, 0.23, 0.63]) box(x + off, 1.29, 0.82, 0.068, 0.046, 0.76, '#633f39');
      box(x - 0.68, 1.34, 0.79, 0.46, 0.09, 0.58, '#646f6c');
      if (x < 0) wire(g, [at(x + 0.21, 1.32, 0.61), at(x + 0.35, 1.17, 0.27), at(x + 0.62, 0.86, 0.28)], 0.033, copper);
      box(x, 2.66, 1.45, 1.16, 0.82, 0.41, black);
      panel(x, 2.66, 1.239, 1.05, 0.7, skin('screen', 2));
      box(x, 2.74, 1.233, 0.98, 0.016, 0.006, x < 0 ? '#ff774a' : cold);
      // Tubes lead to the vacant cot, the last fitting just above it.
      for (let i = 0; i < 3; i++) {
        const d = i * 0.082;
        wire(
          g,
          [
            at(x - 0.91 + d, 3.94, 0.56),
            at(x - 0.87 + d, 3.11, 0.44),
            at(x - 0.98 + d, 2.12, 0.45),
            at(x - 0.56 + d, 1.68, 0.87),
          ],
          0.018,
          i === 0 ? steel : black,
        );
      }
      box(x, 3.53, 0.82, 1.47, 0.15, 0.39, dark);
      box(x, 3.43, 0.82, 1.29, 0.038, 0.32, cold);
    }
    // Clamps, reflection and two remaining fragments of safety glass.
    for (const u of [-2.34, -1.05]) {
      box(u, 2.41, 0.056, 0.046, 2.55, 0.049, edge);
      for (const h of [1.22, 3.48]) box(u, h, 0.036, 0.157, 0.102, 0.061, steel);
    }
    g.quad(at(-2.31, 1.1, 0.06), at(-1.09, 1.1, 0.06), at(-1.09, 2.34, 0.06), at(-2.31, 2.88, 0.06), '#2e4653');
    g.tri(at(-2.25, 2.78, 0.048), at(-2.14, 2.67, 0.048), at(-1.37, 1.26, 0.048), '#536470');
    panel(-1.7, 1.82, 0.042, 0.92, 1.37, stamp(1));
  } else {
    // Rows of closed transit drawers. One is open and empty.
    for (let j = -1; j <= 1; j++)
      for (let k = 0; k < 3; k++) {
        const x = j * 1.91,
          y = 1.15 + 0.87 * k;
        const open = j === 0 && k === 1;
        box(x, y, 0.92, 1.87, 0.85, 1.54, dark);
        box(x, y, 0.13, 1.69, 0.71, 0.065, open ? black : steel);
        box(x, y, 0.08, 1.56, 0.56, 0.046, open ? black : plate);
        if (open) {
          box(x, y - 0.24, 0.026, 1.48, 0.095, 0.19, iron);
          panel(x, y - 0.15, -0.002, 1.32, 0.51, stamp(1));
        } else {
          box(x, y, 0.034, 0.49, 0.11, 0.061, black);
          box(x, y, 0.005, 0.37, 0.071, 0.063, edge);
          box(x - 0.53, y + 0.14, 0.046, 0.134, 0.068, 0.052, r() > 0.32 ? cold : '#e47443');
        }
      }
  }
  for (let j = -span + 0.52; j < span; j += 0.41) box(j, 4.04, 0.125, 0.27, 0.074, 0.09, r() > 0.68 ? edge : black);
}

function pump(g: G, { at, box, panel }: Bay, sign: number) {
  if (sign > 0) {
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.89;
      const r = i % 2 ? 0.23 : 0.31;
      g.rod(at(x, 0.61, 1.09), at(x, 4.12, 1.09), r, i % 2 ? iron : copper, 8);
      for (let j = 0; j < 5; j++) {
        const y = 0.72 + 0.73 * j;
        g.rod(at(x, y, 1.09), at(x, y + 0.11, 1.09), r + 0.054, plate, 8);
        g.rod(at(x, y + 0.11, 1.09), at(x, y + 0.139, 1.09), r + 0.056, j === 2 ? warm : steel, 8);
      }
      box(x, 1.38, 0.85, 0.45, 0.29, 0.48, dark);
      panel(x, 1.38, 0.6, 0.4, 0.26, skin('screen', 1));
    }
    for (const h of [1.2, 3.67]) g.rod(at(-2.2, h, 0.34), at(2.2, h, 0.34), 0.12, iron, 8);
  } else {
    // A separate rotor turns behind the static grille and six bearing bolts.
    g.rod(at(0, 2.37, 0.27), at(0, 2.37, 1.55), 1.68, copper, 18);
    g.rod(at(0, 2.37, 0.23), at(0, 2.37, 0.27), 1.52, black, 18);
    for (let j = 0; j < 18; j++) {
      const t = (j * TAU) / 18;
      const x = Math.cos(t),
        y = Math.sin(t);
      if (j % 3 === 0) g.rod(at(x * 1.61, 2.37 + y * 1.61, 0.15), at(x * 1.61, 2.37 + y * 1.61, 0.3), 0.065, steel, 6);
      if (j % 2 === 0)
        g.rod(at(x * 0.36, 2.37 + y * 0.36, 0.009), at(x * 1.57, 2.37 + y * 1.57, 0.009), 0.034, edge, 5);
    }
    g.rod(at(0, 2.37, -0.038), at(0, 2.37, 0.25), 0.37, iron, 9);
    g.rod(at(0, 2.37, -0.046), at(0, 2.37, -0.03), 0.27, brass, 9);
    for (const side of [-1, 1]) {
      box(1.91 * side, 2.38, 0.72, 0.41, 3.44, 1.16, dark);
      for (let j = 0; j < 10; j++) box(1.91 * side, 1.3 + 0.22 * j, 0.096, 0.32, 0.062, 0.12, j % 4 ? edge : warm);
    }
  }
}

function isolation(g: G, { at, box, panel }: Bay, sign: number, last: boolean) {
  const random = seed(last ? 893 : 220);
  for (let k = -1; k <= 1; k++) {
    const x = k * 1.4;
    const burst = last && k === sign;
    box(x, 2.34, 1.57, 1.31, 3.46, 0.22, abyss);
    for (const m of [-1, 1]) {
      box(x + m * 0.6, 2.3, 0.36, 0.097, 3.02, 0.65, iron);
      box(x + m * 0.51, 2.38, 0.55, 0.037, 2.61, 0.042, burst ? '#d74239' : cold);
      box(x, 2.37 + m * 1.24, 0.89, 1.11, 0.35, 1.09, plate);
      box(x, 2.37 + m * 1.24, 0.34, 0.95, 0.125, 0.059, black);
      box(x, 2.37 + m * 1.24, 0.29, 0.62, 0.064, 0.055, burst ? '#ff5a4a' : verdigris);
    }
    if (!burst) {
      // A fogged viewport. The streak is fixed to the glass at every angle.
      box(x, 2.32, 0.19, 1.09, 2.13, 0.046, last ? '#2b3b48' : '#3c6271');
      for (let j = 0; j < 6; j++) box(x - 0.49 + 0.18 * j, 2.24, 0.143, 0.014, 1.44 + 0.49 * random(), 0.03, steel);
      g.quad(
        at(x - 0.49, 3.31, 0.12),
        at(x - 0.24, 3.31, 0.12),
        at(x + 0.47, 1.39, 0.12),
        at(x + 0.22, 1.39, 0.12),
        last ? '#415461' : '#567480',
      );
      if (k === 0) panel(x, 2.44, 0.11, 0.76, 1.57, stamp(1));
    } else {
      for (let i = 0; i < 13; i++) {
        const pt = at(x + random() * 0.74 - 0.39, 1.35, 0.37 + random() * 0.5);
        spike(
          g,
          ...pt,
          random() * 1.36 + 0.58,
          0.14 + 0.09 * random(),
          -sign * random() * 0.38,
          0.34 * random() - 0.17,
          random,
        );
      }
      for (let i = 0; i < 6; i++) {
        const h = 1.42 + random() * 1.46;
        const side = i % 2 ? 1 : -1;
        g.tri(
          at(x + side * 0.53, h, 0.07),
          at(x + side * 0.53, h + 0.28, 0.07),
          at(x + side * 0.21, h + 0.06, -0.044),
          bone,
        );
      }
    }
  }
  for (let j = 0; j < 9; j++) box(-1.74 + 0.43 * j, 3.92, 0.17, 0.33, 0.081, 0.17, last && j > 5 ? black : cold);
}

function shrine(g: G, { at, box, panel, span }: Bay, sign: number) {
  const r = seed(435 + sign);
  panel(0, 2.47, 1.21, 2.81, 2.81, skin('badge', 0));
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = side * (span - 0.48 - 0.19 * j),
        h = 2.92 - j * 0.37;
      g.rod(at(x, 0.76, 0.59), at(x, 0.76 + h, 0.59), 0.095, j % 2 ? plate : brass, 7);
      g.rod(at(x, 0.76 + h, 0.59), at(x, 0.83 + h, 0.59), 0.101, warm, 7);
    }
    wire(
      g,
      [at(side * 2.37, 3.94, 0.36), at(side * 1.7, 3.43, 0.29), at(side * 0.59, 3.36, 0.18), at(0, 3.89, 0.48)],
      0.048,
      copper,
    );
  }
  for (let i = 0; i < 36; i++) {
    const x = (r() - 0.5) * (span * 2 - 0.7);
    const h = i === 0 ? 2.65 : 0.14 + Math.pow(r(), 3) * 1.24;
    spike(g, ...at(x, 0.7, 0.74 + r() * 0.52), h, h * 0.12 + 0.065, -sign * r() * 0.62, r() - 0.5, r);
  }
  for (let j = 0; j < 8; j++) {
    const u = r() * 3.8 - 1.9;
    const v = u * 0.73;
    wire(
      g,
      [
        at(u, 0.68, 0.36),
        at(v, 1.28, 0.13),
        at(v + 0.49, 2.36, 0.27),
        at(u - 0.081, 3.18, 0.15),
        at(u * 0.5, 4.27, 0.46),
      ],
      0.018 + r() * 0.038,
      '#742337',
    );
  }
  for (let k = -2; k <= 2; k++) box(k * 0.41, 1.18, 0.089, 0.31, 0.12, 0.15, k === 0 ? bone : brass);
}

/** One side room. Behind the rail is 1.7 metres of equipment and a solid back. */
export function recess(g: G, a: Stop, b: Stop, side: number, id: number) {
  const bay = wall(g, a, b, side);
  frame(g, bay, circuits[id]!.hue);
  if (id === 0) {
    triage(g, bay, side);
    if (side === 1)
      g.rod([a.x + 1.23, a.y + 4.32, (a.z + b.z) / 2], [a.x + 1.23, a.y + 4.83, (a.z + b.z) / 2], 0.062, copper, 6);
  }
  if (id === 1) pump(g, bay, side);
  if (id === 2) isolation(g, bay, side, a.z < 100);
  if (id === 3) {
    shrine(g, bay, side);
    if (side === 1) {
      const z = (a.z + b.z) / 2;
      if (torn(z)) return;
      const r = seed(149);
      // A shallow, gilded rib cage over the funerary alcoves.
      for (let j = -2; j <= 2; j++) {
        for (const k of [-1, 1]) {
          const start: Point = [a.x + k * (a.r - 0.08), a.y + 3.87, z + j * 1.08];
          const mid: Point = [a.x + k * 2.5, a.y + 4.26, z + j * 1.08 - 0.26];
          const end: Point = [a.x, a.y + 4.65, z + j * 1.08 - 0.49];
          wire(g, [start, mid, end], 0.123, j % 2 ? iron : brass);
          for (let i = 0; i < 3; i++) spike(g, mid[0] + r() - 0.5, mid[1], mid[2], -r() * 0.43, 0.1, k * 0.17, 0.22, r);
        }
      }
      g.rod([a.x, a.y + 4.51, z], [a.x, a.y + 4.83, z], 0.048, brass);
      seal(g, a.x, a.y + 4.17, z, 0.43);
    }
  }
}

/** The fan and the drops are the only moving physical parts in the side rooms. */
export function liveBay(g: G, a: Stop, b: Stop, id: number, t: number, steady: boolean) {
  const time = steady ? 0 : t;
  const z = (a.z + b.z) * 0.5;
  const hue = circuits[id]!.hue;
  for (const s of [-1, 1]) {
    const { at } = wall(g, a, b, s);
    g.glow(...at(0, 4.01, -0.03), 2.13, hue, 0.24);
    g.glow(...at(0, 1.06, -0.07), 1.57, hue, 0.13);
    if (id === 1 && s === -1) {
      // Rotor coasts, binds, then jerks ahead as the motor catches.
      for (let j = 0; j < 7; j++) {
        const phase = (j * TAU) / 7 + time * 1.28 + 0.47 * Math.sin(time * 3.6);
        const p = (a: number, r: number, d: number) => at(Math.cos(a) * r, 2.37 + Math.sin(a) * r, d);
        g.quad(
          p(phase, 0.31, 0.15),
          p(phase + 0.06, 1.48, 0.092),
          p(phase + 0.42, 1.46, 0.13),
          p(phase + 0.25, 0.33, 0.17),
          j === 2 ? brass : steel,
        );
      }
    } else if (id === 3 || (id === 2 && a.z < 100)) {
      g.glow(...at(id === 2 ? s * 1.4 : 0, 2.11, 0.01), 2.3, '#f54231', 0.29 + Math.sin(time * 1.4) * 0.065);
    }
  }
  if (!steady && id === 0) {
    // A drip rail hangs over the drag mark.
    const elapsed = t % 2.72;
    if (elapsed < 0.94) {
      const y = a.y + 4.32 - 4.9 * elapsed * elapsed;
      g.rod([a.x + 1.23, y, z], [a.x + 1.23, y + 0.084, z], 0.016, '#9b2f23', 4);
    }
  }
  if (Math.abs(g.cam.z - z) < 8) {
    const energy = 1 - Math.abs(g.cam.z - z) / 8;
    g.light(
      a.x + (id === 1 ? -1.73 : id === 2 ? 1.49 : 0),
      a.y + 2.48,
      z,
      hue,
      energy * (0.4 + 0.04 * Math.sin(time * 2.19)),
      5.4,
    );
  }
}
