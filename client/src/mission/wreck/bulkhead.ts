// The interior partitions have the same extents in the renderer, room and tactical display.
import { drawBreach } from '../fracture.ts';
import { lineHalfWidth, throwLine } from '../demolition.ts';
import type { G, Point } from '../render/g.ts';
import { black, dark, iron, steel, copper, edge, cold, warm, seed, wire } from './kit.ts';
import { deckLevel, deckPatch, type Ramps } from './incline.ts';
import { cabinet } from './recess.ts';
import { skin } from './skins.ts';
import type { Run } from '../run.ts';

type Walls = Run['walls'];
type Wall = Walls[number];

/** Whether the open segment from a to b crosses a solid interior partition. */
export function wallInView(walls: readonly Wall[], a: Point, b: Point): boolean {
  for (const v of walls) {
    if (v.broken >= 0) continue;
    let min = 0.0001,
      max = 0.9999;
    const base = v.base ?? 0;
    const center = [v.x, (v.high + base) * 0.5, v.z] as const;
    const span = [v.w * 0.5, (v.high - base) * 0.5, v.d * 0.5] as const;
    for (let i = 0; i < 3; i++) {
      const d = b[i]! - a[i]!,
        off = center[i]! - a[i]!;
      if (Math.abs(d) < 1e-9) {
        if (Math.abs(off) > span[i]!) {
          min = 1;
          break;
        }
      } else {
        const left = (off - span[i]!) / d,
          right = (off + span[i]!) / d;
        min = Math.max(min, Math.min(left, right));
        max = Math.min(max, Math.max(left, right));
        if (max < min) break;
      }
    }
    if (max >= min) return true;
  }
  return false;
}

const panels = new Map<string, OffscreenCanvas>();
const yellow = '#d49a37',
  signal = '#ff8753',
  cyan = '#65c3c2',
  trim = '#d7cdaa';

/** The worn industrial transfer on the face of a pressure door or landing rail. */
function plate(text: string, color: string, action: boolean) {
  const key = text + color;
  const cached = panels.get(key);
  if (cached) return cached;
  const c = new OffscreenCanvas(256, 76),
    b = c.getContext('2d')!;
  const rand = seed(8771 + text.charCodeAt(0));
  b.fillStyle = black;
  b.fillRect(0, 0, 256, 76);
  b.fillStyle = '#23313b';
  b.fillRect(3, 3, 250, 70);
  b.fillStyle = color;
  b.fillRect(6, 7, 4, 62);
  b.fillRect(14, 7, 44, 2);
  b.font = 'bold 12px monospace';
  b.fillText(action ? 'DECK SAFETY   /   DR' : 'D. R.   /   SERVICE', 19, 26);
  b.font = 'bold 29px monospace';
  b.fillStyle = trim;
  b.fillText(text, 17, 59, 213);
  for (let i = 0; i < 15; i++) {
    b.fillStyle = i % 3 ? color : dark;
    b.fillRect(177 + i * 4, 14, i % 2 ? 1 : 3, 12);
  }
  for (let i = 0; i < 680; i++) {
    b.fillStyle = i % 3 ? '#1016227d' : '#a3ac9a51';
    b.fillRect((rand() * 256) | 0, (rand() * 76) | 0, i % 3 ? 1 : 2, 1);
  }
  panels.set(key, c);
  return c;
}

// Readable destinations at junctions, in the same west/east convention as the wrist.
function designation(x: number, z: number) {
  const west = x < 0;
  if (Math.abs(x) < 8) return z < -32 ? (west ? 'LOG WEST' : 'LOG EAST') : 'BUS EAST';
  if (Math.abs(x) >= 20) return z < -32 ? 'RECORDER' : 'SWITCHGEAR';
  return z < -32 ? (west ? 'ISOLATION' : 'CRYO STORE') : west ? 'CAPACITORS' : 'COOLANT';
}

function wall(g: G, v: Wall, id: number, ramps: Ramps) {
  const { x, z, w, d, high: h, kind } = v;
  if (v.broken >= 0 || v.fracture) return;
  const along = d > w,
    span = along ? d : w,
    thick = along ? w : d,
    r = span / 2;
  const vault = kind === 'climb' || kind === 'mantle',
    frag = kind === 'frag';
  const archive = z < -32,
    color = frag ? signal : vault ? yellow : archive ? cyan : '#c98c3b';
  const local = (u: number, y: number, n: number): Point => (along ? [x + n, y, z + u] : [x + u, y, z - n]);
  const box = (u: number, y: number, n: number, a: number, b: number, c: number, tone: string) =>
    g.box(...local(u, y, n), along ? c : a, b, along ? a : c, tone);
  box(0, h / 2, 0, span, h, thick, iron);
  box(0, 0.11, 0, span, 0.22, thick + 0.14, black);
  box(0, h - 0.06, 0, span, 0.121, thick + 0.055, vault ? yellow : edge);
  if (vault) {
    for (let j = -r + 0.18; j < r; j += 0.39) box(j, h + 0.004, 0, 0.27, 0.008, thick - 0.19, dark);
  }
  // The broad side panels use the same wall textures as the original wreck.
  const count = Math.ceil(span / 2.45);
  const part = span / count;
  for (const s of [-1, 1]) {
    const at = (u: number, y: number, offset: number) => local(-s * u, y, s * (thick / 2 + offset));
    const bar = (u: number, y: number, n: number, width: number, height: number, depth: number, tone: string) =>
      box(-s * u, y, s * (thick / 2 + n), width, height, depth, tone);
    for (let j = 0; j < count; j++) {
      const a = part * j - r,
        b = a + part;
      for (let l = 0; l < (vault ? 1 : 2); l++) {
        const bottom = vault ? 0 : l * h * 0.5,
          top = vault ? h : (l + 1) * h * 0.5;
        g.tile(
          skin(vault ? 'seam' : 'wall', (id + j + l) % 4),
          at(a, top, 0.006),
          at(b, top, 0.006),
          at(b, bottom, 0.006),
          at(a, bottom, 0.006),
        );
      }
      bar(a + 0.054, h / 2, 0.027, 0.094, h - 0.05, 0.063, black);
      bar(a + 0.054, h * 0.55, 0.065, 0.046, h * 0.74, 0.028, steel);
      if (!vault) {
        for (let y = 0.4; y < 4; y += 1.6) bar(a + 0.054, y, 0.079, 0.15, 0.124, 0.051, dark);
        bar(a + part * 0.5, 3.82, 0.05, part * 0.79, 0.23, 0.081, black);
        bar(a + part * 0.5, 3.82, 0.096, part * 0.64, 0.052, 0.045, archive ? cold : warm);
      }
    }
    bar(0, h - 0.21, 0.04, span, 0.14, 0.092, color);
    bar(0, 0.22, 0.049, span, 0.085, 0.099, color);
    if (frag || vault) {
      // Hazard stripes and arrowheads are geometry, legible close up without an overlay.
      for (let j = -r + 0.06; j < r - 0.38; j += 0.48) {
        const y = vault ? h - 0.28 : 0.35;
        g.quad(
          at(j, y, 0.102),
          at(j + 0.21, y, 0.102),
          at(j + 0.38, y + 0.172, 0.102),
          at(j + 0.17, y + 0.172, 0.102),
          black,
        );
      }
      const y = vault ? (h - 0.1) / 2 : 2.65;
      for (const u of [-1.75, 1.75])
        for (const k of [0, 1]) {
          const level = y + (k - 0.7) * 0.192;
          if (vault) {
            for (const side of [-1, 1]) {
              g.quad(
                at(u, level, 0.116),
                at(u + side * 0.29, level - 0.158, 0.116),
                at(u + side * 0.29, level - 0.07, 0.116),
                at(u, level + 0.087, 0.116),
                warm,
              );
            }
          } else {
            const a = at(u * 1.35, 0.64, 0.105),
              b = at(-u * 1.35, 4.24, 0.105);
            if (k === 0) g.rod(a, b, 0.144, black, 5);
            else g.rod(at(u * 1.35, 0.64, 0.225), at(-u * 1.35, 4.24, 0.225), 0.059, signal, 4);
          }
        }
      if (frag) {
        // The exposed seam accepts a frag at either side of the marked area.
        for (const u of [-0.18, 0.18]) {
          bar(u, 1.31, 0.089, 0.23, 2.16, 0.15, dark);
          for (let j = 0; j < 8; j++) bar(u, 0.43 + j * 0.22, 0.182, 0.106, 0.133, 0.06, j % 3 === 0 ? yellow : signal);
        }
        for (const j of [-1, 1]) bar(j * (r - 0.12), h / 2, 0.08, 0.18, h, 0.16, copper);
        continue;
      }
      const decal = plate('CLIMB', color, true);
      const scale = 0.88,
        lift = scale * 0.297;
      g.tile(
        decal,
        at(-scale, y + lift, 0.34),
        at(scale, y + lift, 0.34),
        at(scale, y - lift, 0.34),
        at(-scale, y - lift, 0.34),
      );
      bar(0, y, 0.17, scale * 2, lift * 2, 0.32, dark);
    } else {
      const rise = deckLevel(ramps, x, z);
      const instrumented =
        along && x * s < 0 && Math.abs(x) > 12 && Math.abs(x) < 18 && (!archive || (x < 0 ? z > -40 : z < -40));
      const y = instrumented ? 3.32 : 1.97 + rise;
      if (instrumented) cabinet(g, at, bar, x, z);
      if (span > 2.72 && (along || Math.abs(x) > 8)) {
        g.tile(
          plate(designation(x, z), color, false),
          at(-1.09, y + 0.322, 0.112),
          at(1.09, y + 0.322, 0.112),
          at(1.09, y - 0.322, 0.112),
          at(-1.09, y - 0.322, 0.112),
        );
        for (let i = 0; i < 3; i++) {
          const level = 3.05 + i * 0.112 + (instrumented || rise > 0.48 ? 1.08 : 0);
          g.rod(at(-r, level, 0.097), at(r, level, 0.097), 0.056, i === 1 ? copper : dark, 5);
        }
      }
      for (const j of [-1, 1]) {
        const u = j * (r - 0.15);
        bar(u, 1.57, 0.062, 0.24, 2.97, 0.13, black);
        bar(u, 2.32 + rise * 0.35, 0.131, 0.089, 0.67, 0.041, archive ? cyan : yellow);
      }
    }
  }
  if (!frag && !vault) {
    for (const s of [-1, 1]) {
      box(s * (r - 0.03), h / 2, 0, 0.075, h, thick, black);
      box(s * (r + 0.01), 1.91, 0, 0.048, 3.28, thick - 0.23, dark);
      for (let j = 0; j < 5; j++) box(s * (r + 0.04), 0.58 + 0.37 * j, 0, 0.04, 0.134, thick - 0.36, color);
    }
  }
}

// Crop the original skin and leave the outer ends of the X welded to the surviving wall.
// The last few centimetres of each brace peel away from its plate.
function survivingPaint(g: G, v: Wall, id: number) {
  const cut = v.opening;
  if (!cut) return;
  const r = v.d / 2,
    h = v.high,
    count = Math.ceil(v.d / 2.45),
    part = v.d / count;
  for (const s of [-1, 1]) {
    const at = (u: number, y: number, lift: number): Point => [v.x + s * (v.w / 2 + lift), y, v.z - s * u];
    const left = s === 1 ? -cut.right : cut.left,
      right = s === 1 ? -cut.left : cut.right;
    for (let j = 0; j < count; j++)
      for (let row = 0; row < 2; row++) {
        const a = part * j - r,
          top = ((row + 1) * h) / 2;
        const strip = (lo: number, hi: number, base: number) => {
          const x = Math.max(a, lo),
            end = Math.min(a + part, hi),
            y = Math.max(base, top - h / 2);
          if (end - x < 0.02 || top - y < 0.02) return;
          g.tile(
            skin('wall', (id + j + row) % 4),
            at(x, top, 0.006),
            at(end, top, 0.006),
            at(end, y, 0.006),
            at(x, y, 0.006),
            [(x - a) / part, 0, (end - a) / part, ((top - y) * 2) / h],
          );
        };
        strip(-r, left - 0.32, 0);
        strip(right + 0.32, r, 0);
        strip(left - 0.32, right + 0.32, cut.high + 0.32);
      }
    for (const sign of [-1, 1]) {
      const foot = sign > 0 ? right : -left;
      const stub = Math.min(2.36, r - 0.05);
      const low = Math.min(stub, foot + 0.12);
      const high = Math.min(stub, Math.max(0.12, (cut.high - 2.44) * 1.3125 + 0.14));
      const arm = (start: number, end: number, up: number) => {
        if (start - end < 0.13) return;
        const rail = (u: number, lift: number) => at(sign * u, 2.44 + (up * u) / 1.3125, lift);
        g.rod(rail(start, 0.105), rail(end, 0.105), 0.144, black, 5);
        g.rod(rail(start, 0.225), rail(end, 0.225), 0.059, up > 0 ? signal : copper, 4);
        g.rod(rail(end, 0.225), rail(end - 0.08, 0.28), 0.042, steel, 4);
      };
      arm(stub, low, -1);
      arm(stub, high, 1);
      if (r - foot > 0.38) {
        const post = sign * (r - 0.14);
        g.rod(at(post, 0.09, 0.085), at(post, 4.18, 0.085), 0.11, copper, 4);
        g.rod(at(sign * (r - 0.11), 0.22, 0.07), at(sign * (foot + 0.24), 0.22, 0.07), 0.044, signal, 4);
      }
    }
  }
}

// Bent residual frame, shear scars and the still-operable connection at floor level.
// Bits follow seeded, asymmetric trajectories and settle. They never impede a second visit.
function debris(g: G, v: Wall, t: number, steady: boolean, ramps: Ramps) {
  const { x, z, d, high: h } = v,
    rand = seed(v.opening?.seed ?? 7415);
  const age = steady || v.broken === 0 ? 3 : Math.max(0, t - v.broken);
  for (const s of [-1, 1]) {
    const u = z + s * (d * 0.5 - 0.017);
    for (let i = 0; i < 15; i++) {
      const y = ((i + 0.5) * h) / 15;
      const cut = 0.08 + rand() * 0.26;
      g.tri([x - 0.36, y - 0.16, u], [x + 0.36, y + 0.16, u], [x + rand() - 0.5, y, u - cut * s], i % 2 ? iron : black);
    }
    wire(
      g,
      [
        [x, h, u],
        [x + 0.22 * s, h - 0.45, u - 0.51 * s],
        [x + 0.38 * s, h - 1.08, u - 0.62 * s],
      ],
      0.035,
      copper,
    );
  }
  if (v.opening && age < 1.2 && !steady) {
    const { left, right, high } = v.opening;
    const burst = seed(v.opening.seed ^ 3846);
    const middle = z + (left + right) / 2;
    const heat = (1 - age / 1.2) ** 3;
    g.glow(x + v.w / 2 + 0.18, 1.35, middle, 4.1, signal, heat);
    g.light(x + v.w / 2 + 0.45, 1.8, middle, signal, heat * 1.5, 5, 'blast');
    for (let i = 0; i < 68; i++) {
      const t = age - burst() * 0.15;
      const speed = 1.7 + burst() * 4;
      const px = x + v.w / 2 + t * speed,
        py = high * (0.15 + 0.84 * burst()) + t * (burst() * 3 - 5 * t);
      const pz = middle + (right - left) * (burst() - 0.5) + t * (burst() - 0.5) * 4;
      if (t < 0 || py < 0.04 || py > h || t > 0.72) continue;
      g.rod([px, py, pz], [px - speed * 0.027, py + 0.045 * t, pz], 0.012, i % 3 ? warm : signal, 3);
      g.glow(px, py, pz, 0.22, signal, Math.max(0, 0.7 - t));
    }
  }
  for (let i = 0; i < 32; i++) {
    const cut = v.opening;
    const off = cut ? cut.left + rand() * (cut.right - cut.left) : (rand() - 0.5) * d,
      y0 = 0.3 + rand() * ((cut?.high ?? 4.16) - 0.3);
    const speed = 0.4 + rand() * 2.38;
    const flight = (2 * y0) / (Math.sqrt(speed * speed + 17 * y0) - speed);
    const spin = Math.min(flight, age);
    const height = y0 + spin * speed - spin * spin * 4.25;
    const ground = Math.min(1, Math.max(0, age - flight));
    const dist = spin + ground * (1 - ground * 0.5) * 0.34;
    const tx = x + dist * (rand() - 0.6) * 3.08,
      tz = z + off + dist * (rand() - 0.5) * 2.32;
    const size = 0.11 + rand() * 0.37;
    const y = Math.max(0.046 + deckLevel(ramps, tx, tz), height);
    g.box(
      tx,
      y,
      tz,
      size,
      0.059,
      size * 0.59,
      i % 4 === 1 ? copper : i % 3 ? dark : steel,
      dist * 4,
      Math.max(0, 1 - ground) * spin * 4,
    );
    if (age < 0.67 && i % 3 === 0) g.glow(tx, y, tz, 0.35, signal, (0.67 - age) * 0.78);
  }
}

/** The room's geometry drives both cached steel and the live breach. */
export function bulkheads(g: G, t: number, walls: Walls, steady: boolean, ramps: Ramps, revision: string) {
  if (!walls.length || g.cam.z < -73) return;
  for (const archive of [false, true]) {
    const aisle = archive ? -40 : -24;
    if (Math.abs(g.cam.z - aisle) > 24) continue;
    const seal = walls.find((v) => v.kind === 'frag' && v.z < -32 === archive);
    g.cache(
      'dr-circuit/' + aisle,
      () => {
        for (const [i, v] of walls.entries()) if (v.z < -32 === archive) wall(g, v, i, ramps);
        if (seal?.opening) {
          survivingPaint(g, seal, walls.indexOf(seal));
          drawBreach(
            g,
            { x: seal.x, y: seal.high / 2, z: seal.z, w: seal.w, h: seal.high, d: seal.d, yaw: 0 },
            seal.opening,
            iron,
          );
        }
        if (seal) {
          // Bend the actual throw line over the crest. Cap its ends inside the resupply area.
          const x = throwLine(seal);
          deckPatch(g, ramps, yellow, x - 0.09, x + 0.09, seal.z - lineHalfWidth, seal.z + lineHalfWidth, 0.026);
          for (const side of [-1, 1]) {
            const z = seal.z + side * (lineHalfWidth - 0.07);
            deckPatch(g, ramps, yellow, x - 0.33, x + 0.33, z - 0.07, z + 0.07, 0.028);
          }
        }
      },
      revision + (seal && seal.broken >= 0 ? '/breached/' + (seal.opening?.seed ?? 0) : '/sealed'),
    );
    if (seal) {
      if (seal.broken >= 0) {
        if (steady || seal.broken === 0 || t - seal.broken >= 3)
          g.cache(
            'dr-spent/' + aisle,
            () => debris(g, seal, t, true, ramps),
            revision + '/' + (seal.opening?.seed ?? 0),
          );
        else debris(g, seal, t, false, ramps);
      } else
        for (const s of [-1, 1]) {
          g.glow(seal.x + 0.94, 1.36, seal.z + 0.18 * s, 0.51, signal, 0.24 + (steady ? 0 : 0.09 * Math.sin(t * 4.2)));
        }
    }
  }
}
