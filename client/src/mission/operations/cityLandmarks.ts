// The one thing each ward is known by. From any roof or street end at least one of these shows, and no two share a
// silhouette, so the eye always knows which way it faces: the spire, the cooling towers, the vaulted hall, the gantry,
// the park, the crane over the frame that never got finished, and the growth that came down on the housing.
import { cos, sin, tau } from '../field/kit.ts';
import { plant as herb, sprig } from '../field/understory.ts';
import { gardenRow } from './groundCover.ts';
import { storey, type Building, type Form } from './cityPlan.ts';
import type { Stage } from './breakable.ts';
import { carving } from './carving.ts';
import { bandstand, basin, piers, pool, cityStock, ribFeet, stones, vault } from './cityCover.ts';
import { dispatch } from './interiors.ts';
import { drawInside, type Inside } from './roomArt.ts';
import { cityFloors, dispatchFloors, promenade } from './storeys.ts';
import { houses, lookOf } from './buildings.ts';
import { fallen, felled } from './cityRuins.ts';
import { concrete, deck, site, works, yard } from './cityYards.ts';
import { colony, type Colony } from './colony.ts';
import { tone } from './ecology.ts';
import { hash, roof, volume, type Level, type Look } from './facades.ts';
import { bone, coal, frame, insetKit, lamp, orange, rust, signal, steel, trim } from './siteKit.ts';

const paving = 0x6b6c68;

/** The world's own planting: living, dry, or a little of each. */
export function plant(c: Colony, x: number, y: number, z: number, kind: number, size = 1): void {
  const row = c.terrain === 'spore' || c.terrain === 'ocean' ? 0 : 4;
  const h = [6.4, 1.8, 1.1, 0.42][kind]! * size;
  const root = c.p(x, y, z);
  if (c.cleared?.(root[0], root[2])) return;
  herb(c.g, row + kind, ...root, h, tone(0xffffff, c.paint, 0.1));
}

/** Short plants tucked around a street tree or along a raised trough. */
export function border(c: Colony, x: number, y: number, z: number, w: number, d: number, seed: number) {
  const side = Math.max(2, Math.round((w + d) * 0.8)),
    row = gardenRow(c.terrain);
  for (let i = 0; i < side; i++) {
    const along = ((i + 0.2 + 0.6 * hash(seed, 16, i)) / side - 0.5) * (Math.max(w, d) - 0.54),
      cross = (i % 2 ? 1 : -1) * (0.22 + 0.19 * hash(seed, 17, i)) * (Math.min(w, d) - 0.65);
    const root = c.p(x + (w >= d ? along : cross), y, z + (w >= d ? cross : along));
    if (c.cleared?.(root[0], root[2])) continue;
    const kind = row + Math.floor(4 * hash(seed, 18, i));
    const h = (0.22 + 0.16 * hash(seed, 19, i)) * (Math.min(w, d) < 1.5 ? 0.71 : 1);
    sprig(c.g, kind, ...root, h, tone(0xffffff, c.paint, 0.09));
  }
}
/** A tree in a square of earth, or a low bed where nothing tall would live. */
export function planter(c: Colony, x: number, z: number, w: number, d: number, seed: number, level: Level): void {
  c.box(x, 0.365, z, w, 0.73, d, concrete);
  c.box(x, 0.7, z, w - 0.36, 0.12, d - 0.36, 0x3d3329);
  if (level === 2) return;
  if (Math.min(w, d) < 1.5) {
    if (!level) border(c, x, 0.76, z, w, d, seed);
    return;
  }
  const n = Math.max(1, Math.round((w * d) / 9));
  for (let i = 0; i < n; i++) {
    const u = x + (hash(seed, 1, i) - 0.5) * (w - 1.2),
      v = z + (hash(seed, 2, i) - 0.5) * (d - 1.2);
    if (i % 3 === 0 && hash(seed, 3, i) < 0.8) plant(c, u, 0.76, v, 0, 0.8 + 0.4 * hash(seed, 4, i));
    else plant(c, u, 0.76, v, 1 + (i % 3), 1 + 0.5 * hash(seed, 5, i));
  }
  if (!level) border(c, x, 0.76, z, w, d, seed);
}

function spire(c: Colony, b: Building, level: Level, look: Look) {
  const { box, bar, drum, quad, paint, accent } = c;
  const hw = b.w / 2,
    hd = b.d / 2,
    top = b.floors * storey;
  // The square: a compass laid in the paving, basins on the long sides and steps all round the foot.
  if (level < 2) {
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8,
        r = i % 2 ? 23 : 31;
      const u = cos(a),
        v = sin(a);
      quad(
        [0, 0.006, 0],
        [u * 9 - v * 3, 0.006, v * 9 + u * 3],
        [u * r, 0.006, v * r],
        [u * 9 + v * 3, 0.006, v * 9 - u * 3],
        i % 2 ? 0x55605e : tone(accent, 0x55524c, 0.42),
      );
    }
    for (const s of [-1, 1]) {
      // Shallow enough to wade through: only the sculpture stops anybody.
      box(s * basin, 0.17, 0, 9.5, 0.3, 27, concrete);
      box(s * basin, 0.3, 0, 8.6, 0.06, 26.1, 0x2b5a5d);
      box(s * basin, 0.95, 0, 2.2, 1.6, 2.2, paint);
      drum(s * basin, 0, 1.7, 5.6, 0.3, trim, 6);
      box(s * basin, 5.7, 0, 1.6, 0.3, 1.6, accent);
      for (const e of [-1, 1]) {
        planter(c, s * 15.5, e * 30, 10, 4, b.seed + s + e * 3, level);
        planter(c, s * 32, e * 29.5, 5, 5, b.seed + s * 5 + e, level);
      }
    }
    if (level === 0)
      for (let i = 0; i < 6; i++)
        for (const s of [-1, 1]) {
          const x = -10 + i * 4;
          box(x, 0.5, s * 26.4, 2.6, 0.12, 0.62, 0x7c5b3d);
          for (const e of [-1, 1]) box(x + e, 0.24, s * 26.4, 0.14, 0.5, 0.5, frame);
        }
  }
  box(0, -0.082, 0, b.w + 11, 0.18, b.d + 11, concrete);
  box(0, -0.075, 0, b.w + 8, 0.18, b.d + 8, trim);
  // The hall at the foot stands open on tall piers.
  box(0, 5, 0, b.w - 7, 9.6, b.d - 7, 0x2f4f55);
  for (const { x, z } of piers(b)) box(x, 5, z, 1.3, 10, 1.3, look.wall);
  if (level < 2)
    for (const s of [-1, 1]) {
      box(0, 9.5, s * (hd + 2.4), b.w * 0.6, 0.4, 5.4, paint);
      box(0, 9.24, s * (hd + 2.4), b.w * 0.5, 0.1, 4, lamp);
      box(0, 9.5, s * (hd + 5.1), b.w * 0.6, 0.7, 0.2, accent);
    }
  box(0, 10.5, 0, b.w + 1.4, 1.2, b.d + 1.4, paint);
  const own: Look = { ...look, order: 'fins', lit: 0.3 };
  const neck = promenade(b) * storey,
    head = top;
  volume(c, level, [0, 0], [hw - 3, hd - 3], [11, neck], own);
  volume(c, level, [0, 0], [hw - 6, hd - 5.4], [neck, head], own);
  // Four blades run past the roof and close over it.
  for (const s of [-1, 1])
    for (const e of [-1, 1]) {
      const x = s * (hw - 2.5),
        z = e * (hd - 2.5);
      box(x, 11 + (neck - 11) / 2, z, 2, neck - 11, 2, look.metal);
      bar([x, neck - 1, z], [s * (hw - 5.4), head, e * (hd - 4.8)], 1, look.metal, 4);
      bar([s * (hw - 5.4), head - 1, e * (hd - 4.8)], [0, top + 21, 0], 0.62, look.metal, 4);
      if (level < 2) box(x + s * 1.02, 11 + (neck - 11) / 2, z, 0.1, neck - 14, 0.5, signal);
    }
  // The ring: a glazed promenade two thirds of the way up, bright from the walls.
  for (const [y, h, out, col] of [
    [neck + 0.5, 1.1, 3.4, paint],
    [neck + 2.6, 3, 2.7, 0x9fc7bd],
    [neck + 4.6, 1, 3.8, accent],
  ] as const)
    box(0, y, 0, b.w - 6 + out * 2, h, b.d - 6 + out * 2, col);
  roof(c, level, [0, 0], [hw - 6, hd - 5.4], head, own);
  drum(0, 0, head, top + 21, 0.9, steel, 6);
  drum(0, 0, top + 18, top + 34, 0.32, frame, 5);
  for (let i = 0; i < 3; i++) box(0, top + 20.4 + i * 4.4, 0, 3.4 - i, 0.3, 3.4 - i, trim);
  box(0, top + 34, 0, 0.7, 0.9, 0.7, orange);
}

function hall(c: Colony, b: Building, level: Level) {
  const { box, bar, quad, tri, paint, accent, wallTint } = c;
  const { hw, hd, ribs: all } = vault(b),
    spring = 7.2,
    rise = Math.min(13, hd * 0.62);
  const ribs = level === 2 ? 4 : all,
    arc = level === 2 ? 6 : 10;
  box(0, -0.039, 0, b.w, 0.09, b.d, paving);
  box(0, -0.037, 0, 2 * hw + 2.4, 0.1, 2 * hd + 2.4, concrete);
  const at = (i: number): [number, number] => {
    const a = (i * Math.PI) / arc;
    return [spring + rise * sin(a), hd * cos(a)];
  };
  // A barrel vault: glazed along the crown, plated at the haunches.
  for (let k = 0; k < ribs; k++) {
    const x0 = -hw + (2 * hw * k) / ribs,
      x1 = -hw + (2 * hw * (k + 1)) / ribs;
    for (let i = 0; i < arc; i++) {
      const [y0, z0] = at(i),
        [y1, z1] = at(i + 1);
      const crown = Math.abs(i + 0.5 - arc / 2) < arc * 0.22;
      if (hash(b.seed, 5, k, i) < 0.05 && level < 2) continue;
      quad(
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y1, z1],
        [x0, y1, z1],
        crown
          ? hash(b.seed, 6, k, i) < 0.3
            ? 0x39565a
            : 0x4f7377
          : (k + i) % 5 === 0
            ? tone(paint, 0x7a4a34, 0.3)
            : paint,
      );
      if (level < 2) bar([x0, y0 + 0.12, z0], [x0, y1 + 0.12, z1], 0.22, wallTint, 3);
    }
    if (level < 2)
      for (const s of [-1, 1]) {
        box((x0 + x1) / 2, spring - 0.4, s * hd, x1 - x0, 0.8, 0.5, accent);
        box(x0, 2.2, s * (hd + 2.6), 0.24, 4.2, 0.24, frame);
        quad(
          [x0, 5.1, s * hd],
          [x1, 5.1, s * hd],
          [x1, 4.1, s * (hd + 3.6)],
          [x0, 4.1, s * (hd + 3.6)],
          k % 2 ? bone : accent,
        );
      }
  }
  if (level < 2) for (const { x, z } of ribFeet(b)) box(x, spring / 2, z, 0.8, spring + 0.02, 0.8, wallTint);
  for (const s of [-1, 1]) {
    // Fan-lit ends, and a clock over the main door.
    for (let i = 0; i < arc; i++) {
      const [y0, z0] = at(i),
        [y1, z1] = at(i + 1);
      tri([s * hw, spring, 0], [s * hw, y0, z0], [s * hw, y1, z1], i % 2 ? 0x3d5f63 : 0x4f7377);
      if (level < 2) bar([s * hw, spring, 0], [s * hw, y0, z0], 0.2, wallTint, 3);
    }
    box(s * hw, spring, 0, 1, 0.9, 2 * hd + 0.64, wallTint);
    if (level === 2) box(0, spring / 2, s * hd, 2 * hw, spring, 0.6, coal);
    box(s * (hw + 0.1), 2.8, s * hd * 0.6, 0.8, 5.6, hd * 0.7, wallTint);
    box(s * (hw + 0.1), 2.8, -s * hd * 0.6, 0.8, 5.6, hd * 0.7, wallTint);
    // Its back stands clear of the glass, which shows from inside.
    bar([s * (hw + 0.02), spring + rise * 0.42, 0], [s * (hw + 0.9), spring + rise * 0.42, 0], 1.7, bone, 14);
    box(s * (hw + 1), spring + rise * 0.42 + 0.5, 0, 0.1, 1.1, 0.16, coal);
    box(s * (hw + 1), spring + rise * 0.42, s * 0.36, 0.1, 0.16, 0.8, coal);
  }
  if (level === 2) return;
  if (level) return;
  for (const e of [-1, 1])
    for (let i = 0; i < 4; i++)
      bar([-hw + 4 + i * hw * 0.52, spring + rise * 0.8, 0], [-hw + 4 + i * hw * 0.52, 6.4, e * 0.2], 0.05, frame, 3);
}

function park(c: Colony, b: Building, level: Level) {
  const { box, bar, drum, quad, accent, paint } = c;
  const hw = b.w / 2,
    hd = b.d / 2;
  const dry = c.terrain !== 'spore' && c.terrain !== 'ocean';
  const lawn =
    c.terrain === 'frost'
      ? 0xb9c8cc
      : c.terrain === 'cinder'
        ? 0x3b3230
        : c.terrain === 'desert'
          ? 0x8f7547
          : c.terrain === 'crystal'
            ? 0x54424a
            : c.terrain === 'storm'
              ? 0x474d58
              : 0x566339;
  box(0, -0.126, 0, b.w, 0.26, b.d, lawn);
  // Two paths cross at a round pool. The shorter way over is always the diagonal.
  const px = 2.1,
    pz = (px * hw) / hd;
  for (const s of [-1, 1]) {
    quad(
      [-hw, 0.009, s * hd - s * px],
      [-hw + pz, 0.009, s * hd],
      [hw, 0.009, -s * hd + s * px],
      [hw - pz, 0.009, -s * hd],
      0x837a68,
    );
  }
  drum(0, 0, -0.1, 0.014, 8.6, 0x837a68, 20);
  drum(0, 0, 0, pool.top, pool.r, concrete, 20);
  drum(0, 0, 0.3, 0.86, 4.9, dry ? 0x3f3a35 : 0x2b5a5d, 20);
  for (const { x, high, lean } of stones) box(x, high / 2, 0, 1.1, high, 1.7, lean ? concrete : accent, 0, 0, lean);
  for (let i = 0; i < Math.round((b.w * b.d) / 95); i++) {
    const x = (hash(b.seed, 12, i) - 0.5) * (b.w - 4),
      z = (hash(b.seed, 13, i) - 0.5) * (b.d - 4);
    // Allow space for the entire ring of low plants as well as the tree.
    const diagonal = Math.abs(Math.abs(x) * hd - Math.abs(z) * hw);
    if (Math.hypot(x, z) < 10.5 || diagonal < px * hw + 1.65 * Math.hypot(hw, hd)) continue;
    if ((Math.abs(x + hw * 0.62) < 7.2 && Math.abs(z) < 10.9) || Math.hypot(x - hw * 0.62, z) < 6.2) continue;
    plant(c, x, 0.004, z, i % 5 < 3 ? 0 : 1 + (i % 3), 0.85 + 0.6 * hash(b.seed, 14, i));
    if (!level) border(c, x, 0.004, z, 2.6, 2.5, b.seed + i);
  }
  if (level === 2) return;
  for (const s of [-1, 1]) {
    // A ball court on one side, a bandstand on the other.
    if (s < 0) {
      const x = -hw * 0.62;
      box(x, -0.02, 0, 11, 0.06, 18, tone(paint, 0x3b3c3c, 0.5));
      for (const e of [-1, 1]) {
        box(x, 0.006, e * 8.6, 10.4, 0.02, 0.14, bone);
        box(x + e * 5.2, 0.006, 0, 0.14, 0.02, 17.2, bone);
        bar([x, 0, e * 9.2], [x, 3.7, e * 8.4], 0.12, frame, 4);
        box(x, 3.6, e * 8.2, 1.8, 1.1, 0.1, bone);
      }
      box(x, 0.006, 0, 10.4, 0.02, 0.14, bone);
    } else {
      const { x, r, top } = bandstand(b);
      drum(x, 0, 0, top, r, concrete, 8);
      for (let i = 0; i < 8; i++)
        bar(
          [x + 3.9 * sin((i * tau) / 8), 0.8, 3.9 * cos((i * tau) / 8)],
          [x + 3.9 * sin((i * tau) / 8), 4.4, 3.9 * cos((i * tau) / 8)],
          0.12,
          frame,
          4,
        );
      c.skin(x, 0, 4.4, 6.3, 4.9, 0.3, accent, bone, 8);
    }
  }
  if (level) return;
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) * tau) / 10,
      x = 7.4 * cos(a),
      z = 7.4 * sin(a);
    if (i % 2) {
      box(x, 0.46, z, 2, 0.12, 0.6, 0x7c5b3d, a + Math.PI / 2);
      box(x, 0.22, z, 1.5, 0.4, 0.12, frame, a + Math.PI / 2);
    } else c.light(x, z, 4.4, hash(b.seed, 15, i) < 0.4);
  }
}

/** Where it struck: the ground heaved up in plates round a stand of growth taller than the housing it broke. */
function scar(c: Colony, b: Building, level: Level) {
  const { box, breach, rubble, stain, bar } = c;
  const r = Math.min(b.w, b.d) / 2;
  box(0, -0.056, 0, b.w, 0.12, b.d, 0x3f3b3b);
  stain(0, 0, r * 0.98, r * 0.98, 0x2c1a20, 0.009);
  stain(0, 0, r * 0.62, r * 0.62, 0x4b1b27, 0.014);
  breach(0, 0, 52, level === 2 ? 9 : 26);
  breach(-r * 0.36, r * 0.24, 30, level === 2 ? 6 : 15);
  breach(r * 0.42, -r * 0.3, 24, level === 2 ? 5 : 13);
  const n = level === 2 ? 14 : 30;
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n + hash(b.seed, 21, i) * 0.3,
      k = r * (0.62 + 0.3 * hash(b.seed, 22, i)),
      s = 2.4 + 5 * hash(b.seed, 23, i);
    box(
      k * cos(a),
      s * 0.24,
      k * sin(a),
      s * 1.3,
      0.42,
      s,
      i % 3 ? 0x4d4d4c : concrete,
      a,
      0,
      0.32 + 0.4 * hash(b.seed, 24, i),
    );
  }
  if (level === 2) return;
  rubble(0, 0, r * 0.9, r * 0.9, level ? 40 : 130, 3.2);
  // What is left of the block that stood here.
  for (let i = 0; i < 5; i++) {
    const a = hash(b.seed, 25, i) * tau,
      x = r * 0.88 * cos(a),
      z = r * 0.88 * sin(a),
      h = 5 + 11 * hash(b.seed, 26, i);
    box(x, h / 2, z, 5.6, h, 0.7, 0x6a6560, a);
    box(x, h * 0.4, z, 4.4, 0.4, 5.2, 0x5b5753, a, 0.1);
    for (let k = 0; k < 4; k++)
      bar(
        [x + cos(a) * (k - 1.5) * 1.3, h - 0.2, z + sin(a) * (k - 1.5) * 1.3],
        [x + cos(a) * (k - 1.5) * 1.7, h + 1.8, z + sin(a) * (k - 1.5) * 1.7],
        0.06,
        rust,
        3,
      );
  }
}

/** Draw each piece from the same local box the city put in the room's survey. */
function streetStock(c: Colony, b: Building, level: Level, hp?: (id: string) => number) {
  const { box, accent, paint } = c;
  for (const item of cityStock(b)) {
    const { id, loose, k, roll } = item;
    const [x, z, w, d, , h] = item;
    const left = hp?.(id) ?? 4;
    if (!left) continue;
    if (loose === 'sheet' || loose === 'fence') {
      const shade = loose === 'fence' ? frame : k % 4 === 1 ? accent : item.paint;
      box(x, h / 2, z, w, h, d, left > 1 ? shade : 0x534e47);
      if (!level)
        for (const side of [-1, 1]) {
          const u = x + side * (w / 2 - 0.13);
          box(u, h / 2, z, 0.093, h, d + 0.036, frame);
          // Retaining clips peel off from the top with successive hits.
          for (let pin = 0; pin < left - 1; pin++)
            box(u, h * (0.18 + pin * 0.32), z, 0.122, 0.086, d + 0.049, pin === 2 ? orange : steel);
        }
      continue;
    }
    if (loose === 'case') {
      const own = k % 3 ? steel : orange;
      if (level) box(x, h / 2, z, w, h, d, own);
      else for (let n = 0; n < Math.round(h / 0.97); n++) c.crate(x, z, n ? paint : own, n * 0.97);
      continue;
    }
    box(x, 0.8, z, 4.4, 1.3, 2, roll < 0.5 ? frame : 0x6b4b34);
    if (level) continue;
    for (const q of [-1, 1]) box(x + q * 2.1, 1.3, z, 0.12, 2.6, 0.12, frame);
    const cloth = [accent, paint, bone, 0x9c4a38][Math.floor(roll * 40) % 4]!;
    if (roll < 0.7) box(x, 2.66, z, 4.7, 0.12, 3, cloth, 0, (roll - 0.35) * 0.4);
    for (let i = 0; i < 4; i++)
      box(x - 1.5 + i, 1.6, z, 0.7, 0.36, 1.1, [rust, 0x6f7f43, 0xa8803c, 0x7c3b34][(i + k) % 4]!);
  }
}

const painters: Record<Form, (c: Colony, b: Building, level: Level, look: Look) => void> = {
  ...houses,
  spire,
  hall,
  park,
  crater: scar,
  plant: works,
  yard,
  crane: site,
  parking: deck,
};

/** A lot as this mission has left it: torn open once it is hit. */
const struck = (b: Building, stage: Stage): Building => (stage ? { ...b, damage: 2 } : b);

/** Draws one lot in its own frame, at the stage this mission has brought it to: its outside, and as much of its rooms
 *  as `inside` says. `eye` is how high a soldier by it stands. */
export function drawLot(
  c: Colony,
  b: Building,
  level: Level,
  stage: Stage = 0,
  inside: Inside = level ? 'outlines' : 'dressed',
  eye?: number,
  hp?: (id: string) => number,
): void {
  const now = struck(b, stage),
    paint = stage === 2 ? felled : b.damage === 3 && b.form !== 'crater' ? fallen : painters[b.form];
  const floors = stage === 2 || level === 2 ? [] : cityFloors(now),
    shell = floors[0] && !floors[0].open ? carving(c, floors, !level) : undefined;
  paint(shell?.kit ?? c, now, level, lookOf(c, now));
  if (level < 2 && stage !== 2) streetStock(shell?.kit ?? c, now, level, hp);
  shell?.close(now.damage < 2);
  if (level < 2) drawRooms(c, b, stage, inside, eye);
}

/** A lot's rooms by themselves, as much of them as `inside` says. */
export function drawRooms(c: Colony, b: Building, stage: Stage, inside: Inside, eye?: number): void {
  if (stage === 2) return;
  const now = struck(b, stage),
    office = dispatch(b);
  if (office) {
    const kit = colony(insetKit(c, office.x, 0, 0, b.seed), c.terrain, c.cleared);
    drawInside(kit, dispatchFloors(office.room), true, inside, eye);
  } else
    drawInside(c, cityFloors(now), now.damage < 2, inside, eye, (i) =>
      b.form !== 'parking' ? steel : i % 2 ? c.paint : concrete,
    );
}
