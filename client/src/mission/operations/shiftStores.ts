// These are the solids of a room's plan, dressed in local axes. The long axis, the standing height and the
// exact bounds come from the same one the room collides with. Soft goods sit inside the stretcher frame.
import type { G, Point } from '../render/g.ts';
import { black, dark, edge, iron, copper, steel, tint } from '../wreck/kit.ts';
import { bone, brass, plate, verdigris } from '../wreck/insignia.ts';
import { skin } from '../wreck/skins.ts';
import { stamp } from '../wreck/stamps.ts';
import { spike } from '../wreck/crystal.ts';
import { gouge, hand, tagBoard, tape, wardCross } from '../wreck/walkStamps.ts';
import type { Cover, Role, Room, Site } from './expeditionPlan.ts';
import { random } from './land.ts';
import { amber, deck, enamel, hues, ice, type Kit, pair, wallKit } from './shiftKit.ts';

function crate({ block, panel, mat }: Kit, w: number, d: number, h: number, col: string, sealed: boolean) {
  block(0, h / 2, 0, w - 0.09, h - 0.075, d - 0.08, black);
  block(0, h / 2, 0, w - 0.04, h - 0.21, d - 0.05, col);
  block(0, h - 0.12, 0, w, 0.14, d, dark);
  mat(stamp(4), 0, h - 0.046, 0, w * 0.63, d * 0.83);
  for (const s of pair) {
    block(w * 0.33 * s, h / 2, 0, 0.155, h, d, iron);
    block(w * 0.33 * s, h - 0.01, 0, 0.079, 0.025, d, edge);
    for (const end of pair) {
      block((w * 0.5 - 0.11) * s, h / 2, (d * 0.5 - 0.11) * end, 0.22, h, 0.22, steel);
      block(w * 0.33 * s, h * 0.54, (d * 0.5 + 0.01) * end, 0.21, 0.46, 0.069, black);
      block(w * 0.33 * s, h * 0.58, (d * 0.5 + 0.056) * end, 0.143, 0.15, 0.039, brass);
    }
    block(0.16, h * 0.2, (s * d) / 2, w * 0.46, 0.059, 0.048, dark);
    block(-0.19, h * 0.7, (s * d) / 2, w * 0.18, 0.11, 0.046, sealed ? amber : bone);
  }
  panel(sealed ? gouge(1) : tape(), 0, h * 0.4, d / 2 + 0.017, w * 0.56, sealed ? 0.94 : 0.19);
}

function cabinet({ block, panel, mat }: Kit, w: number, d: number, h: number, roll: boolean, id: number) {
  const face = d * 0.5;
  block(0, h * 0.4, 0, w - 0.18, h * 0.8, d - 0.12, dark);
  block(0, h - 0.22, -0.06, w, 0.44, d - 0.17, iron);
  block(0, 0.15, 0, w, 0.3, d, black);
  mat(skin('seam', 2), 0, h + 0.005, 0, w * 0.87, d * 0.6);
  for (const s of pair) {
    block(s * w * 0.287, 0.76, face - 0.09, w * 0.368, 1.01, 0.176, plate);
    block(s * w * 0.281, 0.76, face + 0.011, w * 0.301, 0.95, 0.04, black);
    for (let j = 0; j < 5; j++) block(s * w * 0.281, 0.4 + j * 0.174, face + 0.041, w * 0.28, 0.115, 0.049, iron);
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
      h * 0.836,
      0,
      0.296,
      0.102,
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
  if (id % 3 !== 1) {
    mat(stamp(1), 0.68, h + 0.008, 0, 0.77, 0.88);
    mat(hand(1), 0.27, h + 0.009, 0.16, 0.24, 0.4);
    mat(stamp(1), -0.51, 0.021, d * 0.94, 1.19, 2.4);
    g.rod(p(0.21, 0.58, d * 0.5), p(0.17, 0.13, d * 0.52), 0.025, copper);
  } else if (ward) mat(wardCross(), -0.32, h + 0.01, 0, 0.51, 0.58);
}

function stack({ block, panel, mat }: Kit, w: number, d: number, h: number, id: number, role: Role, site: Site) {
  const r = random(id),
    div = w / 4;
  block(0, h * 0.5, 0, w - 0.084, h, d - 0.068, black);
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
      for (let k = 0; k < 6; k++) block(x, h - 0.51 - k * 0.072, f + 0.034, div * 0.57, 0.033, 0.058, black);
      block(x + div * 0.267, h * 0.53, f + 0.049, 0.057, 0.28, 0.078, steel);
      block(x, h - 0.284, f + 0.037, 0.42, 0.129, 0.047, i === 2 ? hues[site] : edge);
      if (i === 1 || i === 2) panel(hand(i), x, h * 0.47, f + 0.046, 0.365, 0.47);
    }
  }
  mat(skin('seam', 0), 0, h + 0.005, 0, w * 0.77, d * 0.73);
  const tag = role === 'ward' ? 'MEDICAL' : role === 'arrival' ? 'PUNCH IN' : 'SHIFT 03';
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

function manifold({ block, bar, panel }: Kit, w: number, d: number, h: number, col: string) {
  block(0, h * 0.29, 0, w, h * 0.58, d - 0.12, dark);
  for (const s of pair) {
    const y = h - 0.436,
      v = s * d * 0.243;
    bar([-w / 2, y, v], [w / 2, y, v], 0.397, col, 7);
    for (const a of [-1, -0.5, 0.5, 1]) {
      const u = a * (w / 2 - 0.14);
      bar([u - 0.08, y, v], [u + 0.08, y, v], 0.435, iron, 8);
      block(u, h * 0.32, v, 0.16, h * 0.67, 0.82, edge);
    }
  }
  panel(tape(), 0, 0.34, d / 2 - 0.042, w * 0.85, 0.13);
}
function drum({ bar, block, panel }: Kit, w: number, d: number, h: number, site: Site, id: number) {
  bar([0, 0.11, 0], [0, h - 0.11, 0], w * 0.495, steel, 10);
  for (const y of [0.28, h * 0.52, h - 0.25]) {
    bar([0, y - 0.095, 0], [0, y + 0.095, 0], w * 0.5, dark, 10);
    bar([0, y + 0.031, 0], [0, y + 0.087, 0], w * 0.501, hues[site], 10);
  }
  for (const s of pair) {
    block(0, s === 1 ? 0.11 : h - 0.11, 0, w, 0.22, d, iron);
    block(s * w * 0.44, h * 0.5, d * 0.39, 0.19, h, 0.21, black);
    block(s * w * 0.44, h * 0.5, -d * 0.39, 0.19, h, 0.21, iron);
  }
  block(0, h * 0.56, d * 0.46, 0.58, 1.96, 0.32, black);
  for (let i = 0; i < 8; i++) block(0, h * 0.4 + i * 0.17, d * 0.526, 0.31, 0.061, 0.056, i > id % 6 ? iron : ice);
  panel(enamel('O2', bone), 0, h * 0.79, d * 0.53, 0.53, 0.28);
}

// Rough-cut basalt in the mine. The top face remains just below the climber's feet.
function stone({ p, g }: Kit, w: number, d: number, h: number, id: number) {
  const r = random(id);
  const ring = (f: number, s: number) =>
    Array.from({ length: 9 }, (_, i): Point => {
      const a = (i * 2 * Math.PI) / 9,
        t = s * (0.84 + r() * 0.16);
      return p(w * 0.5 * Math.sin(a) * t, h * f, d * 0.5 * Math.cos(a) * t);
    });
  let prev = ring(0, 1.11);
  for (const [y, s] of [
    [0.28, 1.1],
    [0.66, 1],
    [0.95, 0.78],
    [1, 0.58],
  ] as const) {
    const next = ring(y, s);
    for (let i = 0; i < 9; i++) {
      const j = (i + 1) % 9;
      const hue = y < 0.5 ? '#474342' : '#70635a';
      g.tri(prev[i]!, next[i]!, next[j]!, tint(hue, 0.54 + r() * 0.67));
      g.tri(prev[i]!, prev[j]!, next[j]!, tint(hue, 0.55 + r() * 0.47));
      if (y === 1) g.tri(next[i]!, next[j]!, p(0, h, 0), '#7e7766');
    }
    prev = next;
  }
  for (let i = 0; i < 7; i++)
    spike(g, ...p(w * 0.21, 1.24, d * 0.24), 0.5 + r() * 1.18, 0.078 + r() * 0.18, 0.092, r() * 0.56, r);
}

export function stores(g: G, object: Cover, r: Room, site: Site, id: number) {
  const { x, z, kind, h } = object,
    w = Math.max(object.w, object.d),
    d = Math.min(object.w, object.d);
  const facing = object.w >= object.d ? (z < r.z ? 'N' : 'S') : x < r.x ? 'W' : 'E';
  const k = wallKit(g, x, z, facing);
  const col =
    site === 'wreck' ? (id % 2 ? '#935134' : '#55433c') : site === 'cave' ? '#75604d' : id % 2 ? '#365e73' : steel;
  k.block(0, 0.008, 0, w + 0.19, 0.016, d + 0.19, '#10151c');
  switch (kind) {
    case 'bank':
      return cabinet(k, w, d, h, r.role === 'roll', id);
    case 'bed':
      return bunk(k, w, d, h, r.role === 'ward', id);
    case 'crate':
      return crate(k, w, d, h, col, r.role === 'box');
    case 'pipe':
      return manifold(k, w, d, h, col);
    case 'rack':
      return stack(k, w, d, h, id, r.role, site);
    case 'table':
      return table(k, w, d, h, r.role, site);
    case 'rock':
      return stone(k, w, d, h, id);
    case 'tank':
      return drum(k, w, d, h, site, id);
    case 'pillar': {
      k.block(0, h / 2, 0, w - 0.14, h, d - 0.14, iron);
      for (const u of pair)
        for (const v of pair) k.block(u * (w * 0.5 - 0.115), h * 0.5, v * (d * 0.5 - 0.115), 0.23, h, 0.23, black);
      for (const y of [0.21, h * 0.48, h - 0.22]) k.block(0, y, 0, w, 0.39, d, dark);
      k.block(0, 1.95, 0, w - 0.05, 0.32, d - 0.039, verdigris);
      k.panel(tape(), 0, 1.52, d / 2, 0.97, 0.16);
      k.panel(gouge(2), 0, 1.12, d / 2 - 0.054, 0.65, 0.71);
      if (r.role === 'box') {
        const q = random(id);
        for (let j = 0; j < 13; j++)
          spike(g, x + (q() - 0.5) * w, deck + 2 + j * 0.56, z + (q() - 0.5) * d, 1.61, 0.21, q() - 0.5, q() - 0.5, q);
      }
    }
  }
}
