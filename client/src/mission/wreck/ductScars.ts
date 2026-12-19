// Locations correspond to the six types of structural noise in passages.rs.
// Each cue belongs to a physical surface seen a step past the trigger.
// A second walk past the damage never replays an impact.
import type { G, Point } from '../render/g.ts';
import { section, runs } from '../passages.ts';
import { spike } from './crystal.ts';
import { plate, brass, verdigris } from './insignia.ts';
import { black, cold, copper, dark, edge, iron, steel, warm, seed, wire, TAU } from './kit.ts';
import { stamp } from './stamps.ts';

const sources = [
  [417, -1, 'hullFlex'],
  [395, 1, 'looseGlass'],
  [372, -1, 'blindTap'],
  [345, 1, 'wireSnap'],
  [319, -1, 'nestRustle'],
  [265, 1, 'hatchDrag'],
  [249, -1, 'looseGlass'],
  [215, 1, 'hullFlex'],
  [177, -1, 'wireSnap'],
  [156, 1, 'blindTap'],
  [129, -1, 'hatchDrag'],
  [102, 1, 'nestRustle'],
  [54, 1, 'hullFlex'],
  [29, -1, 'blindTap'],
  [-7, 1, 'looseGlass'],
  [-30, -1, 'hullFlex'],
] as const;

// Avoid bridging a crease in the wall with a single flat panel. Keep the
// nominal speaker just in front and mount behind it on the same flat.
function plane(at: number) {
  const z = at - 1.4;
  for (const run of runs)
    for (let i = 1; i < run.length; i++) {
      const high = run[i - 1]!.z,
        low = run[i]!.z;
      if (z <= high && z > low) return Math.max(low + 1.21, Math.min(high - 1.21, z));
    }
  return z;
}
// Horizontal follows the local wall on an incline. Positive depth is always inboard.
function mount(z: number, s: number) {
  const v = section(z)!;
  const w = section(z - 0.25)!;
  const tangent = 4 * (v.x - w.x + s * (v.r - w.r));
  const scale = 1 / Math.hypot(1, tangent);
  // A steep diagonal projects a cabinet into the approach to the turn.
  // Limit its depth there, including its grille and all the inset details.
  const depth = Math.min(1, 1.8 * scale);
  return (u: number, y: number, d: number): Point => {
    const t = u * s * scale;
    return [v.x + s * (v.r - d * depth) + t * tangent, v.y + y + 4 * t * (v.y - w.y), z + t];
  };
}

function cabinet(g: G, [z, s, kind]: (typeof sources)[number]) {
  const center = plane(z);
  const v = section(center)!;
  const at = mount(center, s);
  const random = seed(z * 449);
  const sheet = (x: number, y: number, w: number, h: number, d: number, tone: string | number) => {
    const a = at(x - w * 0.5, y + h * 0.5, d),
      b = at(x + w * 0.5, y + h * 0.5, d),
      c = at(x + w * 0.5, y - h * 0.5, d),
      p = at(x - w * 0.5, y - h * 0.5, d);
    if (typeof tone === 'number') g.tile(stamp(tone), a, b, c, p);
    else g.quad(a, b, c, p, tone);
  };
  const plateEdge = (x: number, y: number, w: number, h: number, d: number, c: string) => {
    sheet(x, y, w, h, d, c);
    for (const i of [-1, 1]) {
      const u = x + (i * w) / 2,
        h0 = y - h / 2,
        h1 = y + h / 2;
      g.quad(at(u, h0, 0), at(u, h0, d), at(u, h1, d), at(u, h1, 0), dark);
      const r = y + (i * h) / 2,
        l = x - w / 2,
        t = x + w / 2;
      g.quad(at(l, r, 0), at(l, r, d), at(t, r, d), at(t, r, 0), i === 1 ? steel : black);
    }
  };
  const dropout = (h: number, d: number, color: string) => {
    const a = at(0, h, d);
    for (let i = 0; i < 12; i++) {
      const x = v.x + s * (v.r - 0.25 - random() * 0.79),
        z = center + (random() - 0.5) * 0.92;
      const f = section(z)!;
      const px = Math.max(f.x - f.r + 0.1, Math.min(f.x + f.r - 0.1, x));
      const y = f.y + 0.036,
        size = 0.014 + random() * 0.042;
      g.tri([px, y, z], [px + size, y + 0.02, z + size * 0.35], [px + size * 0.41, y, z - size * 1.3], color);
    }
    wire(g, [a, at(0.04, h - 0.46, d), at(0.19, h - 0.73, d + 0.012), at(0.21, h - 0.98, d)], 0.019, black);
  };
  if (kind === 'hullFlex') {
    // A buckled strut. The narrow seam behind it is too hot to touch.
    const infected = z < 100;
    const c = infected ? '#f0684b' : '#ffc190';
    let p = at(-0.47, 0.32, 0.102);
    for (let i = 1; i <= 8; i++) {
      const x = -0.52 + (1.05 * i) / 8 + (random() - 0.5) * 0.28;
      const y = 0.32 + i * 0.393;
      const q = at(x, y, 0.113);
      g.rod(p, q, 0.071, black, 5);
      g.rod([p[0] - s * 0.09, p[1], p[2]], [q[0] - s * 0.09, q[1], q[2]], 0.025, c, 4);
      if (i < 8) {
        const side = i % 3 === 0 ? -1 : 1;
        const point = at(x + side * (0.37 + random() * 0.39), y + random() * 0.34, 0.027);
        g.tri(p, q, point, i % 2 ? dark : iron);
        g.tri(q, at(x + 0.032 * side, y + 0.05, 0.123), point, steel);
        if (infected && i % 2 === 0) {
          const tip = at(x + 0.27 * side, y, 0.163);
          spike(g, ...p, 0.36, 0.061, tip[0] - p[0], tip[2] - p[2], random);
        }
      }
      p = q;
    }
    return;
  }
  if (kind === 'wireSnap') {
    plateEdge(0, 2.15, 1.01, 1.72, 0.099, black);
    sheet(0, 2.29, 0.92, 1.32, 0.114, 11);
    sheet(0, 1.42, 0.91, 0.09, 0.115, 12);
    for (let k = 0; k < 4; k++) {
      const u = (k - 1.5) * 0.13;
      wire(
        g,
        [at(u, 1.39, 0.113), at(u + 0.05, 0.95, 0.19), at(u - 0.17, 0.62, 0.134), at(u - 0.21, 0.25, 0.21)],
        0.03,
        k === 1 ? copper : black,
      );
    }
    dropout(2.48, 0.161, copper);
    return;
  }
  if (kind === 'looseGlass') {
    plateEdge(0, 1.76, 1.67, 1.71, 0.119, black);
    sheet(0, 1.76, 1.54, 1.59, 0.125, edge);
    sheet(0, 1.76, 1.37, 1.44, 0.131, '#193241');
    sheet(0, 1.76, 1.3, 1.37, 0.134, 10);
    for (let j = 0; j < 8; j++) {
      const t = (TAU * j) / 8;
      const p = at(-0.18, 1.75, 0.157);
      const mid = at(-0.18 + Math.cos(t) * 0.22, 1.75 + Math.sin(t) * 0.25, 0.169);
      const q = at(Math.cos(t + 0.18) * 0.67, 1.75 + Math.sin(t + 0.18) * 0.63, 0.14);
      g.tri(p, mid, at(-0.18, 1.81, 0.151), black);
      g.tri(q, mid, at(-0.19 + Math.cos(t) * 0.19, 1.74 + Math.sin(t) * 0.25, 0.169), steel);
    }
    dropout(1.84, 0.188, cold);
    return;
  }
  const grille = kind === 'nestRustle';
  const shutter = kind === 'hatchDrag';
  const top = grille ? 2.84 : 1.58;
  const h = grille ? 1.22 : 2.49;
  plateEdge(0, top, 1.66, h, 0.129, iron);
  sheet(0, top, 1.54, h - 0.12, 0.133, black);
  if (grille) {
    sheet(0, top, 1.41, 0.87, 0.138, 1);
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) * 0.159;
      const broken = i > 5 && i < 8;
      const a = at(u, top + 0.51, 0.176),
        b = at(u + (broken ? 0.14 : 0.02), top - (broken ? 0.05 : 0.51), broken ? 0.192 : 0.161);
      g.rod(a, b, 0.029, i % 2 ? steel : iron, 5);
    }
    for (let i = 0; i < 5; i++) {
      const u = 0.27 + random() * 0.34;
      wire(
        g,
        [
          at(0.34, top - 0.21, 0.206),
          at(u, top - 0.85, 0.168),
          at(u - 0.17, top - 1.23, 0.099),
          at(0.22 + random() * 0.62, top - random() * 1.02 - 1.35, 0.104),
        ],
        0.019 + random() * 0.016,
        '#6f1d2d',
      );
    }
    sheet(-0.57, 2.37, 0.26, 0.056, 0.233, '#ff6a43');
  } else {
    const lamp = shutter ? warm : '#ff6344';
    for (const i of [-1, 1]) {
      const gap = shutter ? 0.052 : 0.01;
      const x = (0.35 + gap) * i;
      sheet(x, top, 0.69, h - 0.19, 0.146, plate);
      sheet(x, top + 0.08, 0.55, h - 0.48, 0.154, dark);
      sheet(x, top - 0.52, 0.47, 0.71, 0.161, iron);
      sheet(x, top + 0.36, 0.48, 0.59, 0.161, shutter ? 10 : '#243340');
      sheet(x, top - 0.17, 0.17, 0.051, 0.169, shutter ? verdigris : lamp);
      if (!shutter && i < 0) sheet(x, top + 0.26, 0.48, 1.11, 0.181, 1);
      g.rod(at(x - 0.14 * i, top - 0.37, 0.186), at(x - 0.14 * i, top - 0.78, 0.186), 0.039, edge, 6);
    }
    sheet(0, top + 1.17, 1.6, 0.12, 0.17, 12);
    sheet(0, top + 0.93, 0.66, 0.054, 0.171, lamp);
    sheet(0, top - 1.12, 1.52, 0.094, 0.178, brass);
  }
}

export function scars(g: G, start: number, end: number) {
  for (const item of sources) if (item[0] - 1.4 <= start && item[0] - 1.4 > end) cabinet(g, item);
}

// Only the arc is transient. Crossings follow the room's high-water mark.
// The effect clock runs out if a player stops on the trigger plane.
const arcs = new WeakMap<G, { progress: number; station: number; time: number }>();
export function faultLights(g: G, t: number, steady: boolean, furthestZ: number) {
  let arc = arcs.get(g);
  if (!arc || arc.progress < furthestZ || t < arc.time) {
    arc = { progress: furthestZ, station: 0, time: -1 };
    arcs.set(g, arc);
  }
  const last = arc.progress;
  arc.progress = furthestZ;
  for (const [z, s, kind] of sources) {
    if (Math.abs(g.cam.z - z) > 12) continue;
    const at = mount(plane(z), s);
    const flex = kind === 'hullFlex',
      sparks = kind === 'wireSnap';
    if (kind === 'looseGlass') continue;
    const vent = kind === 'nestRustle';
    const tint = (flex && z > 100) || kind === 'hatchDrag' ? warm : sparks ? cold : '#ff6442';
    const pt = vent ? at(-0.57, 2.37, 0.275) : at(0, flex ? 2.11 : sparks ? 1.45 : 2.51, 0.28);
    const q = steady ? 0.65 : 0.54 + 0.27 * Math.sin(t * 3 + z);
    if (sparks && last > z && furthestZ <= z && furthestZ >= z - 3 && !steady) {
      arc.station = z;
      arc.time = t;
    }
    const trigger = !steady && arc.station === z ? Math.max(0, 1 - (t - arc.time) / 0.38) : 0;
    const power = sparks ? trigger * 0.55 : 0.49 * q;
    g.glow(...pt, 2.21, tint, power * 0.67);
    if (!steady && sparks && trigger > 0) {
      for (let j = 0; j < 9; j++) {
        const k = (1 - trigger) * (0.58 + j * 0.05);
        const x = pt[0] - s * k * 0.67,
          y = pt[1] + 0.21 * k - 1.1 * k * k,
          v = pt[2] + 0.51 * k * Math.sin(j * 2);
        g.rod([x, y, v], [x + s * 0.052, y + 0.064 * k, v], 0.008, j % 2 ? cold : warm, 3);
      }
    }
    const fade = Math.max(0, 1 - Math.abs(g.cam.z - z) / 6.7);
    if (fade > 0 && power > 0) g.light(pt[0] - s * 0.49, pt[1], pt[2], tint, fade * power * (flex ? 2.44 : 1.21), 3.72);
  }
}
