// A passage owns its entire shell. Its neighbours can enter and leave the sight set independently.
// The deck, hull, glazing and view through the glass share their surfaces with the rooms at either end.
import type { G } from '../render/g.ts';
import { black, copper, dark, iron, mix, steel, wire } from '../wreck/kit.ts';
import { bone, brass } from '../wreck/insignia.ts';
import { stamp } from '../wreck/stamps.ts';
import { puddle } from '../wreck/walkStamps.ts';
import { exposed } from './shiftPerimeter.ts';
import type { ExpeditionPlan, Hall, Role } from './expeditionPlan.ts';
import { random } from './land.ts';
import { stone } from './shiftCave.ts';
import { plating, seam, slabs } from './shiftHull.ts';
import { amber, ice, type Kit, mouth, pair, plate, wallKit } from './shiftKit.ts';
import { glazing } from './shiftReveal.ts';
import { outside, weather } from './shiftVistas.ts';

const frames = {
  wreck: ['litter', 'buckled'],
  cave: ['timber', 'rift'],
  derelict: ['collar', 'condenser'],
} as const;
type Frame = (typeof frames)[keyof typeof frames][number];

const lengthOf = (h: Hall) => (h.alongX ? h.w : h.d);
const gated = (h: Hall, plan: ExpeditionPlan) => plan.doors.some((d) => d.x === h.x && d.z === h.z);

// A narrow sight glass or a locked pipe chase. Splayed returns contain even grazing views of the
// far corners. All hardware on this side of the pane stays inside the wall's collision allowance.
function reveal(k: Kit, plan: ExpeditionPlan, half: number, h: number, glazed: boolean) {
  const { g, p, block, bar, panel } = k;
  const tone = weather(plan)[0];
  const low = glazed ? 1.02 : 0.69,
    top = glazed ? 4.66 : 3.82;
  const mid = (low + top) / 2,
    back = glazed ? -1.86 : -1.06;
  // Leave room for an oblique glance down the corridor without cutting into the next chamber.
  const wide = half + (glazed ? 1.57 : 0.53),
    high = top + (glazed ? 0.91 : 0.56),
    foot = low - (high - top);
  block(0, low / 2, -0.06, half * 2 + 0.08, low, 0.29, iron);
  block(0, (top + h) / 2, -0.06, half * 2 + 0.08, h - top, 0.29, dark);
  for (const s of pair) {
    const y = s < 0 ? low : top,
      end = s < 0 ? foot : high;
    g.quad(p(s * half, low, 0), p(s * half, top, 0), p(s * wide, high, back), p(s * wide, foot, back), dark);
    g.quad(p(-half, y, 0), p(half, y, 0), p(wide, end, back), p(-wide, end, back), s < 0 ? iron : black);
    block(0, y, 0.077, 2 * half + 0.24, 0.22, 0.38, black);
    block(0, y + s * 0.065, 0.277, 2 * half + 0.21, 0.048, 0.04, steel);
    block(s * half, mid, 0.06, 0.34, top - low, 0.39, dark);
    for (const t of pair) bar([t * (half - 0.67), y - s * 0.08, 0.13], [t * half, y - s * 0.76, 0.13], 0.117, iron);
    block(s * (half - 0.17), mid, 0.24, 0.046, top - low - 0.23, 0.048, tone);
  }
  if (glazed) {
    // The sight glass has a segmented removable toe panel, with catches facing the walkway.
    const finish = plan.site === 'wreck' ? copper : plan.site === 'cave' ? stone(plan.variant).faces[1] : iron;
    const count = Math.ceil(half / 1.18);
    for (let i = 0; i < count; i++) {
      const bay = (2 * half) / count;
      const u = bay * (i + 0.5) - half;
      block(u, 0.56, 0.133, bay - 0.044, 0.66, 0.13, black);
      block(u, 0.54, 0.198, bay - 0.14, 0.47, 0.073, finish);
      for (const t of pair) block(u + t * (bay / 2 - 0.16), 0.58, 0.252, 0.098, 0.194, 0.062, steel);
    }
    outside(k, plan, 0, mid, back, wide * 2 + 0.11, high - foot + 0.11);
    for (const s of pair) {
      // Standoff braces behind the glass move past a more distant horizon as the player runs by.
      const u = s * half * 0.55;
      bar([u, foot, -1.48], [u * 1.37, high, -1.48], 0.14, black, 6);
      bar([u, foot, -1.37], [u * 1.37, high, -1.37], 0.045, steel);
      bar([u, low, 0.08], [u * 0.72, top, 0.08], 0.102, iron);
      block(u, low + 0.16, 0.08, 0.36, 0.24, 0.32, black);
      block(u, low + 0.17, 0.25, 0.23, 0.053, 0.027, tone);
    }
    panel(glazing(plan), 0, mid, 0.016, 2 * half, top - low);
  } else {
    panel(plate('wall', plan.variant, 'edge'), 0, mid, back, wide * 2 + 0.06, high - foot + 0.06);
    const count = Math.ceil(half * 1.4);
    for (let i = 0; i < count; i++) {
      const u = ((2 * (i + 0.5)) / count - 1) * half;
      const thick = i % 2 === 0;
      bar([u, foot, -0.58], [u, high, -0.58], thick ? 0.32 : 0.19, thick ? iron : copper, 8);
      const y = mid + (thick ? 0.71 : -0.71);
      bar([u, y - 0.13, -0.58], [u, y + 0.13, -0.58], thick ? 0.37 : 0.24, black, 8);
      block(u, y, thick ? -0.211 : -0.344, 0.18, 0.083, 0.03, tone);
      block(u, mid, 0.02, 0.069, top - low, 0.11, black);
    }
    for (const s of pair) block(0, mid + 0.51 * s, 0.089, 2 * half, 0.082, 0.12, steel);
  }
}

// Run the longitudinal pieces in separate sections at every change of grade and both gate jambs.
function stringers(k: Kit, frame: Frame, a: number, b: number) {
  const { bar } = k;
  for (const s of pair) {
    if (frame === 'litter') {
      for (const y of [5.39, 5.62]) bar([0.41 * s, y, a], [0.41 * s, y, b], 0.098, steel);
      bar([0.41 * s, 5.51, a], [0.41 * s, 5.51, b], 0.09, dark);
    } else if (frame === 'condenser') {
      bar([1.65 * s, 5.72, a], [1.65 * s, 5.72, b], 0.57, iron, 10);
      bar([2.28 * s, 5.02, a], [2.28 * s, 5.02, b], 0.16, steel, 6);
    } else if (frame === 'timber') {
      bar([1.59 * s, 5.34, a], [1.59 * s, 5.34, b], 0.16, copper);
    } else if (frame === 'collar') {
      bar([1.14 * s, 6.81, a], [1.14 * s, 6.81, b], 0.18, iron, 6);
    } else {
      bar([2.61 * s, 4.78, a], [2.61 * s, 4.78, b], 0.084, dark, 5);
    }
  }
}

// The air plants and pumps feed two low service trunks. Their central slot keeps the main
// inspection lamp visible. Stop short of the portal so the full chamber height opens up again.
const machinery = (role: Role) => role === 'pump' || role === 'turbine' || role === 'sump';
function trunks(k: Kit, plan: ExpeditionPlan, half: number) {
  const { block, mat, bar } = k;
  const length = 2 * half - 0.84;
  const bays = Math.ceil(length / 2.82);
  const finish = plan.site === 'wreck' ? copper : plan.site === 'cave' ? brass : steel;
  for (const s of pair) {
    block(s * 1.84, 6.33, 0, 2.57, 2.39, length, dark);
    block(s * 0.62, 5.15, 0, 0.23, 0.23, length + 0.06, finish);
    block(s * 0.62, 5.013, 0, 0.076, 0.046, length - 0.1, weather(plan)[0]);
    for (const t of pair) block(s * 1.84, 5.29, t * length * 0.5, 2.59, 0.38, 0.12, iron);
    for (let i = 0; i < bays; i++) {
      const v = length * ((i + 0.5) / bays - 0.5);
      mat(plate('roof', i % 4, 'dim'), s * 1.91, 5.122, v, 2.37, length / bays);
      if (plan.site === 'cave') {
        bar([s * 0.68, 4.98, v], [s * 2.92, 4.98, v], 0.178, iron, 7);
        block(s * 0.74, 4.98, v, 0.26, 0.46, 0.41, finish);
      } else if (plan.site === 'wreck') {
        for (const j of [-1, 0, 1]) block(1.91 * s, 5.046, v + j * 0.24, 1.83, 0.2, 0.131, iron, -0.39);
      } else {
        for (const j of pair) block(s * (1.89 + j * 0.42), 5.02, v, 0.27, 0.29, length / bays - 0.1, iron);
      }
    }
  }
}

function rib(k: Kit, plan: ExpeditionPlan, frame: Frame | 'service', v: number, i: number, r: () => number) {
  const { p, block, bar, g } = k;
  const tone = weather(plan)[0];
  const line = plan.site === 'wreck' ? amber : ice;
  const skew = i % 2 === 0 ? -1 : 1;
  for (const s of pair) {
    // The studs follow the grade at their four corners. They cannot float off a steep ramp.
    const u = s * 2.26;
    g.quad(
      p(u - 0.073, 0.041, v - 0.23),
      p(u + 0.073, 0.041, v - 0.23),
      p(u + 0.073, 0.041, v + 0.23),
      p(u - 0.073, 0.041, v + 0.23),
      line,
    );
    if (frame !== 'rift') {
      block(3.056 * s, 2.34, v, 0.36, 5.12, 0.36, frame === 'timber' ? copper : black);
      block(2.99 * s, 0.55, v, 0.264, 0.69, 0.46, iron);
      block(2.852 * s, 0.64, v, 0.025, 0.13, 0.28, line);
    }
    switch (frame) {
      case 'service':
        bar([2.96 * s, 4.61, v], [2.07 * s, 5.22, v], 0.153, steel);
        block(2.893 * s, 1.65, v, 0.093, 1.26, 0.17, iron);
        block(2.845 * s, 2.16, v, 0.026, 0.068, 0.145, tone);
        break;
      case 'litter':
        bar([2.89 * s, 4.76, v], [1.16 * s, 6.62, v], 0.193, iron);
        bar([0.41 * s, 5.57, v], [0.41 * s, 6.56, v], 0.093, dark);
        block(0.41 * s, 5.66, v, 0.39, 0.18, 0.37, brass);
        // Enamel wears through on the litter bumpers.
        block(2.88 * s, 1.35, v, 0.058, 0.79, 0.44, iron);
        for (const t of pair) block(2.846 * s, 1.45 + t * 0.109, v, 0.017, 0.115, 0.43, t < 0 ? bone : copper);
        break;
      case 'buckled': {
        const bent = s === skew;
        const elbow = bent ? 4.84 : 5.77;
        bar([2.9 * s, 4.83, v], [1.71 * s, elbow, v], 0.213, copper);
        bar([1.71 * s, elbow, v], [0, 6.55, v], 0.175, iron);
        block(1.71 * s, elbow, v, 0.46, 0.42, 0.52, black);
        if (bent) {
          block(1.71 * s, elbow - 0.22, v, 0.29, 0.057, 0.32, tone);
          for (const t of pair)
            bar([2.914 * s, 1.49 + t * 0.33, v - 0.28], [2.914 * s, 2.01 + t * 0.33, v + 0.28], 0.074, copper);
        }
        break;
      }
      case 'collar':
        bar([2.86 * s, 4.68, v], [1.33 * s, 6.44, v], 0.25, steel, 6);
        bar([2.66 * s, 4.59, v], [1.19 * s, 6.27, v], 0.12, dark);
        bar([2.38 * s, 4.74, v], [1.17 * s, 6.11, v], 0.041, tone);
        block(2.84 * s, 4.66, v, 0.49, 0.41, 0.52, iron);
        block(2.87 * s, 2.27, v, 0.05, 2.35, 0.14, steel);
        break;
      case 'condenser':
        bar([2.89 * s, 4.74, v], [1.53 * s, 4.97, v], 0.155, iron);
        bar([1.65 * s, 5.72, v - 0.16], [1.65 * s, 5.72, v + 0.16], 0.68, black, 10);
        bar([1.65 * s, 5.72, v - 0.074], [1.65 * s, 5.72, v + 0.074], 0.704, steel, 10);
        block(1.65 * s, 4.995, v, 0.35, 0.092, 0.169, tone);
        bar([2.952 * s, 0.93, v], [2.952 * s, 4.8, v], 0.091, steel, 6);
        bar([2.952 * s, 1.49, v], [2.952 * s, 1.73, v], 0.104, iron, 6);
        block(2.846 * s, 1.61, v, 0.025, 0.04, 0.145, tone);
        break;
      case 'timber':
        bar([2.89 * s, 4.72, v], [1.62 * s, 5.44, v], 0.203, brass);
        block(2.84 * s, 4.72, v, 0.53, 0.44, 0.49, dark);
        block(2.77 * s, 4.63, v, 0.29, 0.094, 0.52, steel);
        for (const y of [1.38, 2.89]) block(2.995 * s, y, v, 0.29, 0.17, 0.45, iron);
        break;
      case 'rift': {
        const rock = stone(plan.variant);
        const span = (s === skew ? 0.7 : 1.51) + r() * 0.48;
        const tip = p(span * s, 4.58 + r() * 0.96, v + 0.05);
        const a = p(2.97 * s, 4.75, v - 0.52),
          b = p(2.97 * s, 4.9, v + 0.49);
        const c = p(0.31 * s, 7.54, v + 0.35),
          d = p(0.25 * s, 7.54, v - 0.42);
        g.tri(a, b, tip, rock.faces[1]);
        g.tri(b, c, tip, rock.faces[2]);
        g.tri(c, d, tip, rock.faces[3]);
        g.tri(d, a, tip, rock.faces[5]);
        g.quad(a, b, c, d, rock.faces[0]);
        g.rod(tip, c, 0.047, rock.vein);
        g.rod(tip, mix(tip, d, 0.61), 0.04, rock.lip);
        bar([2.61 * s, 4.78, v], [2.99 * s, 4.61, v], 0.074, iron);
        block(3.041 * s, 0.53, v, 0.361, 1.39, 0.25, dark);
        block(2.85 * s, 1.02, v, 0.034, 0.26, 0.149, line);
        break;
      }
    }
  }
  if (frame === 'service') {
    block(0, 4.84, v, 5.31, 0.21, 0.22, dark);
    block(0, 4.697, v, 0.83, 0.094, 0.17, tone);
  } else if (frame === 'timber') {
    block(0, 5.12, v, 5.99, 0.36, 0.39, copper);
    block(skew * 1.33, 4.89, v, 0.56, 0.23, 0.45, black);
    block(skew * 1.33, 4.71, v, 0.29, 0.15, 0.26, tone);
  } else if (frame !== 'rift') {
    block(0, 6.56, v, frame === 'buckled' ? 0.85 : 3.61, 0.32, 0.46, iron);
    if (frame === 'collar') block(0, 6.36, v, 2.47, 0.14, 0.29, tone);
  }
}

// The return on the passage side of each room collar. Pair a dark sleeve with a shoulder
// bracket, so the machinery overhead terminates in the hull instead of hanging in the opening.
function approach(k: Kit, plan: ExpeditionPlan, hall: Hall, frame: Frame | 'service', end: number) {
  const { p, block, bar, g } = k;
  const a = plan.rooms[hall.a]!;
  const toward = hall.alongX ? Math.sign(hall.x - a.x) : Math.sign(a.z - hall.z);
  const room = toward === end ? a : plan.rooms[hall.b]!;
  const half = lengthOf(hall) / 2;
  const v = end * (half - 0.23);
  const trim = plan.site === 'wreck' ? brass : plan.site === 'cave' ? copper : steel;
  const tint = weather(plan)[0];
  const crown = frame === 'timber' || frame === 'service' ? 5.38 : frame === 'litter' ? 5.65 : 6.66;
  block(0, crown, v, 5.98, 0.42, 0.42, black);
  block(0, crown - 0.22, v, 3.54, 0.092, 0.36, trim);
  for (const s of pair) {
    block(3.028 * s, 2.34, v, 0.24, 5.2, 0.4, iron);
    block(2.897 * s, 2.36, v, 0.078, 4.65, 0.184, black);
    bar([2.97 * s, 4.69, v], [1.71 * s, crown, v], 0.16, trim);
    if (frame === 'rift' || frame === 'buckled') bar([2.61 * s, 4.78, v], [2.97 * s, 4.78, v], 0.106, iron);
    if (frame === 'condenser') {
      // A short return up into the overhead trunk closes the large coolant lines.
      block(1.65 * s, 5.78, v, 1.37, 1.86, 0.44, dark);
      block(1.65 * s, 5.68, v - end * 0.23, 1.31, 1.35, 0.088, steel);
    }
    // Only light the shoulder that meets a real transverse opening in the next room.
    const side = hall.alongX ? (s > 0 ? 'S' : 'N') : s > 0 ? 'E' : 'W';
    const open = room.opens.includes(side);
    block(2.95 * s, 1.78, v, 0.206, 0.71, 0.37, dark);
    block(2.934 * s, 1.89, v, 0.19, 0.113, 0.436, open ? tint : trim);
    if (open) {
      block(2.934 * s, 1.68, v, 0.19, 0.055, 0.436, tint);
      const point = (u: number, d: number) => p(u * s, 0.046, end * (half - d));
      g.quad(point(2.18, 0.81), point(2.34, 0.81), point(2.81, 0.055), point(2.65, 0.055), tint);
    }
  }
  // The dark expansion joint meets the room's own strip of hazard tape.
  const inner = v - end * 0.115,
    outer = v + end * 0.115;
  g.quad(p(-mouth, 0.034, inner), p(mouth, 0.034, inner), p(mouth, 0.034, outer), p(-mouth, 0.034, outer), dark);
  g.quad(p(-1.86, 0.04, v), p(1.86, 0.04, v), p(1.86, 0.04, v + end * 0.044), p(-1.86, 0.04, v + end * 0.044), trim);
}

export function dressPassage(
  k: Kit,
  hall: Hall,
  plan: ExpeditionPlan,
  id: number,
  breaks?: readonly number[],
  service = false,
) {
  const r = random(plan.seed + Math.imul(id + 1, 0x68bc21eb));
  const frame = frames[plan.site][r() > 0.5 ? 1 : 0];
  const half = lengthOf(hall) * 0.5;
  const seal = gated(hall, plan);
  const runs = seal
    ? ([
        [-half, -1],
        [1, half],
      ] as const)
    : ([[-half, half]] as const);
  for (const [a, b] of runs) {
    const span = b - a;
    // A ramp may have both grade changes exactly on its jambs, leaving an empty cut list.
    if (!breaks)
      for (const s of pair) {
        k.block(2.26 * s, 0.016, (a + b) / 2, 0.074, 0.026, span, plan.site === 'derelict' ? steel : brass);
        k.block(2.39 * s, 0.015, (a + b) / 2, 0.027, 0.023, span, dark);
      }
    if (span < 1.15) continue;
    if (service) {
      trunks(k, plan, half);
      const n = Math.ceil(span / 4.3);
      for (let i = 0; i < n; i++) rib(k, plan, 'service', a + (span * (i + 0.5)) / n, i, r);
      continue;
    }
    // Stop the pipework at the nearest rib on each side of a moving gate.
    const n = Math.max(1, Math.round(span / (frame === 'rift' ? 3.3 : 4.1)));
    const start = a + (a > 0 ? span / (2 * n) : 0.23);
    const stop = b - (b < 0 ? span / (2 * n) : 0.23);
    let from = start;
    for (const end of [...(breaks ?? []), stop]) {
      if (end <= from || end > stop) continue;
      stringers(k, frame, from, end);
      from = end;
    }
    for (let i = 0; i < n; i++) rib(k, plan, frame, a + (span * (i + 0.5)) / n, i, r);
    if (frame === 'buckled' || frame === 'rift') {
      const sign = r() > 0.5 ? 1 : -1;
      const { p, g } = k;
      const loops = Math.ceil((stop - start) / 6.8);
      for (let i = 0; i < loops; i++) {
        const d = (stop - start) / loops,
          v = start + i * d;
        wire(
          g,
          [
            p(sign * 2.61, 4.78, v),
            p(sign * 1.97, 4.69, v + d * 0.26),
            p(sign * 1.86, 4.59, v + d * 0.53),
            p(sign * 2.28, 4.68, v + d * 0.79),
            p(sign * 2.61, 4.78, v + d),
          ],
          0.054,
          frame === 'rift' ? stone(plan.variant).vein : black,
        );
      }
    }
  }
  for (const end of pair) approach(k, plan, hall, service ? 'service' : frame, end);
  if (!seal) {
    // A single light at the position of the cached passage's live glow.
    k.block(0, 6.94, 0, 0.17, 1.13, 0.18, black);
    k.block(0, 6.34, 0, 0.59, 0.18, 0.77, dark);
    k.block(0, 6.21, 0, 0.38, 0.089, 0.54, weather(plan)[0]);
  }
}

// A sealed service pocket never admits a second source. Reuse the same
// decision in the static shell and in the per-frame lighting pass.
const features = new WeakMap<ExpeditionPlan, Map<Hall, { side: number; chase: number; seal: boolean; half: number }>>();
export function passageFace(hall: Hall, plan: ExpeditionPlan, id: number) {
  // The rail has one uninterrupted opening. A second glazed face would also
  // claim its projection slot, with a different width and a phantom mullion.
  if (hall.exterior) return { side: 0, chase: 0, seal: false, half: 0 } as const;
  let map = features.get(plan);
  if (!map) {
    map = new Map();
    features.set(plan, map);
  }
  const saved = map.get(hall);
  if (saved) return saved;
  const len = lengthOf(hall);
  const r = random(Math.imul(plan.seed, 31337) + id * 179);
  const preferred = r() > 0.5 ? 1 : -1;
  const seal = gated(hall, plan);
  const window = len >= 8 && !seal && r() < 0.48;
  const side =
    window && exposed(hall, plan, preferred) ? preferred : window && exposed(hall, plan, -preferred) ? -preferred : 0;
  const chase = !side && len >= 9 && !seal && r() < 0.34 ? preferred : 0;
  const face = { side, chase, seal, half: Math.min(side ? 4.3 : 3, len / 2 - 1.67) };
  map.set(hall, face);
  return face;
}

export function jamb(g: G, hall: Hall, s: number, floor?: number) {
  const { x, z, alongX } = hall;
  const [a, , b] = wallKit(g, x, z, alongX ? 'E' : 'N').p(s * (mouth + 0.17), 0, 0);
  return wallKit(g, a, b, alongX ? (s === 1 ? 'S' : 'N') : s === 1 ? 'E' : 'W', floor);
}

export function passage(g: G, hall: Hall, plan: ExpeditionPlan, id: number) {
  const { x, z, alongX, h } = hall;
  const len = lengthOf(hall),
    end = len / 2;
  const k = wallKit(g, x, z, alongX ? 'E' : 'N');
  const { side, chase, seal, half } = passageFace(hall, plan, id);
  slabs(k, 2 * mouth, len, h, plan, id + 1, true);
  for (const s of pair) {
    const wall = jamb(g, hall, s);
    // Sink the wall skin and the pane into the shell. Close all four returns so a soldier
    // braced against either jamb can neither enter the hardware nor look behind the skin.
    wall.block(0, 0.07, -0.027, len, 0.18, 0.66, black);
    wall.block(0, h - 0.056, 0.015, len, 0.18, 0.54, black);
    for (const t of pair) wall.block(t * (end - 0.063), h / 2, -0.02, 0.14, h, 0.59, dark);
    const panel = (from: number, to: number, variant: number) => {
      if (plan.site === 'cave') seam(wall, from, to, h, variant, plan.variant, true);
      else plating(wall, from, to, h, plan, variant + 2);
    };
    if (s === side || s === chase) {
      panel(-end, -half, id + 1 + s);
      panel(half, end, id + 2 + s);
      reveal(wall, plan, half, h, !!side);
    } else if (seal && end > 1) {
      // A bare pocket receives the moving leaves. The frame owns its guides and indicator lamps.
      panel(-end, -1, id + 1 + s);
      panel(1, end, id + 2 + s);
      wall.block(0, h / 2, 0.055, 2.02, h, 0.26, dark);
    } else panel(-end, end, id + 1 + s);
  }
  const service =
    !side && !seal && len >= 7 && (machinery(plan.rooms[hall.a]!.role) || machinery(plan.rooms[hall.b]!.role));
  dressPassage(k, hall, plan, id, undefined, service);
  if (len >= 7)
    k.mat(
      id % 4 === 3 ? puddle(id + 1) : stamp((id + 1) % 3),
      0.57,
      0.017,
      seal ? (end + 1) * 0.5 : len * 0.264,
      1.72,
      Math.min(2.82, len * 0.34),
    );
}
