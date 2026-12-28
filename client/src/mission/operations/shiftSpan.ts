// Perimeter cuts keep the existing corridor floor and the hull's impassable edge.
// Their outer surfaces sit beyond the rail, on this landing even at a grade change.
import type { G } from '../render/g.ts';
import { bone, brass } from '../wreck/insignia.ts';
import { black, copper, dark, edge, iron, steel, wire } from '../wreck/kit.ts';
import { tape, wardCross } from '../wreck/walkStamps.ts';
import { deck, type ExpeditionPlan, type Hall } from './expeditionPlan.ts';
import { random } from './land.ts';
import { stone } from './shiftCave.ts';
import { plating, seam } from './shiftHull.ts';
import { amber, enamel, ice, pair, plate, type Kit } from './shiftKit.ts';
import { jamb } from './shiftPassage.ts';
import { drift } from './shiftReveal.ts';
import { elevation } from './shiftStrata.ts';
import { horizon, outside, weather } from './shiftVistas.ts';

import { dispatchRack } from './shiftAftermath.ts';
import { lake, reach, reflection } from './shiftLake.ts';
const height = 9.3;
const halfLength = (h: Hall) => (h.alongX ? h.w : h.d) / 2;
export function perimeter(g: G, h: Hall, plan: ExpeditionPlan) {
  return jamb(g, h, h.exterior!, deck + elevation(plan, h.z));
}

// A tilted rescue capsule is wedged on the torn cradle. Weather enters above it.
function cradle({ p, bar, block, panel, g }: Kit, plan: ExpeditionPlan, half: number) {
  const cold = plan.province.climate === 'snow';
  const x = half * 0.62;
  const tilt = (q: number) => q * 0.27;
  const colour = cold ? '#8c9caa' : '#99725a';
  for (const s of pair) {
    // Two landing skids and their sheared-away stays.
    const v = -3.6 + s * 0.66;
    bar([x - 2, -1.19, v], [x + 2, -0.12, v], 0.126, iron, 6);
    bar([x + 1.86, -0.22, v], [half, -2.63, v], 0.24, dark);
    bar([x - 0.95, -0.92, v], [x - 0.97, 0.18, v], 0.15, steel);
  }
  for (let i = -4; i <= 4; i++) {
    const u = 0.42 * i;
    const span = 1.15 - 0.037 * i * i;
    block(x + u, 0.23 + tilt(u), -3.6, 0.472, 2 * span, 1.93 * span, i === -3 || i === 2 ? brass : colour, 0, 0.26);
    if (i > -4 && i < 4) block(x + u, 0.68 + tilt(u), -3.6 + 0.9 * span, 0.412, 0.44, 0.12, '#193443', 0, 0.26);
    if (cold) block(x + u, 0.25 + span + tilt(u), -3.65, 0.425, 0.064, 1.58 * span, '#dee4e5', 0, 0.26);
  }
  panel(wardCross(), x, -0.025, -2.474, 0.65, 0.65);
  // A larger section of ribbing remains attached at the other end of the tear.
  for (let i = 0; i < 5; i++) {
    const dx = 0.33 * (i + 1);
    const a = p(-half + dx, 6.81, -0.61);
    const b = p(-half + dx + 0.91, 3.91 + 0.17 * i, -3.61);
    const c = p(-half + dx + 0.2, 3.08 + 0.39 * i, -2.03);
    g.tri(a, b, c, i % 2 ? iron : copper);
    g.rod(a, b, 0.057, steel);
  }
  wire(
    g,
    [
      p(-half, 6.33, -0.46),
      p(-half + 1.2, 5.2, -0.64),
      p(-half + 2.33, 4.91, -0.8),
      p(-half + 3.12, 3.41, -1.14),
      p(-half + 3.2, 2.28, -1.81),
    ],
    0.052,
    black,
  );
}

// An inspection truss and hinged radiator wing are attached to the outboard seam.
// Keep the middle of the limb clear all the way up to the overhead sky.
function radiator({ bar, block, p, g }: Kit, half: number, id: number) {
  const sign = id % 2 ? -1 : 1;
  const x = sign * half * 0.75;
  for (const s of pair) {
    const u = x + s * 0.38;
    bar([u, -2.78, -0.34], [u, 4.82, -5.43], 0.082, iron);
    bar([u, -1.02, -5.43], [u, 5.27, -5.43], 0.124, steel);
    for (let j = 0; j < 5; j++) bar([u, 1.35 * j - 1.05, -5.39], [x - s * 0.38, 1.35 * j + 0.3, -5.39], 0.044, copper);
  }
  block(x, 5.3, -5.43, 1.31, 0.38, 1.02, black);
  block(x, 5.57, -5.43, 0.39, 0.16, 0.48, '#ff6347');
  for (let j = 0; j < 3; j++) {
    const start = x - sign * (0.35 + 1.21 * j);
    const end = start - sign * 1.15;
    const low = 4.37 - j * 0.2;
    const a = p(start, low, -5.5),
      b = p(end, low - 0.18, -5.5),
      c = p(end, low + 1.26, -6.3),
      d = p(start, low + 1.44, -6.3);
    g.quad(a, b, c, d, '#202840');
    g.rod(a, b, 0.041, edge);
    g.rod(c, d, 0.041, edge);
    g.rod(b, c, 0.033, steel);
    for (let i = 1; i < 6; i++) {
      const y = low + i * 0.24;
      const v = -5.5 - i * 0.133;
      bar([start, y, v], [end, y - 0.18, v], 0.017, '#566988');
    }
  }
  for (let i = 0; i < 3; i++) {
    const u = sign * (-half + 1.46 + i * 0.51);
    bar([u, -2, -2.11], [u, 1.82 + i * 0.4, -2.11], 0.037, steel);
    block(u, 1.86 + i * 0.4, -2.11, 0.092, 0.142, 0.13, ice);
  }
}

function workings({ bar, p, g, block }: Kit, plan: ExpeditionPlan, half: number, id: number) {
  const { vein, lip, faces } = stone(plan.variant);
  const r = random(id * 73 + plan.seed);
  for (const s of pair) {
    const u = (half - 0.47) * s;
    bar([u, -6, -3.9], [u, 7.6, -4.76], 0.227, iron, 6);
    for (let i = 0; i < 8; i++) {
      const z = -0.6 - 0.7 * i;
      const a = p(s * half, 8.1, z);
      const b = p(s * (half - r() * 3.68), 8.7, z - 0.11);
      const c = p(s * (half - r() * 1.14), 0.68 + r() * 5.1, z - 0.29);
      g.tri(a, b, c, faces[i % 5]!);
      g.rod(b, c, 0.043, i % 3 ? vein : lip);
    }
    block(u, 4.46, -4.71, 0.92, 0.34, 1.9, iron);
    for (let i = 0; i < 5; i++) {
      const x = s * (half - 0.52 - i * 0.81);
      bar([x, 7.5, -0.34], [x - 0.16, 6.3 - r() * 1.38, -0.59], 0.096, faces[3]);
      block(x, 6.11, -0.42, 0.072, 0.39, 0.096, vein);
    }
  }
  for (const z of [-4.38, -4.97]) bar([-half, 4.64, z], [half, 4.64, z], 0.057, steel, 5);
}

function railing(k: Kit, plan: ExpeditionPlan, half: number) {
  const { p, g, bar, block, mat } = k;
  const n = Math.ceil(half / 1.75);
  const width = (half * 2) / n;
  const accent = weather(plan)[0];
  for (let i = 0; i < n; i++) {
    const u = -half + (i + 0.5) * width;
    for (let j = 0; j < 3; j++) mat(plate('deck', (i + j) % 4, j === 0 ? 'pool' : 'dim'), u, 0, 1.17 + 2 * j, width, 2);
    for (const v of [0.36, 5.86]) {
      block(u, 0.019, v, width, 0.032, 0.068, v < 1 ? brass : steel);
      block(u, 0.021, v + 0.09, width, 0.035, 0.027, black);
    }
    const x = u - width * 0.5;
    block(x, 0.64, 0.081, 0.16, 1.28, 0.19, steel);
    block(x, 0.49, 0.081, 0.18, 0.13, 0.21, accent);
    // Spliced rail sections seat in dark cast shoes. The inset reflectors face
    // down the walk, leaving the sightline above the rail completely clear.
    if (i) {
      block(x, 0.064, 0.12, 0.42, 0.128, 0.39, dark);
      block(x, 1.12, 0.071, 0.36, 0.19, 0.208, iron);
      block(x, 1.11, 0.18, 0.22, 0.06, 0.024, i % 2 ? amber : accent);
      for (const s of pair) {
        bar([x + s * 0.31, 0.052, 0.154], [x + s * 0.065, 0.34, 0.154], 0.045, steel);
        block(x + s * 0.186, 1.12, 0.071, 0.041, 0.197, 0.222, steel);
      }
    }
    // A suspended power lead drops below the middle rail, held with a
    // contrasting ferrule at the low point of each bay.
    const middle = p(u, 0.475, -0.026);
    wire(
      g,
      [
        p(x, 0.743, -0.026),
        p(u - width * 0.23, 0.532, -0.026),
        middle,
        p(u + width * 0.23, 0.532, -0.026),
        p(x + width, 0.743, -0.026),
      ],
      0.023,
      black,
    );
    block(u, 0.475, -0.026, 0.126, 0.069, 0.075, plan.site === 'cave' ? copper : brass);
    for (const s of pair) {
      block(u + s * width * 0.34, -0.28, -0.08, 0.22, 0.56, 0.49, iron);
      bar([u + s * width * 0.34, -0.23, -0.14], [u, -1.33, -0.18], 0.072, copper);
    }
    // Individual tilted baffles are visible below a soldier looking over the edge.
    g.quad(p(x, -0.94, -0.12), p(x + width, -0.94, -0.12), p(x + width, -2.46, -0.73), p(x, -2.46, -0.73), dark);
    if (i % 2 === 0) mat(tape(), u, 0.025, 0.65, width * 0.73, 0.17);
  }
  block(0, -0.18, 0.31, half * 2, 0.36, 0.89, iron);
  for (const y of [0.33, 0.76, 1.12])
    bar([-half, y, 0.071], [half, y, 0.071], y > 1 ? 0.076 : 0.044, y > 1 ? brass : steel, 6);
  for (const s of pair) {
    const u = s * (half - 0.16);
    block(u, 3.64, 0.066, 0.32, 7.28, 0.27, dark);
    block(u, 2.26, 0.18, 0.12, 3.11, 0.053, accent);
    block(u, 6.02, 3.17, 0.33, 0.54, 6.1, iron);
    bar([u, 4.53, 0.15], [u, 6.06, 1.82], 0.247, iron);
    bar([u, 4.53, 6.15], [u, 6.06, 4.41], 0.247, iron);
    block(u, 5.72, 3.17, 0.24, 0.12, 1.51, amber);
  }
}

export function outsideWalk(g: G, plan: ExpeditionPlan, h: Hall, id: number) {
  const k = perimeter(g, h, plan);
  const half = halfLength(h);
  const { p, bar, block } = k;
  const cave = plan.site === 'cave',
    orbit = plan.site === 'derelict';
  const depth = cave ? reach : 6.7;
  const floor = deck + elevation(plan, h.z);
  const rear = jamb(g, h, -h.exterior!, floor);
  const wall = height + 0.02;
  if (cave) seam(rear, -half, half, wall, id, plan.variant, true);
  else plating(rear, -half, half, wall, plan, id);
  // Both ends terminate against real hull. The threshold remains six metres wide.
  for (const s of pair) {
    const x = s * (half - 0.025);
    block(x, 1.44, -depth / 2, 0.1, 15.88, depth + 0.36, dark);
    block(x, (height + 5.9) * 0.5, 3.17, 0.12, height - 5.87, 6.03, black);
    block(x, 3.2, -0.86, 0.32, 6.77, 1.69, iron);
    bar([x, 0.21, -2.58], [x, 6.37, -0.57], 0.176, steel);
    bar([x, 5.83, -6.2], [x, 3.17, -0.82], 0.12, copper);
  }
  // The bottom closes out of sight below the walkway. In orbit a continuous survey
  // wraps from the planet below the rail up over the traveller's head.
  const low = -6.35;
  outside(k, plan, 0, (height + low) / 2, -depth, half * 2, height - low);
  const sky = (y: number, inner: number) => {
    g.tile(
      horizon(plan, k.side),
      p(-half, y, -depth),
      p(half, y, -depth),
      p(half, y, inner),
      p(-half, y, inner),
      [-half, 0, half, 0],
      94,
    );
  };
  if (orbit) {
    sky(height, 6.5);
    sky(low, 0.27);
    radiator(k, half, id);
  } else {
    block(0, height - 0.12, (6.7 - depth) * 0.5, 2 * half, 0.28, depth + 6.72, cave ? '#302c36' : dark);
    block(0, low, -3.2, 2 * half, 0.23, 7.29, cave ? '#0b242e' : iron);
    if (cave) {
      workings(k, plan, half, id);
      lake(k, plan, half, id);
    } else cradle(k, plan, half);
  }
  railing(k, plan, half);
  dispatchRack(rear, plan, half);
  // Maintenance placards are part of the inner bulkhead, clear of path signage.
  rear.panel(enamel(orbit ? 'EVA' : cave ? 'ORE' : 'PODS', bone), 0, 2.83, 0.21, 2.31, 0.48);
  for (const s of pair) {
    const x = s * (half - 0.51);
    bar([x, 6.06, 6.17], [x, 6.06, 0.07], 0.112, iron);
    block(x, 6.26, 4.86, 0.61, 0.22, 1.86, steel);
  }
}

export function spanLife(g: G, plan: ExpeditionPlan, h: Hall, id: number, t: number) {
  const k = perimeter(g, h, plan);
  const { block, bar } = k;
  const half = halfLength(h);
  drift(k, plan, half - 0.4, id, t);
  if (plan.site !== 'cave') return;
  const phase = 0.16 * t + id;
  const u = Math.sin(phase) * (half - 1.94);
  const lean = 0.077 * Math.cos(phase);
  const x = u + lean;
  reflection(k, plan, half, t, x);
  for (const s of pair) {
    const z = -4.67 + s * 0.3;
    block(u, 4.61, z, 0.68, 0.24, 0.25, iron);
    bar([u, 4.49, z], [x, 3.88, z], 0.068, steel);
    for (const sign of pair) bar([x, 3.88, z], [x + 0.81 * sign, 3.17, z], 0.068, copper);
  }
  block(x, 2.89, -4.67, 1.68, 0.64, 1.07, iron);
  block(x, 2.61, -4.67, 1.19, 0.38, 0.74, black);
  block(x, 3.21, -4.67, 1.77, 0.14, 1.2, brass);
  for (const sign of pair) block(x + 0.67 * sign, 2.94, -4.09, 0.14, 0.25, 0.11, amber);
}
