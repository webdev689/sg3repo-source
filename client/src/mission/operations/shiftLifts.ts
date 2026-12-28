// The same full footprint that carries boots and stops bullets carries the deck plates.
// Work lamps point along the route. The last plate holds a sealed copy from the shift.
import type { G, Point } from '../render/g.ts';
import { black, copper, dark, edge, iron, steel, wire } from '../wreck/kit.ts';
import { bone, brass } from '../wreck/insignia.ts';
import { tape, wardCross } from '../wreck/walkStamps.ts';
import { deck, type ExpeditionPlan, type Room } from './expeditionPlan.ts';
import type { Landing } from './shiftCrossing.ts';
import { amber, enamel, ice, pair, plate, shale, sides, wallKit, type Kit } from './shiftKit.ts';
import { random } from './land.ts';
import { casing, grip } from './shiftTreads.ts';
import { weather } from './shiftVistas.ts';

function ledge({ block, mat, bar, p, g }: Kit, pad: Landing, plan: ExpeditionPlan, index: number) {
  const { w, h } = pad;
  const half = w * 0.5;
  const r = random(plan.seed ^ (index * 7919));
  const tint = weather(plan)[0];
  const stone = shale(index % 4, plan.variant);
  // Broken basalt, split ice and a cut through the roots. An iron edge marks the actual grip.
  const beds = [
    ['#593e38', '#2c292e', '#73574a', '#88614b'],
    ['#315065', '#25435e', '#49748a', '#8bb6c1'],
    ['#343835', '#222a2a', '#4b5543', '#726e4c'],
  ] as const;
  const [base, split, face, cut] = beds[plan.variant]!;
  const layers = Math.ceil(h / 1.32);
  for (let i = 0; i < 4; i++) {
    const end = (x: number, y: number, z: number): Point =>
      i === 0 ? p(x, y, z) : i === 1 ? p(-z, y, x) : i === 2 ? p(-x, y, -z) : p(z, y, -x);
    // The broken faces meet at the four corners. Each cut follows its own
    // bedding plane, with a narrow seam showing through under the saw marks.
    const stratum = (row: number) =>
      Array.from({ length: 5 }, (_, j) => {
        const corner = !j || j === 4;
        const u = ((j - 2) * half) / 2 + (corner ? 0 : (r() - 0.5) * 0.28);
        const y = ((h - 0.112) * row) / layers + (corner || !row || row === layers ? 0 : (r() - 0.5) * 0.29);
        return end(u, y, half - (corner ? 0 : r() * 0.144));
      });
    let lower = stratum(0);
    for (let row = 1; row <= layers; row++) {
      const upper = stratum(row);
      for (let j = 0; j < 4; j++) {
        const a = upper[j]!,
          b = upper[j + 1]!,
          c = lower[j + 1]!,
          d = lower[j]!;
        g.tri(a, b, c, row === layers && j % 2 === 0 ? cut : r() < 0.6 ? base : face);
        g.tri(c, d, a, r() < 0.6 ? split : base);
        if (row < layers && j === (row + index + i) % 4) g.rod(a, b, 0.019, plan.variant === 0 ? tint : cut, 4);
      }
      lower = upper;
    }
    const lip = half - 0.018;
    const u = ((index + i) % 2 ? -1 : 1) * (0.52 + r() * 0.37);
    if (plan.variant === 2) {
      // Roots have grown around the rail in the wet chamber.
      wire(
        g,
        [
          end(u, h - 0.089, lip),
          end(u - 0.19, h * 0.724, half),
          end(u + 0.14, h * 0.46, lip),
          end(u - 0.08, 0.01, lip),
        ],
        0.053,
        copper,
      );
      g.rod(end(u - 0.19, h * 0.724, half), end(u - 0.52, h * 0.46, lip), 0.024, tint, 4);
    } else if (plan.variant === 1) {
      for (let j = 0; j < 4; j++) {
        const x = u + 0.109 * j;
        g.tri(
          end(x, h - 0.115, half),
          end(x + 0.112, h - 0.115, half),
          end(x + 0.032, h - 0.23 - r() * 0.41, lip),
          j % 2 ? tint : cut,
        );
      }
    } else {
      const tip = end(u - 0.26, h * 0.45, lip);
      g.rod(end(u, h - 0.14, lip), tip, 0.023, tint, 4);
      g.rod(tip, end(u + 0.14, h * 0.19, lip), 0.013, cut, 4);
    }
  }
  block(0, h - 0.083, 0, w, 0.154, w, iron);
  mat(stone, 0, h, 0, w, w);
  for (const sign of pair) {
    bar([sign * (half - 0.19), h - 0.23, -half], [sign * (half - 0.19), h - 0.23, half], 0.06, copper, 6);
    block(sign * (half - 0.1), h - 0.03, 0, 0.18, 0.08, w - 0.12, steel);
  }
}

function hoist({ block, mat, g }: Kit, pad: Landing, cold: boolean, index: number) {
  const { x, z, w, h } = pad;
  const half = w / 2,
    rise = h - 0.35;
  const lamp = cold ? ice : amber;
  block(0, rise / 2, 0, w - 0.4, rise, w - 0.4, dark);
  block(0, 0.12, 0, w, 0.24, w, black);
  for (const a of pair)
    for (const b of pair) block(a * (half - 0.15), rise / 2, b * (half - 0.15), 0.288, rise, 0.288, edge);
  // A single scissor can only extend as far as the length of the arm.
  // Stack the taller lifts on a second pinned carriage.
  const count = Math.ceil((rise - 0.24) / (cold ? 1.17 : 2.36));
  const step = (rise - 0.24) / count;
  for (const [i, side] of sides.entries()) {
    const face = wallKit(g, x, z, side);
    const width = w - 0.55;
    if (cold) {
      // The service spine spans the entire bank. Its couplings sit between drawer fronts.
      const height = rise - 0.24;
      face.block(0, rise - height / 2, half - 0.093, 0.169, height, 0.167, black);
      face.block(0, rise - height / 2, half - 0.023, 0.064, height, 0.048, steel);
    }
    for (let j = 0; j < count; j++) {
      const base = 0.24 + j * step,
        mid = base + step / 2;
      const worn = (index + i + j) % 3 === 0;
      face.panel(casing(cold, worn), 0, mid, half - 0.178, width, step);
      if (j) face.block(0, base, half - 0.086, width, 0.068, 0.142, iron);
      if (cold) {
        face.block(0, mid, half - 0.016, 0.126, 0.107, 0.055, worn ? copper : edge);
      } else {
        for (const sign of pair) {
          const arm = sign * (width / 2 - 0.015);
          const depth = half - 0.087 + sign * 0.035;
          face.bar([-arm, base + 0.029, depth], [arm, base + step - 0.029, depth], 0.079, sign > 0 ? edge : iron);
        }
        face.bar([0, mid, half - 0.119], [0, mid, half + 0.019], Math.min(step * 0.46, 0.159), black, 6);
        face.bar([0, mid, half + 0.019], [0, mid, half + 0.039], 0.083, worn ? copper : brass);
      }
    }
    face.block(0, h - 0.199, half, 0.86, 0.081, 0.032, lamp);
  }
  block(0, h - 0.194, 0, w, 0.314, w, black);
  block(0, h - 0.066, 0, w, 0.113, w, edge);
  mat(plate('deck', index % 4, cold ? 'pool' : 'ember'), 0, h, 0, w - 0.16, w - 0.16);
  for (const sign of pair) {
    mat(tape(), 0, h + 0.014, sign * (half - 0.14), w * 0.79, 0.205);
    block(sign * (half - 0.113), h - 0.021, 0, 0.155, 0.068, w - 0.46, brass);
    for (const end of pair) block(sign * (half - 0.13), h - 0.013, end * (half - 0.144), 0.2, 0.058, 0.21, bone);
  }
}

// The path can turn back upon itself. Paint a pair of chevrons in the direction of the next jump.
function guide({ block, bar }: Kit, h: number, col: string) {
  block(0, h + 0.005, 0, 1.17, 0.013, 1.25, dark);
  for (const sign of pair) {
    block(sign * 0.76, h + 0.013, 0, 0.047, 0.017, 0.89, col);
    for (const v of [-0.28, 0.21]) bar([sign * 0.44, h + 0.024, v + 0.28], [0, h + 0.024, v - 0.08], 0.062, col, 4);
  }
}
function satchel({ block, mat }: Kit, h: number) {
  block(0, h + 0.042, 0, 1.04, 0.084, 0.74, black);
  block(0, h + 0.102, 0, 0.98, 0.08, 0.67, '#ab7545');
  // Folded gussets, a recessed carry handle and two crimped brass tabs.
  for (const s of pair) {
    block(s * 0.49, h + 0.086, 0, 0.042, 0.067, 0.66, copper);
    block(s * 0.136, h + 0.092, 0.382, 0.039, 0.041, 0.108, brass);
    block(0, h + 0.131, s * 0.31, 0.94, 0.017, 0.023, '#db9a61');
    block(s * 0.378, h + 0.145, 0, 0.054, 0.039, 0.7, dark);
    block(s * 0.378, h + 0.161, 0.15, 0.106, 0.045, 0.099, brass);
  }
  block(0, h + 0.091, 0.431, 0.305, 0.056, 0.048, dark);
  block(0, h + 0.153, -0.013, 0.54, 0.024, 0.39, bone);
  for (let j = 0; j < 4; j++) block(-0.026, h + 0.169, -0.11 + 0.06 * j, 0.29 + (j % 2) * 0.09, 0.009, 0.023, dark);
  block(0.17, h + 0.173, 0.11, 0.11, 0.008, 0.08, '#983b28');
  mat(enamel('LOG', amber), 0, h + 0.021, 0.75, 1.08, 0.24);
}

function gantry(k: Kit, room: Room, side: number, plan: ExpeditionPlan) {
  const { block, bar, p, g } = k;
  const color = plan.site === 'wreck' ? amber : ice;
  const y = room.h - 4.48;
  for (const s of pair) {
    const v = side * (8.1 + 2.76 * s);
    for (const end of pair) block(0, y + 0.62 * end, v, room.w, 0.13, 0.29, iron);
    for (let i = -room.w / 4; i < room.w / 4; i++) {
      const x = i * 2;
      const rise = i % 2 === 0 ? 1 : -1;
      bar([x, y + rise * 0.61, v], [x + 2, y - rise * 0.61, v], 0.092, s === 1 ? copper : edge, 4);
      if (i % 4 === 0) block(x + 1, y - 0.7, v, 1.4, 0.058, 0.187, color);
    }
    for (const u of [-11, 0, 11]) {
      bar([u, y + 0.66, v], [u, room.h, v], 0.075, black);
      block(u, y + 0.73, v, 0.47, 0.29, 0.51, steel);
    }
    wire(g, [p(3 - room.w / 2, y - 0.61, v), p(-9, y - 1.31, v), p(-2, y - 1.43, v), p(5, y - 0.61, v)], 0.045, black);
  }
  for (let i = -3; i < 4; i++) block((i * (room.w / 2 - 2.5)) / 3, y + 0.51, side * 8.1, 0.26, 0.23, 5.6, edge);
  if (plan.site !== 'cave') {
    const x = side * 4.5;
    block(x, y - 0.64, side * 8.1, 1.46, 0.55, 6, iron);
    block(x, y - 0.91, side * 8.1, 2.1, 0.34, 2, brass);
    for (const s of pair) bar([x + s * 0.66, y - 0.91, side * 8.1], [x + s * 0.66, y - 1.91, side * 8.1], 0.083, black);
    block(x, y - 2, side * 8.1, 1.89, 0.24, 0.65, steel);
    block(x, y - 2.1, side * 8.1, 1.46, 0.13, 0.37, color);
  }
}

export function liftBay(g: G, room: Room, plan: ExpeditionPlan) {
  const crossing = room.crossing;
  if (!crossing) return;
  const { pads, side } = crossing;
  const first = pads[0]!;
  gantry(wallKit(g, room.x, room.z), room, side, plan);
  const floor = wallKit(g, first.x, first.z - side * 2.67, side > 0 ? 'S' : 'N');
  floor.mat(tape(), 0, 0.032, 0, 2.98, 0.26);
  guide(floor, 0.023, amber);
  for (const [index, pad] of pads.entries()) {
    const { x, z, w, h } = pad;
    const kit = wallKit(g, x, z);
    const next = pads[index + 1];
    const prior = pads[index - 1] ?? { x: first.x, z: room.z };
    const facing = wallKit(g, x, z, prior.x < x ? 'E' : prior.x > x ? 'W' : prior.z > z ? 'N' : 'S');
    if (plan.site === 'cave') ledge(kit, pad, plan, index);
    else hoist(kit, pad, plan.site === 'derelict', index);
    // Flat bolted combs stay inside the lip, including on the two sides of a turn.
    for (const [edgeIndex, side] of sides.entries()) {
      const rim = wallKit(g, x, z, side);
      rim.mat(grip((index + edgeIndex + plan.seed) % 3 === 0), 0, h + 0.017, w / 2 - 0.348, w - 0.91, 0.189);
    }
    facing.panel(enamel(String(index + 1).padStart(2, '0'), bone), 0, h - 0.38, w / 2 + 0.067, 0.72, 0.3);
    if (next) {
      guide(wallKit(g, x, z, next.x > x ? 'E' : next.x < x ? 'W' : next.z > z ? 'S' : 'N'), h, amber);
    } else {
      satchel(facing, h);
      if (plan.site === 'wreck') kit.mat(wardCross(), 0, h + 0.018, -0.95, 0.64, 0.64);
      for (const s of pair) {
        kit.block(s * 1.37, h + 0.025, 0, 0.168, 0.068, w - 0.4, amber);
        kit.block(0, h + 0.023, s * 1.41, 2.53, 0.059, 0.135, amber);
      }
    }
  }
}

export function liftLights(g: G, room: Room) {
  const pads = room.crossing?.pads;
  if (!pads) return;
  const last = pads.at(-1)!;
  const first = pads[0]!;
  g.glow(first.x, deck + first.h + 0.05, first.z, 1.72, amber, 0.27);
  g.glow(last.x, deck + last.h + 0.32, last.z, 1.85, amber, 0.45);
  g.light(last.x, deck + last.h + 1.1, last.z, amber, 0.48, 4.7);
}
