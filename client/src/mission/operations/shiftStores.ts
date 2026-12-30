// These are the solids of a room's plan, dressed in local axes. The long axis, the standing height and the
// exact bounds come from the same one the room collides with. Soft goods sit inside the stretcher frame.
import type { G, Point } from '../render/g.ts';
import { black, dark, edge, iron, copper, steel, tint } from '../wreck/kit.ts';
import { bone, brass, plate, verdigris } from '../wreck/insignia.ts';
import { skin } from '../wreck/skins.ts';
import { stamp } from '../wreck/stamps.ts';
import { spike } from '../wreck/crystal.ts';
import { gouge, hand, tagBoard, tape, wardCross, toolShadows } from '../wreck/walkStamps.ts';
import type { Cover, Role, Room, Site } from './expeditionPlan.ts';
import { stone as seam } from './shiftCave.ts';
import { random } from './land.ts';
import { amber, enamel, hues, ice, type Kit, pair, wallKit } from './shiftKit.ts';

// The ends of the field cases are usually the first surfaces a squad passes.
// Recessed grips and split side panels let them read from that direction too.
function crate(
  { block, panel, mat, g, p }: Kit,
  w: number,
  d: number,
  h: number,
  col: string,
  role: Role,
  site: Site,
  id: number,
) {
  const sealed = role === 'box',
    medical = site === 'wreck' && ['ward', 'release', 'arrival', 'freight'].includes(role);
  block(0, h / 2, 0, w - 0.09, h - 0.075, d - 0.08, black);
  block(0, h / 2, 0, w - 0.04, h - 0.21, d - 0.05, col);
  // Seat the lid behind the raised straps and corner guards on all four sides.
  block(0, h - 0.12, 0, w - 0.024, 0.14, d - 0.024, dark);
  mat(stamp(4), 0, h - 0.025, 0, w * 0.59, d * 0.83);
  for (const s of pair) {
    block(w * 0.33 * s, h / 2, 0, 0.155, h, d, iron);
    block(w * 0.33 * s, h - 0.01, 0, 0.079, 0.025, d - 0.02, edge);
    for (const end of pair) {
      block((w * 0.5 - 0.11) * s, h / 2, (d * 0.5 - 0.11) * end, 0.22, h, 0.22, steel);
      block(w * 0.33 * s, h * 0.54, (d * 0.5 + 0.01) * end, 0.21, 0.46, 0.069, black);
      block(w * 0.33 * s, h * 0.58, (d * 0.5 + 0.056) * end, 0.143, 0.15, 0.039, brass);
    }
    const end = s * (w * 0.5 - 0.012);
    const motif = medical ? wardCross() : sealed ? gouge(id % 3) : site === 'cave' ? toolShadows() : skin('seam', 1);
    const size = medical ? 0.73 : d * 0.57;
    g.tile(
      motif,
      p(end, 0.98, (s * size) / 2),
      p(end, 0.98, (-s * size) / 2),
      p(end, 0.27, (-s * size) / 2),
      p(end, 0.27, (s * size) / 2),
    );
    block(end, 1.164, 0, 0.044, 0.25, d * 0.5, black);
    block(s * (w / 2 + 0.033), 1.177, 0, 0.074, 0.068, d * 0.39, edge);
    block(0.16, h * 0.2, (s * d) / 2, w * 0.46, 0.059, 0.048, dark);
    block(-0.19, h * 0.7, (s * d) / 2, w * 0.18, 0.11, 0.046, sealed ? amber : bone);
  }
  const relief = medical ? wardCross() : sealed ? gouge(1) : tape();
  panel(relief, 0, h * 0.4, d / 2 + 0.017, medical ? 0.51 : w * 0.56, medical ? 0.49 : sealed ? 0.94 : 0.19);
  if (role === 'freight' || role === 'release') {
    // A released strap stays tucked into its cleat, clear of the load lane.
    mat(tape(), 0, h - 0.014, -d * 0.27, w * 0.55, 0.124);
    block(-0.58, h - 0.016, 0.43, 0.34, 0.054, 0.16, brass);
    block(-0.58, h + 0.013, 0.43, 0.24, 0.024, 0.093, black);
  }
}

function cabinet({ block, panel, mat }: Kit, w: number, d: number, h: number, roll: boolean, id: number) {
  const face = d * 0.5;
  block(0, h * 0.4, 0, w - 0.18, h * 0.8, d - 0.12, dark);
  block(0, h - 0.22, -0.06, w - 0.03, 0.44, d - 0.17, iron);
  block(0, 0.15, 0, w - 0.036, 0.3, d - 0.04, black);
  mat(skin('seam', 2), 0, h + 0.005, 0, w * 0.87, d * 0.6);
  for (const s of pair) {
    block(s * w * 0.287, 0.76, face - 0.09, w * 0.368, 1.01, 0.176, plate);
    block(s * w * 0.281, 0.76, face + 0.011, w * 0.301, 0.95, 0.04, black);
    if (roll) {
      for (let j = 0; j < 4; j++) {
        const y = 0.453 + j * 0.208;
        block(s * w * 0.281, y, face + 0.041, w * 0.28, 0.182, 0.049, iron);
        block(s * w * 0.281, y, face + 0.077, w * 0.1, 0.045, 0.046, steel);
      }
    } else {
      panel(skin('seam', id % 3), s * w * 0.281, 0.76, face + 0.038, w * 0.27, 0.84);
      block(s * w * 0.281, 1.21, face + 0.056, w * 0.278, 0.067, 0.081, edge);
    }
    block(s * (w * 0.5 - 0.095), h * 0.49, 0, 0.19, h * 0.98, d, edge);
    block(s * (w * 0.5 - 0.081), h * 0.64, 0.062, 0.173, 0.23, d - 0.04, brass);
  }
  const count = roll ? 2 : 3,
    span = (w - 0.41) / count;
  for (let i = 0; i < count; i++) {
    const x = span * (0.5 + i - count / 2),
      y = h - 0.315;
    block(x, y, face - 0.079, span - 0.021, 0.54, 0.14, black);
    panel(roll ? tagBoard() : skin('screen', (id + i) % 3), x, y, face + 0.001, span - 0.082, 0.469);
    for (let j = 0; j < 4; j++)
      block(x - span * 0.31 + 0.105 * j, y - 0.314, face + 0.028, 0.057, 0.038, 0.035, j === id % 4 ? amber : steel);
  }
  panel(skin('wall', id % 4), 0, 0.83, -face + 0.048, w - 0.28, 1.3);
  if (!roll) {
    // Service plugs are recessed below the lower edge of the screens.
    panel(stamp(11), 0, 0.86, face - 0.045, 0.52, 0.93);
    for (const s of pair) block(0.34 * s, 0.83, face - 0.012, 0.062, 0.93, 0.106, copper);
  }
}

function bunk({ g, p, block, mat, bar }: Kit, w: number, d: number, h: number, ward: boolean, id: number) {
  const cloth = ward ? '#a9a699' : '#565958',
    sheet = ward ? '#706a62' : '#555a5a';
  block(0, h * 0.46, 0, w - 0.04, h * 0.34, d - 0.04, iron);
  block(0, h * 0.67, 0, w - 0.18, h * 0.31, d - 0.15, cloth);
  block(w * 0.33, h * 0.85, 0, w * 0.187, 0.124, d * 0.74, '#c6bda3', -0.042, 0.065);
  for (let i = 0; i < 5; i++)
    block(
      -w * 0.338 + i * 0.284,
      h - 0.116,
      0,
      0.281,
      0.166,
      d * 0.91,
      tint(sheet, 0.8 + i * 0.054),
      0.013,
      -0.06 + i * 0.017,
    );
  for (const s of pair) {
    block(s * (w * 0.5 - 0.19), 0.15, 0, 0.22, 0.3, d * 0.88, dark);
    bar([-w * 0.49, h - 0.082, d * 0.455 * s], [w * 0.49, h - 0.082, d * 0.455 * s], 0.034, steel, 6);
    for (const side of pair) block(side * w * 0.46, h * 0.72, s * d * 0.453, 0.067, h * 0.54, 0.078, edge);
    block(0.02, h * 0.44, s * (d * 0.5 - 0.01), 0.37, 0.12, 0.05, '#e3a348');
  }
  if (ward) {
    // The litter's wheel locks and transfer grips are set in from both ends.
    for (const s of pair) {
      block(s * w * 0.489, 0.38, 0, 0.072, 0.18, d * 0.72, black);
      block(s * w * 0.504, 0.39, 0, 0.09, 0.087, d * 0.58, brass);
      block(s * w * 0.35, 0.22, d * 0.44, 0.18, 0.11, 0.07, '#b65e46');
    }
  }
  if (id % 3 !== 1) {
    mat(stamp(1), -0.09, h - 0.018, 0, 0.77, 0.88);
    mat(hand(1), 0.17, h - 0.009, 0.16, 0.24, 0.4);
    mat(stamp(1), -0.51, 0.021, d * 0.94, 1.19, 2.4);
    g.rod(p(0.21, 0.58, d * 0.5), p(0.17, 0.13, d * 0.52), 0.025, copper);
  } else if (ward) mat(wardCross(), -0.32, h - 0.011, 0, 0.51, 0.58);
}

function stack({ block, panel, mat }: Kit, w: number, d: number, h: number, id: number, role: Role, site: Site) {
  const r = random(id),
    div = w / 4;
  // Let the uprights finish the rack. The recessed body cannot share their top plane.
  block(0, h * 0.5, 0, w - 0.084, h - 0.032, d - 0.068, black);
  for (const s of pair) {
    block(s * w * 0.479, h * 0.5, 0, 0.12, h, d, edge);
    block(s * w * 0.239, h * 0.5, 0, 0.062, h, d, iron);
  }
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * div,
      f = d / 2,
      open = (i + id) % 5 === 2;
    const col = open ? black : tint(site === 'wreck' ? copper : plate, 0.9 + r() * 0.31);
    block(x, h * 0.49, f - 0.015, div - 0.09, h - 0.24, 0.04, col);
    block(x, h * 0.5, -f + 0.015, div - 0.056, h - 0.17, 0.04, col);
    if (open) {
      for (const j of [0, 1, 2]) {
        block(x, 0.39 + 0.76 * j, f + 0.011, div - 0.17, 0.47, 0.04, j === 0 ? iron : '#494138');
        block(x, 0.46 + 0.76 * j, f + 0.043, div * 0.75, 0.071, 0.039, dark);
        block(x, 0.69 + 0.76 * j, f + 0.018, div * 0.86, 0.076, 0.054, edge);
      }
    } else {
      panel(skin('seam', i % 2), x, h - 0.68, f + 0.021, div * 0.67, 0.43);
      block(x, h - 0.444, f + 0.041, div * 0.67, 0.044, 0.074, edge);
      block(x + div * 0.267, h * 0.53, f + 0.049, 0.057, 0.28, 0.078, steel);
      block(x, h - 0.284, f + 0.037, 0.42, 0.129, 0.047, i === 2 ? hues[site] : edge);
      if (i === 1 || i === 2) panel(hand(i), x, h * 0.47, f + 0.046, 0.365, 0.47);
    }
  }
  mat(skin('seam', 0), 0, h + 0.005, 0, w * 0.77, d * 0.73);
  const tag = role === 'arrival' ? 'PUNCH IN' : 'SHIFT 03';
  panel(enamel(tag, bone), 0, h - 0.182, d / 2 + 0.072, 1.46, 0.257);
}

function table({ block, bar, mat }: Kit, w: number, d: number, h: number, role: Role, site: Site) {
  block(0, h - 0.113, 0, w, 0.14, d, steel);
  block(0, h - 0.045, 0, w - 0.091, 0.061, d - 0.091, iron);
  for (const s of pair) {
    block(s * w * 0.34, h * 0.44, 0, 0.18, h * 0.88, d * 0.85, dark);
    block(s * w * 0.34, 0.071, 0, 0.41, 0.142, d * 0.96, edge);
    if (role === 'mess') {
      block(s * 0.86, h + 0.02, 0, 1.07, 0.04, 0.66, black);
      block(s * 0.71, h + 0.049, 0.04, 0.56, 0.026, 0.45, '#7e8175');
      bar([s * 1.27, h + 0.034, 0.07], [s * 1.27, h + 0.19, 0.07], 0.091, steel, 7);
      bar([s * 1.27, h + 0.19, 0.07], [s * 1.27, h + 0.195, 0.07], 0.078, black, 7);
    } else if (role === 'chapel') {
      for (let j = 0; j < 7; j++) {
        const x = s * (0.25 + j * 0.18),
          y = h + 0.11 + 0.126 * Math.sin(8 * j * s),
          v = Math.sin(j * 11) * 0.23;
        bar([x, h, v], [x, y, v], 0.055, brass, 5);
        bar([x, y, v], [x, y + 0.041, v], 0.043, amber, 5);
      }
    } else {
      block(s * 0.86, h + 0.01, -0.23, 1.01, 0.046, 0.53, bone, 0, s * 0.007);
      mat(tagBoard(), s * 0.86, h + 0.041, -0.23, 0.84, 0.47);
      block(s * 0.64, h + 0.028, 0.44, 0.41, 0.065, 0.043, hues[site]);
    }
  }
}

function manifold({ block, bar, panel }: Kit, w: number, d: number, h: number, col: string, site: Site) {
  block(0, h * 0.29, 0, w - 0.048, h * 0.58, d - 0.12, dark);
  for (const s of pair) {
    const y = h - 0.436,
      v = s * d * 0.243;
    bar([-w / 2, y, v], [w / 2, y, v], 0.397, col, 7);
    // The inspection cap leaves a dark annulus at the pipe end.
    for (const side of pair) {
      const x = (side * w) / 2;
      bar([x - side * 0.014, y, v], [x + side * 0.024, y, v], 0.284, black, 8);
      bar([x + side * 0.012, y, v], [x + side * 0.042, y, v], 0.19, iron, 6);
    }
    for (const a of [-1, -0.5, 0.5, 1]) {
      const u = a * (w / 2 - 0.14);
      bar([u - 0.08, y, v], [u + 0.08, y, v], 0.435, iron, 6);
      block(u, h * 0.32, v, 0.136, h * 0.67, 0.82, edge);
    }
  }
  const face = d / 2;
  // A pair of locking dogs traps the cover on the main inspection port.
  bar([0, h - 0.436, face - 0.13], [0, h - 0.436, face + 0.014], 0.23, dark, 8);
  bar([0, h - 0.436, face + 0.012], [0, h - 0.436, face + 0.042], 0.169, brass, 7);
  block(0, h - 0.436, face + 0.054, 0.31, 0.062, 0.054, hues[site]);
  panel(tape(), 0, 0.34, face - 0.042, w * 0.85, 0.13);
}
function drum({ bar, block, panel }: Kit, w: number, d: number, h: number, site: Site, id: number) {
  bar([0, 0.11, 0], [0, h - 0.11, 0], w * 0.495, steel, 10);
  for (const y of [0.28, h * 0.52, h - 0.25]) {
    bar([0, y - 0.095, 0], [0, y + 0.095, 0], w * 0.5, dark, 10);
    bar([0, y + 0.031, 0], [0, y + 0.087, 0], w * 0.501, hues[site], 10);
  }
  for (const s of pair) {
    block(0, s === 1 ? 0.11 : h - 0.11, 0, w, 0.22, d, iron);
    block(s * w * 0.44, h * 0.5, d * 0.39, 0.19, h - 0.08, 0.21, black);
    block(s * w * 0.44, h * 0.5, -d * 0.39, 0.19, h - 0.08, 0.21, iron);
  }
  block(0, h * 0.56, d * 0.46, 0.58, 1.96, 0.32, black);
  for (let i = 0; i < 8; i++) block(0, h * 0.4 + i * 0.17, d * 0.526, 0.31, 0.061, 0.056, i > id % 6 ? iron : ice);
  panel(enamel('O2', bone), 0, h * 0.79, d * 0.53, 0.53, 0.28);
}

// Rough-cut basalt in the mine. The top face remains just below the climber's feet.
function stone({ p, g }: Kit, w: number, d: number, h: number, id: number, variant: number) {
  const { faces, grain, vein } = seam(variant);
  const r = random(id);
  const ring = (f: number, s: number) =>
    Array.from({ length: 9 }, (_, i): Point => {
      const a = (i * 2 * Math.PI) / 9,
        t = s * (0.84 + r() * 0.16);
      return p(w * 0.5 * Math.sin(a) * t, h * f, d * 0.5 * Math.cos(a) * t);
    });
  let prev = ring(0, 1.025);
  for (const [y, s] of [
    [0.28, 1.025],
    [0.63, 1],
    [0.66, 0.99],
    [0.95, 0.78],
    [1, 0.58],
  ] as const) {
    const next = ring(y, s);
    for (let i = 0; i < 9; i++) {
      const j = (i + 1) % 9;
      const hue = y === 0.66 ? vein : y < 0.5 ? faces[1] : faces[3];
      g.tri(prev[i]!, next[i]!, next[j]!, tint(hue, 0.54 + r() * 0.67));
      g.tri(prev[i]!, prev[j]!, next[j]!, tint(hue, 0.55 + r() * 0.47));
      if (y === 1) g.tri(next[i]!, next[j]!, p(0, h, 0), grain);
    }
    prev = next;
  }
  // Fan from the front shoulder of the outcrop. Keep each tip inside the climbable cap.
  for (let i = -2; i <= 2; i++) {
    const foot = p(0.17 * i, 1.32, d * 0.41),
      tip = p(0.24 * i, 0, d * 0.478);
    spike(g, ...foot, 0.55 + r() * 0.96, 0.087 + r() * 0.114, tip[0] - foot[0], tip[2] - foot[2], r);
  }
}

export function stores(
  g: G,
  object: Cover,
  r: Pick<Room, 'x' | 'z' | 'role'>,
  site: Site,
  id: number,
  variant = 0,
  floor?: number,
) {
  const { x, z, kind, h } = object,
    w = Math.max(object.w, object.d),
    d = Math.min(object.w, object.d);
  const facing = object.w >= object.d ? (z < r.z ? 'N' : 'S') : x < r.x ? 'W' : 'E';
  const k = wallKit(g, x, z, facing, floor);
  const col =
    site === 'wreck' ? (id % 2 ? '#935134' : '#55433c') : site === 'cave' ? '#75604d' : id % 2 ? '#365e73' : steel;
  k.block(0, 0.008, 0, w + 0.19, 0.016, d + 0.19, '#10151c');
  switch (kind) {
    case 'bank':
      if (r.role === 'box') {
        // A reinforced, freestanding blast screen. The X braces and shear pins
        // belong to the destructible face, never to the room's permanent door.
        k.block(0, h / 2, 0, w - 0.08, h - 0.04, d - 0.1, '#242936');
        for (const side of pair) {
          const z = side * (d * 0.5 - 0.055);
          k.block(0, h / 2, z, w - 0.1, h - 0.07, 0.06, iron);
          for (const s of pair) {
            k.bar([s * (w / 2 - 0.16), 0.18, z], [s * (-w / 2 + 0.16), h - 0.18, z], 0.065, edge, 5);
            k.block(s * (w / 2 - 0.095), h / 2, z, 0.16, h, 0.13, black);
            for (const y of [0.26, h - 0.26]) k.block(s * (w / 2 - 0.095), y, z, 0.17, 0.093, 0.14, amber);
          }
          if (w > 6) {
            // Three steel leaves share one set of pins. Leave the X braces
            // and amber pulls visible from both sides as the panel folds.
            for (const s of pair) {
              const seam = (s * w) / 6;
              k.block(seam, h * 0.5, z, 0.086, h - 0.08, 0.145, black);
              for (let pin = 0; pin < 5; pin++) {
                const y = 0.38 + (pin * (h - 0.76)) / 4;
                k.block(seam, y, z, 0.21, 0.11, 0.163, pin === 2 ? amber : edge);
              }
              for (const end of pair) {
                const y = h * 0.5 + end * (h / 2 - 0.29);
                k.block((s * w) / 4, y, z, w / 2 - 0.55, 0.14, 0.14, black);
                for (let i = 0; i < 4; i++) k.block(s * (0.62 + i * 0.27), y, z, 0.11, 0.142, 0.16, amber, 0, -0.4);
              }
            }
          }
          k.block(0, h / 2, z, 0.65, 0.36, 0.14, black);
          for (let i = -1; i <= 1; i++) k.block(i * 0.16, h / 2, z, 0.067, 0.25, 0.16, i ? brass : amber, 0, -0.27);
        }
        return;
      }
      return cabinet(k, w, d, h, r.role === 'roll', id);
    case 'bed':
      return bunk(k, w, d, h, r.role === 'ward', id);
    case 'crate':
      return crate(k, w, d, h, col, r.role, site, id);
    case 'pipe':
      return manifold(k, w, d, h, col, site);
    case 'rack':
      return stack(k, w, d, h, id, r.role, site);
    case 'table':
      return table(k, w, d, h, r.role, site);
    case 'rock':
      return stone(k, w, d, h, id, variant);
    case 'tank':
      return drum(k, w, d, h, site, id);
    case 'pillar': {
      k.block(0, h / 2, 0, w - 0.14, h - 0.024, d - 0.14, iron);
      for (const u of pair)
        for (const v of pair) k.block(u * (w * 0.5 - 0.115), h * 0.5, v * (d * 0.5 - 0.115), 0.23, h, 0.23, black);
      for (const y of [0.21, h * 0.48, h - 0.22]) k.block(0, y, 0, w + 0.024, 0.39, d + 0.024, dark);
      k.block(0, 1.95, 0, w - 0.05, 0.32, d - 0.039, verdigris);
      k.panel(tape(), 0, 1.59, d / 2 - 0.054, 0.97, 0.16);
      k.panel(gouge(2), 0, 1.12, d / 2 - 0.054, 0.65, 0.71);
      if (r.role === 'box') {
        const q = random(id);
        for (let j = 0; j < 10; j++) {
          const u = (q() - 0.5) * w * 0.66,
            height = 2 + j * 0.64;
          const root = k.p(u, height, d * 0.436),
            tip = k.p(u + (q() - 0.5) * 0.32, height, d * 0.507);
          spike(g, ...root, 1.38, 0.154, tip[0] - root[0], tip[2] - root[2], q);
        }
      }
    }
  }
}
