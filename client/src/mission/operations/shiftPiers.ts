// Draw each partition from the collider. A bright shoe and a return round the corner show the
// player where a screen ends, even from the outside service lane.
import type { G } from '../render/g.ts';
import { dark, edge, iron, black, copper, steel, tint } from '../wreck/kit.ts';
import { skin } from '../wreck/skins.ts';
import { stamp } from '../wreck/stamps.ts';
import { stone } from './shiftCave.ts';
import { brass, bone } from '../wreck/insignia.ts';
import { tape, wardCross, hand, toolShadows, gouge } from '../wreck/walkStamps.ts';
import type { Cover, ExpeditionPlan, Room } from './expeditionPlan.ts';
import { pair, wallKit, plate, shale, sides, type Kit } from './shiftKit.ts';
import { weather } from './shiftVistas.ts';
import { random } from './land.ts';

// Build the rock around a continuous, sloping ore bed. Its edges run into
// the corners, so the seams meet even where the two faces have different widths.
function fissure(k: Kit, w: number, h: number, depth: number, plan: ExpeditionPlan, id: number, inside: boolean) {
  const { panel, g, p, block, bar } = k;
  const { faces, vein, grain, lip } = stone(plan.variant);
  const r = random(plan.seed ^ (id * 1193));
  const count = Math.ceil(w / 1.72);
  const band = Math.min(1.58, 0.48 * h);
  const section = (i: number) => {
    const u = w * (i / count - 0.5),
      edge = i === 0 || i === count;
    const fault = edge ? band : band + (r() - 0.5) * Math.min(0.42, h * 0.23);
    const cut = (y: number) => p(u + (edge ? 0 : (r() - 0.5) * 0.33), y, depth + (edge ? 0.032 : 0.017 + 0.035 * r()));
    const seam = p(u, fault, depth + 0.052);
    return [
      p(u, 0, depth + 0.032),
      cut(fault * 0.55),
      seam,
      p(u, fault + 0.054, depth + 0.055),
      cut((fault + h) * 0.5),
      p(u, h, depth + 0.032),
    ];
  };
  let left = section(0);
  for (let i = 0; i < count; i++) {
    const right = section(i + 1);
    for (let j = 0; j < 5; j++) {
      const a = left[j]!,
        b = right[j]!,
        c = right[j + 1]!,
        d = left[j + 1]!;
      if (j === 2) g.quad(a, b, c, d, i % 3 === 1 ? lip : vein);
      else {
        const slab = faces[Math.floor(r() * faces.length)]!;
        g.tri(a, b, c, slab);
        g.tri(c, d, a, tint(slab, 0.65 + r() * 0.61));
      }
    }
    left = right;
  }
  if (!inside) return;
  // Bands of paired rock bolts carry the load into the post. The narrow
  // brace and its washer sit inside the same relief as the chipped stone.
  const bolt = Math.min(0.8, h * 0.34);
  block(0, bolt, depth + 0.068, w - 0.11, 0.16, 0.042, iron);
  for (const sign of pair) {
    const x = sign * (w / 2 - 0.27);
    block(x, bolt, depth + 0.087, 0.27, 0.28, 0.057, dark);
    bar([x, bolt, depth + 0.112], [x, bolt, depth + 0.148], 0.078, grain, 6);
  }
  if (h < 3) return;
  const x = (id % 2 ? -1 : 1) * (w / 2 - 0.27);
  block(x, h * 0.5, depth + 0.065, 0.36, h, 0.062, black);
  for (let j = 0; j < 3; j++)
    panel(shale((j + id) % 4, plan.variant), x, ((j + 0.5) * h) / 3, depth + 0.102, 0.26, h / 3);
  for (const y of [bolt, 2.52, h - 1.19]) block(x, y, depth + 0.109, 0.42, 0.11, 0.056, copper);
  block(x, 2.28, depth + 0.12, 0.18, 0.32, 0.046, lip);
}

// Only the working side of a partition carries equipment. A bench behind a
// flush door, a folded litter or the exposed return lines take one bay each.
function station(k: Kit, room: Room, x: number, span: number, depth: number, plan: ExpeditionPlan, id: number) {
  const { block, bar, panel } = k;
  const { role } = room;
  const w = span * 0.68;
  block(x, 1.41, depth + 0.029, w, 1.71, 0.063, black);
  if (role === 'ward' || role === 'berths') {
    block(x, 1.41, depth + 0.069, w - 0.13, 1.54, 0.041, role === 'ward' ? bone : steel);
    for (const s of pair) {
      block(x, 1.41 + s * 0.51, depth + 0.096, w - 0.07, 0.121, 0.041, copper);
      block(x + w * 0.24, 1.41 + s * 0.51, depth + 0.124, 0.15, 0.16, 0.037, brass);
    }
    if (role === 'ward') panel(wardCross(), x, 1.41, depth + 0.101, 0.52, 0.52);
    else panel(hand(id % 3), x + 0.08, 1.31, depth + 0.102, 0.32, 0.45);
  } else if (role === 'turbine' || role === 'sump' || role === 'pump') {
    for (const s of pair) {
      const u = x + s * w * 0.19;
      bar([u, 0.59, depth + 0.07], [u, 2.24, depth + 0.07], 0.069, s === 1 ? copper : steel, 6);
      for (const y of [0.74, 2.05]) block(u, y, depth + 0.081, 0.215, 0.128, 0.137, iron);
    }
    block(x, 1.54, depth + 0.094, 0.18, 0.38, 0.07, edge);
    panel(stamp(11), x, 1.54, depth + 0.136, 0.16, 0.35);
  } else if (role === 'drill' || role === 'store' || role === 'gallery') {
    panel(toolShadows(), x, 1.74, depth + 0.072, w * 0.86, 0.76);
    for (const s of pair) {
      block(x, 1.02 + s * 0.16, depth + 0.078, w - 0.08, 0.288, 0.045, iron);
      block(x, 1.04 + s * 0.16, depth + 0.111, w * 0.44, 0.048, 0.068, steel);
    }
  } else {
    const cold = plan.site === 'derelict';
    for (const s of pair) {
      const u = x + s * w * 0.24;
      block(u, 1.41, depth + 0.07, w * 0.459, 1.62, 0.058, cold ? '#436174' : '#834733');
      block(u, 1.41, depth + 0.102, w * 0.26, 0.84, 0.032, dark);
      block(u, 1.41, depth + 0.13, w * 0.19, 0.048, 0.045, steel);
    }
    panel(tape(), x, 0.75, depth + 0.108, w * 0.81, 0.099);
  }
}

function cladding(
  k: Kit,
  w: number,
  h: number,
  depth: number,
  plan: ExpeditionPlan,
  id: number,
  inside: boolean,
  room: Room,
) {
  const { panel, block, bar } = k;
  const cold = plan.site === 'derelict';
  const accent = cold ? '#356381' : '#894032',
    lamp = weather(plan)[0];
  const count = Math.ceil(w / 2.64),
    width = w / count;
  const tall = h >= 4;
  const tiers = Math.max(1, Math.round(h / 3.28));
  const service = inside ? id % count : -1;
  for (let i = 0; i < count; i++) {
    const x = width * (i + 0.5 - count / 2);
    for (let j = 0; j < tiers; j++)
      panel(
        plate('wall', (i + j + id) % 4, j === 0 ? (cold ? 'pool' : 'ember') : 'edge'),
        x,
        (h * (j + 0.5)) / tiers,
        depth,
        width,
        h / tiers,
      );
    if (tall) {
      const sign = (i + id) % 2 ? 1 : -1;
      if (cold) {
        for (const s of pair)
          bar(
            [x + s * width * 0.32, 3.2, depth + 0.052],
            [x + s * width * 0.32, h, depth + 0.052],
            0.055,
            s === 1 ? steel : edge,
          );
      } else {
        bar(
          [x + sign * width * 0.36, 3.26, depth + 0.055],
          [x - sign * width * 0.36, h - 0.7, depth + 0.055],
          0.067,
          steel,
        );
        if ((i + id) % 3 === 1) panel(stamp(7), x, 4.34, depth + 0.017, width * 0.72, 1.97);
      }
      if (i === service) station(k, room, x, width, depth, plan, id);
      else {
        // A recessed vent has a single grille, with the air deflected by a projecting lip.
        panel(skin('seam', id % 3), x, 1.08, depth + 0.016, width * 0.67, 0.85);
        block(x, 1.53, depth + 0.041, width * 0.7, 0.095, 0.12, iron);
        if ((i + id) % 3 === 1) panel(gouge(2), x, 1.97, depth + 0.021, 0.64, 0.52);
      }
    } else {
      const y = h * 0.55;
      block(x, y, depth + 0.031, width * 0.7, 0.26, 0.065, black);
      block(x, y, depth + 0.078, width * 0.46, 0.082, 0.051, steel);
      if (h > 2 && i % 2) panel(skin('seam', id % 3), x, 0.81, depth + 0.02, width * 0.62, 0.52);
    }
    if (inside && (i === 0 || i === count - 1)) {
      const y = Math.min(2.62, h - 0.22);
      block(x, y, depth + 0.038, width * 0.64, 0.18, 0.077, black);
      block(x, y, depth + 0.084, width * 0.53, 0.082, 0.04, lamp);
    }
  }
  for (let i = 0; i <= count; i++) block((w - 0.11) * (i / count - 0.5), h * 0.5, depth + 0.03, 0.104, h, 0.09, iron);
  if (tall) {
    block(0, 2.99, depth + 0.013, w, 0.37, 0.07, accent);
    block(0, 3.21, depth + 0.011, w, 0.043, 0.08, steel);
  }
  block(0, 0.19, depth + 0.04, w, 0.36, 0.09, iron);
  if (inside) panel(tape(), 0, 0.18, depth + 0.092, Math.min(w * 0.73, 1.35), 0.16);
}
export function pier(g: G, c: Cover, r: Room, plan: ExpeditionPlan, index: number) {
  const { w, d, x, z, h } = c;
  const { block, mat } = wallKit(g, x, z);
  const cave = plan.site === 'cave';
  const capped = h < r.h,
    rimY = h - 0.048,
    rimHeight = 0.14;
  // The corner facets return flush to the collider. Stop the rock at the underside
  // of the cap so only the metal owns the outer faces along the top of a low pier.
  const rockHeight = capped ? rimY - rimHeight / 2 : h;
  block(0, h / 2, 0, w - 0.08, h, d - 0.08, dark);
  for (const [i, side] of sides.entries()) {
    const face = wallKit(g, x, z, side);
    const [px, , pz] = face.p(0, 0, 1);
    const inside = (px - x) * (r.x - x) + (pz - z) * (r.z - z) > 0;
    const span = i % 2 === 0 ? w : d,
      depth = (i % 2 === 0 ? d : w) / 2 - 0.032;
    const id = r.id + index * 3 + i;
    if (cave) {
      fissure(face, span, rockHeight, depth, plan, id, inside);
      // Drill racks are bolted to the exposed return of a wide rock pier.
      if (inside && span >= 4 && h > 3 && (r.role === 'drill' || r.role === 'store')) {
        const u = (id % 2 ? 1 : -1) * (span * 0.5 - 1.23);
        face.block(u, 1.69, depth + 0.062, 1.68, 1.01, 0.082, iron);
        face.panel(toolShadows(), u, 1.69, depth + 0.116, 1.52, 0.82);
        face.block(u, 1.21, depth + 0.093, 1.71, 0.069, 0.122, steel);
      }
    } else cladding(face, span, h, depth, plan, id, inside, r);
  }
  if (capped) {
    const n = Math.ceil(w / 3),
      m = Math.ceil(d / 3);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const code = (i + j) % 4;
        mat(
          cave ? shale(code, plan.variant) : plate('deck', code, 'dim'),
          w * ((i + 0.5) / n - 0.5),
          h + 0.012,
          d * ((j + 0.5) / m - 0.5),
          w / n,
          d / m,
        );
      }
    for (const s of pair) {
      block(s * (w / 2 - 0.065), rimY, 0, 0.132, rimHeight, d, brass);
      block(0, rimY, s * (d / 2 - 0.065), w - 0.262, rimHeight, 0.13, steel);
    }
  }
}

// All cross members sit above the walking lanes. Their feet terminate in the standing piers.
export function spans(g: G, r: Room, plan: ExpeditionPlan) {
  const { form } = r;
  if (!form || form === 'elbow' || form === 'trench') return;
  const first = r.cover.find((c) => c.pier)!;
  const turn = form === 'transfer' ? first.d > first.w : r.w > r.d;
  const kit = wallKit(g, r.x, r.z, turn ? 'E' : 'N');
  const { block, bar } = kit;
  const lamp = weather(plan)[0];
  if (form === 'transfer') {
    const x = turn ? first.z - r.z : first.x - r.x;
    for (const s of pair) {
      const u = x + s * 3.46;
      block(u, 6.92, 0, 0.44, 1.33, 8.2, iron);
      block(u, 6.22, 0, 0.56, 0.078, 8.27, edge);
      for (let j = -4; j <= 4; j++) block(u, 6.15, j * 0.91, 0.22, 0.096, 0.46, lamp);
    }
    // A travelling inspection cradle runs between the illuminated flanges.
    const at = (random(plan.seed + r.id)() - 0.5) * 4.4;
    for (let j = -3; j <= 3; j++)
      bar([x + j * 0.94, 7.04, -4.61], [x + j * 0.94, 7.04, 4.61], 0.43, j % 2 ? copper : steel, 6);
    for (const s of pair) {
      block(x + s * 3.46, 6.12, at, 0.72, 0.39, 1.36, dark);
      block(x + s * 3.46, 5.92, at, 0.56, 0.075, 0.91, brass);
      bar([x + s * 3.41, 6.05, at], [x + s * 0.57, 5.77, at], 0.092, steel);
    }
    block(x, 5.76, at, 1.48, 0.54, 1.19, iron);
    kit.mat(skin('seam', 2), x, 5.48, at, 1.27, 0.88);
    return;
  }
  const court = form === 'court';
  const half = court ? 10.82 : form === 'arcade' ? 5.41 : 5.18;
  const end = court ? 10.82 : form === 'arcade' ? 8.9 : 7.9;
  const height = court ? 10.2 : form === 'arcade' ? 6.86 : 8.61;
  for (const s of pair) {
    const v = end * s;
    if (form === 'split') {
      // A lit lintel makes the opening between the two screens visible from the side lanes.
      for (let j = -3; j <= 3; j++) block(s * half, height, 1.09 * j, 1.68, 1.2, 1.056, iron);
      block(s * half, height - 0.67, 0, 0.28, 0.136, 7.2, lamp);
      continue;
    }
    block(0, height, v, half * 2, 0.7, 1.06, iron);
    block(0, height + 0.38, v, half * 2, 0.147, 1.32, edge);
    for (const b of pair) {
      const tip = court ? 4.65 : 2.44;
      bar([b * half, height - 2.28, v], [b * tip, height, v], 0.367, plan.site === 'cave' ? '#6f533c' : steel, 6);
      bar([b * half, height - 1.68, v], [b * tip, height + 0.37, v], 0.109, copper);
      block(b * 1.03, height - 0.42, v, 1.83, 0.136, 0.3, lamp);
    }
    if (court) {
      // Grated inspection decks connect the four piers. Their underside is visible from the court.
      for (let j = -3; j <= 3; j++) kit.mat(skin('seam', 1), j * 2.48, height - 0.36, v, 2.47, 1.01);
      block(s * half, height, 0, 1.07, 0.72, end * 2, iron);
      for (let j = -4; j <= 4; j++) {
        const x = j * 1.91;
        bar([x, height + 0.33, v], [x, height + 2.51, v], 0.052, steel);
        block(x, height - 0.41, v, 0.44, 0.13, 0.29, lamp);
      }
      for (const y of [0.85, 1.54, 2.51]) bar([-half, height + y, v], [half, height + y, v], 0.064, edge);
    }
  }
}
