// A label across the lower drawer, one letter and a piece of the last occupant's kit.
// Each item belongs to the paper read at this particular locker.
import type { G } from '../render/g.ts';
import { black, copper, dark, edge, iron, steel } from '../wreck/kit.ts';
import { bone, brass } from '../wreck/insignia.ts';
import { deck, type ExpeditionPlan, type Room } from './expeditionPlan.ts';
import { shaftTop, type Walk } from './shiftGalleries.ts';
import { amber, enamel, ice, pair, type Kit, wallKit } from './shiftKit.ts';

function dial({ block, bar }: Kit, cracked: boolean) {
  const centre = 0.22;
  const y = 0.924;
  const r = cracked ? 0.142 : 0.239;
  bar([centre, y, 0.081], [centre, y, 0.228], r + 0.027, cracked ? brass : iron, 14);
  bar([centre, y, 0.228], [centre, y, 0.234], r, bone, 14);
  const line = (a: number, length: number, width: number, depth: number) => {
    bar([centre, y, depth], [centre + Math.sin(a) * r * length, y + Math.cos(a) * r * length, depth], width, black);
  };
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    block(centre + Math.sin(a) * r * 0.88, y + Math.cos(a) * r * 0.88, 0.239, 0.022, 0.021, 0.01, dark);
  }
  line(((2 + 54 / 60) * Math.PI) / 6, 0.58, 0.014, 0.245);
  line((54 * Math.PI) / 30, 0.82, 0.012, 0.252);
  if (cracked) {
    bar([0.26, 0.907, 0.262], [0.292, 0.862, 0.262], 0.006, steel);
    bar([0.292, 0.862, 0.262], [0.318, 0.86, 0.262], 0.005, iron);
    bar([0.292, 0.862, 0.262], [0.271, 0.812, 0.262], 0.005, iron);
    block(centre, y + r + 0.026, 0.149, 0.057, 0.044, 0.06, brass);
    block(centre, 0.74, 0.127, 0.34, 0.066, 0.21, dark);
  }
}
function object(k: Kit, plan: ExpeditionPlan) {
  const { block, bar, p, g } = k;
  const v = plan.variant;
  if (plan.site === 'wreck') {
    if (v === 0) {
      bar([-0.012, 0.691, 0.296], [0.379, 0.826, 0.296], 0.031, '#3c71ad', 6);
      bar([0.379, 0.826, 0.296], [0.422, 0.841, 0.296], 0.021, bone, 6);
      bar([0.421, 0.841, 0.296], [0.434, 0.846, 0.296], 0.008, black);
      block(0.368, 0.73, 0.188, 0.123, 0.134, 0.285, iron);
    } else if (v === 1) dial(k, false);
    else {
      bar([-0.125, 0.751, 0.23], [0.452, 0.751, 0.23], 0.083, '#dedbc5', 8);
      for (const x of [-0.082, 0.412]) bar([x - 0.046, 0.751, 0.23], [x + 0.046, 0.751, 0.23], 0.093, brass, 8);
      for (const x of [0.09, 0.12, 0.14]) block(x, 0.753, 0.314, 0.026, 0.096, 0.016, black);
    }
  } else if (plan.site === 'cave') {
    if (v === 0) {
      bar([-0.391, 0.734, 0.254], [0.263, 0.841, 0.254], 0.058, copper, 5);
      block(0.26, 0.843, 0.245, 0.18, 0.37, 0.18, steel, 0, 0.17);
      block(0.22, 1.006, 0.244, 0.274, 0.077, 0.21, iron, 0, 0.17);
      for (const x of [-0.12, -0.057]) block(x, 0.783, 0.311, 0.023, 0.087, 0.011, black);
    } else if (v === 1) {
      bar([0.24, 0.677, 0.17], [0.24, 0.87, 0.17], 0.174, brass, 8);
      bar([0.25, 0.864, 0.17], [0.25, 1.074, 0.17], 0.122, '#303d43', 8);
      for (const s of pair) bar([0.24 + 0.14 * s, 0.81, 0.21], [0.28 + 0.107 * s, 1.14, 0.21], 0.022, copper);
      block(0.274, 1.11, 0.19, 0.371, 0.088, 0.28, brass, 0, -0.127);
      g.tri(p(0.125, 0.792, 0.339), p(0.263, 0.814, 0.351), p(0.192, 0.724, 0.349), copper);
    } else {
      block(0.219, 0.889, 0.18, 0.342, 0.439, 0.226, dark);
      bar([0.326, 1.08, 0.19], [0.376, 1.17, 0.19], 0.018, steel);
      block(0.215, 1.01, 0.303, 0.222, 0.054, 0.016, brass);
      for (let i = 0; i < 4; i++) block(0.219, 0.766 + i * 0.04, 0.295, 0.265, 0.018, 0.014, edge);
    }
  } else if (v === 0) {
    block(0.182, 0.869, 0.116, 0.684, 0.394, 0.034, brass);
    g.tri(p(-0.155, 1.059, 0.136), p(0.511, 1.059, 0.136), p(0.19, 0.839, 0.136), bone);
    block(0.189, 0.847, 0.15, 0.082, 0.09, 0.023, copper);
  } else if (v === 1) {
    block(0.22, 0.703, 0.171, 0.628, 0.072, 0.271, black);
    block(0.074, 0.782, 0.171, 0.321, 0.113, 0.25, '#48322f');
    block(0.308, 0.864, 0.171, 0.379, 0.224, 0.268, '#62443b', 0, 0.18);
    block(0.35, 0.966, 0.177, 0.224, 0.033, 0.173, black);
    for (let i = 0; i < 3; i++) block(0.1 + i * 0.051, 0.854 + i * 0.023, 0.306, 0.024, 0.083, 0.019, bone, 0, -0.45);
  } else dial(k, true);
}

export function leftBehind(g: G, room: Room, plan: ExpeditionPlan, approach: number, f: Walk) {
  const k = wallKit(g, room.x + f.u, room.z + f.v, approach === 1 ? 'N' : 'S', deck + shaftTop);
  const { block, bar, panel, p } = k;
  const { h, d, w } = f;
  block(0, h / 2, -d / 2 + 0.035, w - 0.168, h, 0.07, dark);
  for (const s of pair) {
    block(s * (w / 2 - 0.042), h / 2, 0, 0.084, h, d, steel);
    block(s * (w / 2 - 0.105), 1.16, -0.193, 0.044, 1.53, 0.081, edge);
  }
  for (const y of [0.047, 0.61, 1.24, h - 0.044]) block(0, y, 0.035, w - 0.168, 0.089, d - 0.07, iron);
  block(0, 0.309, 0.023, w - 0.14, 0.514, 0.598, edge);
  panel(enamel('PERSONAL', bone), -0.137, 0.32, 0.334, 0.86, 0.179);
  block(0.517, 0.321, 0.34, 0.208, 0.172, 0.036, dark);
  block(0.517, 0.321, 0.369, 0.154, 0.034, 0.036, brass);
  // Half-open tambour door. The folded edge of the page catches the inspection light.
  for (let j = 0; j < 7; j++) block(-0.683 + 0.059 * j, 1.307, 0.319, 0.053, 1.306, 0.074, j % 2 ? iron : edge);
  block(-0.28, 1.307, 0.295, 0.052, 1.296, 0.081, brass);
  block(0.203, 1.521, 0.021, 0.651, 0.441, 0.052, bone);
  g.tri(p(0.382, 1.752, 0.051), p(0.528, 1.752, 0.051), p(0.528, 1.607, 0.051), brass);
  for (let j = 0; j < 4; j++) block(0.134, 1.441 + j * 0.056, 0.052, 0.263 + (j % 3) * 0.061, 0.016, 0.01, iron);
  block(0.198, 1.899, 0.252, 0.766, 0.084, 0.137, black);
  block(0.198, 1.874, 0.327, 0.613, 0.038, 0.022, ice);
  bar([-0.281, 1.482, 0.322], [-0.281, 1.691, 0.322], 0.031, amber);
  object(k, plan);
}
