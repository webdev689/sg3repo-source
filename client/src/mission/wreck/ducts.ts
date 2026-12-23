// The angled walks between the original rooms. Each cross section is a true X/Y slice
// at the same longitudinal station as the room's simulation. Split joins at every grade.
import type { G, Point } from '../render/g.ts';
import { runs, section, type Stop } from '../passages.ts';
import { torn } from './tornRoof.ts';
import { black, dark, edge, iron, copper, steel, warm, cold, wire, seed } from './kit.ts';
import { abyss, brass, plate } from './insignia.ts';
import { skin } from './skins.ts';
import { stamp } from './stamps.ts';
import { crown } from './ductMount.ts';
import { scars, faultLights } from './ductScars.ts';
import { circuits, lintel, marks } from './ductTrim.ts';
import { recess, liveBay } from './ductBays.ts';
import { walkLife, walkPieces } from './walk.ts';

const sides = [-1, 1];
function upright(v: Stop, sign: number, depth: number, height: number): Point {
  return [v.x + sign * (v.r - depth), v.y + height, v.z];
}
function rib(g: G, a: Stop, b: Stop, id: number, bright: boolean) {
  // The skewed second plane follows the bend. A rectangular bar here would
  // pass through the wall at tight elbows. The shoe leaves the full path clear.
  for (const sign of sides) {
    const shape = (v: Stop, t: number) => {
      const h = crown(v);
      return [
        upright(v, sign, 0.1 + t, 0),
        upright(v, sign, t, 0.38),
        upright(v, sign, t, h - 0.33),
        upright(v, sign, 0.31 + t, h - t),
        [v.x, v.y + h - t, v.z] as Point,
      ];
    };
    const front = shape(a, 0.108),
      back = shape(b, 0.108);
    for (const [v, loop] of [
      [a, front],
      [b, back],
    ] as const) {
      const outer = shape(v, 0);
      for (let i = 0; i < 4; i++)
        g.quad(outer[i]!, loop[i]!, loop[i + 1]!, outer[i + 1]!, i === 0 ? black : bright ? edge : iron);
    }
    for (let i = 0; i < 4; i++) g.quad(front[i]!, front[i + 1]!, back[i + 1]!, back[i]!, i === 1 ? plate : abyss);
    const band = (y: number, height: number, c: string) => {
      const relief = c === black ? 0.114 : 0.122;
      g.quad(
        upright(a, sign, relief, y),
        upright(a, sign, relief, y + height),
        upright(b, sign, relief, y + height),
        upright(b, sign, relief, y),
        c,
      );
    };
    band(0.52, 0.11, brass);
    if (bright) {
      band(1.91, 0.92, black);
      band(2, 0.67, circuits[id]!.hue);
    } else band(1.09, 0.26, edge);
  }
}

function skinPanel(g: G, a: Stop, b: Stop, id: number, number: number, alcove: boolean) {
  const style = circuits[id]!,
    random = seed(178 + Math.floor(96 * a.z));
  const front = crown(a),
    rear = crown(b);
  const variant = () => Math.floor(random() * 4);
  for (const sign of sides) {
    const p = (v: Stop, k: number, h: number): Point => [v.x + sign * k, v.y + h, v.z];
    const line = (v: Stop, k: number) => p(v, k, 0.009);
    const edgeAt = (v: Stop) => Math.min(1.74, v.r - 0.28);
    const slots = Math.ceil((a.r + b.r) * 0.31);
    // Floor strips change width at the flared loading bays. A shared edge
    // between consecutive panels prevents light leaking between sampling planes.
    for (let i = 0; i < slots; i++) {
      const l = i / slots,
        r = (i + 1) / slots;
      const d = (v: Stop, u: number) => p(v, edgeAt(v) * u, 0);
      g.tile(skin('deck', variant()), d(b, l), d(b, r), d(a, r), d(a, l));
    }
    g.tile(skin('seam', 0), p(b, edgeAt(b), 0), p(b, b.r, 0), p(a, a.r, 0), p(a, edgeAt(a), 0));
    if (number % 7 !== 5 || sign < 0)
      g.quad(
        line(b, edgeAt(b)),
        line(b, edgeAt(b) - 0.04),
        line(a, edgeAt(a) - 0.04),
        line(a, edgeAt(a)),
        sign < 0 ? '#c69851' : style.paint,
      );
    // Reveal the deck's central line through the red contamination in the final passage.
    if (id === 3) g.quad(line(a, 0.13), line(b, 0.13), line(b, 0.15), line(a, 0.15), brass);
    const A = (inset: number, y: number) => upright(a, sign, inset, y);
    const B = (inset: number, y: number) => upright(b, sign, inset, y);
    g.quad(A(0.1, 0), A(0, 0.38), B(0, 0.38), B(0.1, 0), abyss);
    if (!alcove) {
      g.tile(skin('wall', variant()), A(0, front - 0.33), B(0, rear - 0.33), B(0, 0.38), A(0, 0.38));
      // Two rails, a paint band and an occasional broad grille in the upper wall.
      const strip = (u: number, h: number, inset: number, color: string) =>
        g.quad(A(inset, u), B(inset, u), B(inset, u + h), A(inset, u + h), color);
      strip(0.4, 0.092, 0.018, black);
      strip(0.46, 0.035, 0.032, steel);
      strip(1.04, 0.11, 0.017, style.paint);
      strip(1.21, 0.025, 0.018, brass);
      if (number % 6 === 2) {
        g.tile(skin('roof', 0), A(0.015, 3.23), B(0.015, 3.23), B(0.015, 2.51), A(0.015, 2.51));
      }
      if (id === 1 || (id === 3 && number % 4 === 2)) {
        g.rod(A(0.046, 2.98), B(0.046, 2.98), 0.074, id === 1 ? copper : '#752634', 6);
        g.rod(A(0.025, 3.12), B(0.025, 3.12), 0.041, dark, 5);
      }
    }
    g.quad(A(0, front - 0.33), B(0, rear - 0.33), B(0.31, rear), A(0.31, front), plate);
    if (!torn((a.z + b.z) / 2)) g.tile(skin('roof', 0), p(a, 0, front), A(0.31, front), B(0.31, rear), p(b, 0, rear));
    g.rod(A(0.42, front - 0.08), B(0.42, rear - 0.08), 0.06, number % 7 ? dark : copper, 5);
    // Broken hanging cable skirts the shoulder of the ceiling.
    if ((sign === 1 ? number % 7 === 1 : number % 9 === 6) && !alcove) {
      const f = (q: number, d: number): Point => [
        a.x + (b.x - a.x) * q + sign * (a.r + (b.r - a.r) * q - 0.36),
        a.y + front + (b.y + rear - a.y - front) * q - d,
        a.z + (b.z - a.z) * q,
      ];
      wire(g, [f(0, 0.04), f(0.21, 0.32), f(0.54, 0.47), f(0.8, 0.38), f(1, 0.067)], 0.032, black);
    }
  }
  const decal = number % 6 === 1 ? 3 : number % 9 === 6 ? 0 : number % 11 === 9 ? 2 : -1;
  if (decal >= 0 && a.z - b.z > 1.09) {
    const corner = (v: Stop, x: number): Point => [v.x + x, v.y + 0.015, v.z];
    g.tile(stamp(decal), corner(b, -0.57), corner(b, 0.57), corner(a, 0.57), corner(a, -0.57));
  }
}

function transition(g: G, v: Stop) {
  // The original four metre half-shell has a splayed foot and bevelled shoulder.
  // A continuous metal collar fills the difference to the 3.4 metre throat.
  for (const side of sides) {
    const x = side * (v.r + 4) * 0.5;
    g.box(x, 2.415, v.z, 4 - v.r, 4.83, 0.034, dark);
    g.box(x, 2.415, v.z, 0.12, 4.83, 0.088, brass);
    g.tri([side * v.r, 4.83, v.z], [side * v.r, 3.75, v.z], [side * 2.92, 4.83, v.z], iron);
    g.tri([side * v.r, 0, v.z], [side * v.r, 0.38, v.z], [side * (v.r - 0.1), 0, v.z], iron);
  }
}

// Only open the authored cut-outs. Adjacent level panels belong to one room.
const cutout = (a: Stop, b: Stop) => [386, 240, 146, 97, 12].includes(a.z) && a.r === b.r && a.x === b.x && a.y === b.y;

function span(g: G, a: Stop, b: Stop, id: number, j: number, n: number) {
  const bay = cutout(a, b);
  if (j === 0) transition(g, a);
  if (j === n - 1) transition(g, b);
  const count = Math.ceil(Math.max(a.z - b.z, Math.abs(a.x - b.x)) / 2.32);
  let prev = a;
  for (let i = 0; i < count; i++) {
    const next = i + 1 === count ? b : section(a.z - ((a.z - b.z) * (i + 1)) / count)!;
    skinPanel(g, prev, next, id, Math.abs(400 + 19 * j + i + id * 211), bay);
    prev = next;
  }
  scars(g, a.z, b.z);
  walkPieces(g, id, a.z, b.z);
  if (bay) {
    marks(g, id, a);
    for (const side of sides) recess(g, a, b, side, id);
  }
  for (let z = Math.floor(a.z); z > b.z; z--) {
    const beat = (z + 1200) % 12;
    if (beat % 4 !== 2 || torn(z)) continue;
    const v = section(z)!;
    const end = section(z - 0.22)!;
    if (!bay) rib(g, v, end, id, beat === 6);
    if (beat !== 6) continue;
    const h = v.y + crown(v);
    const tint = circuits[id]!.hue;
    g.box(v.x, h - 0.187, z, v.r * 1.07, 0.18, 0.29, dark);
    g.box(v.x, h - 0.29, z, v.r * 0.82, 0.045, 0.25, tint);
    for (const sign of sides) g.box(v.x + sign * v.r * 0.46, h - 0.279, z, 0.078, 0.09, 0.34, edge);
  }
  if (!torn(a.z - 0.35) && (j === 0 || j === n - 1 || bay || j === Math.floor(n * 0.6))) {
    const v = section(a.z - 0.35)!;
    lintel(g, v, crown(v), id);
  }
}

/** Corridor meshes are immutable. Only the long walk's moving pieces and the lamps depend on elapsed time. */
export function ducts(g: G, t: number, steady: boolean, furthestZ = 430) {
  faultLights(g, t, steady, furthestZ);
  for (const [id, run] of runs.entries()) {
    if (g.cam.z > run[0]!.z + 36 || g.cam.z < run[run.length - 1]!.z - 36) continue;
    for (let j = 0; j < run.length - 1; j++) {
      const a = run[j]!,
        b = run[j + 1]!;
      if (g.cam.z > a.z + 36 || g.cam.z < b.z - 36) continue;
      g.cache('dr-walk-' + id + '-' + j, () => span(g, a, b, id, j, run.length - 1));
      if (cutout(a, b) && Math.abs(g.cam.z - a.z) < 20) liveBay(g, a, b, id, t, steady);
    }
    walkLife(g, id, t, furthestZ, steady);
    const start = Math.ceil((Math.max(g.cam.z - 18, run[run.length - 1]!.z) - 6) / 12);
    const end = Math.floor((Math.min(g.cam.z + 18, run[0]!.z) - 6) / 12);
    for (let k = start; k <= end; k++) {
      if (torn(k * 12 + 6)) continue;
      const v = section(k * 12 + 6)!;
      const y = v.y + crown(v) - 0.33;
      const tint = circuits[id]!.hue;
      const strength = steady ? 0.25 : 0.24 + 0.044 * Math.sin(t * 1.53 + k * 2);
      g.glow(v.x, y, v.z, 1.73, tint, strength);
      g.glow(v.x, y - 0.01, v.z, 0.55, id === 3 ? warm : cold, 0.49);
      for (const s of sides) g.glow(...upright(v, s, 0.13, 2.31), 0.74, tint, 0.136);
    }
  }
}
