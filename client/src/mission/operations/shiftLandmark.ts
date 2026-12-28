// The load above the lift can be seen from each landing. Leave a full jump
// above the upper passage and keep the machinery inside the four pier caps.
import type { G, Point } from '../render/g.ts';
import { black, dark, iron, steel, edge, copper } from '../wreck/kit.ts';
import { bone, brass } from '../wreck/insignia.ts';
import { wardCross, tape } from '../wreck/walkStamps.ts';
import { random } from './land.ts';
import type { ExpeditionPlan, Room } from './expeditionPlan.ts';
import { stone } from './shiftCave.ts';
import { amber, ice, pair, wallKit, type Kit } from './shiftKit.ts';

// A launch caught in a recovery sling. The lifeboat narrows toward the
// cockpit and has a keel, rubbing rail, two rows of ports and twin nozzles.
function boat({ g, p, block, bar, panel, mat }: Kit, h: number, y: number) {
  const sections = [
    [-7.2, 1.38, -0.36, 0.52],
    [-5.6, 2.09, -0.97, 0.94],
    [2.82, 2.09, -0.97, 0.94],
    [5.46, 1.72, -0.77, 0.72],
    [7.34, 0.58, -0.25, 0.31],
  ] as const;
  for (const s of pair) {
    const cross = ([x, r, b, t]: (typeof sections)[number]) => [
      p(x, y + b, 0),
      p(x, y + b * 0.93, s * r * 0.67),
      p(x, y + b * 0.21, s * r),
      p(x, y + t * 0.64, s * r),
      p(x, y + t, s * r * 0.69),
      p(x, y + t, 0),
    ];
    for (let i = 1; i < sections.length; i++) {
      const aft = cross(sections[i - 1]!),
        bow = cross(sections[i]!);
      const paint = [iron, steel, s < 0 ? edge : bone, i === 3 ? '#1a3544' : copper, edge];
      for (let j = 0; j < 5; j++) g.quad(aft[j]!, bow[j]!, bow[j + 1]!, aft[j + 1]!, paint[j]!);
      g.rod(aft[2]!, bow[2]!, 0.064, brass, 5);
      for (const end of [aft, bow]) {
        if ((end === aft && i !== 1) || (end === bow && i !== 4)) continue;
        for (let j = 1; j < 5; j++) g.tri(end[0]!, end[j]!, end[j + 1]!, dark);
      }
    }
    for (let i = 0; i < 6; i++) {
      const x = i * 0.82 - 3.29;
      block(x, y + 0.22, s * 2.09, 0.67, 0.59, 0.053, iron);
      block(x, y + 0.21, s * 2.133, 0.56, 0.45, 0.046, black);
      block(x, y + 0.37, s * 2.161, 0.45, 0.068, 0.017, i === 4 ? amber : steel);
    }
    for (const u of [-4.34, 2.48]) {
      bar([u, y - 1.12, s * 2.35], [u, h - 0.43, s * 3.01], 0.092, steel, 6);
      block(u, h - 0.34, s * 3, 1.13, 0.54, 0.84, iron);
      block(u, y - 1.11, s * 2.24, 0.73, 0.58, 0.55, copper);
    }
    bar([-7.66, y, s * 0.71], [-7.11, y, s * 0.71], 0.47, steel, 10);
    bar([-7.7, y, s * 0.71], [-7.67, y, s * 0.71], 0.36, black, 10);
    block(-5.21, y - 1.06, s * 1.65, 2.52, 0.19, 0.36, copper);
  }
  for (const u of [-4.34, 2.48]) {
    block(u, y - 1.16, 0, 0.54, 0.31, 4.59, dark);
    mat(tape(), u, y - 1.323, 0, 0.48, 4.54);
  }
  mat(wardCross(), -1, y - 0.998, 0, 1.9, 1.9);
  panel(wardCross(), -4.99, y + 0.19, 2.141, 0.75, 0.75);
}

// A cluster of prisms follows the local seam. The stone skin gives way to
// exposed mineral on the lower fracture, picked out against the dark roof.
function geode({ g, p }: Kit, plan: ExpeditionPlan, h: number, y: number) {
  const { faces, grain, vein, lip } = stone(plan.variant);
  const rng = random(plan.seed ^ 0x1ddf810);
  for (let j = -4; j <= 4; j++) {
    const x = j * 1.56,
      z = (rng() - 0.5) * 4;
    const toe = y - 1.45 + 0.061 * j * j + rng() * 0.37;
    const dx = 0.35 * j,
      dz = (rng() - 0.5) * 2;
    const point = p(x + dx, toe, z + dz);
    const face = (i: number, level: number, scale: number) => {
      const t = level === h ? 0 : level === toe ? 1 : 0.65;
      const a = (i * Math.PI) / 3 + 0.31 * j;
      return p(x + dx * t + Math.cos(a) * scale, level, z + dz * t + Math.sin(a) * scale);
    };
    const shoulder = toe + (h - toe) * 0.32;
    for (let i = 0; i < 6; i++) {
      const a = face(i, shoulder, 1.17),
        b = face(i + 1, shoulder, 1.17);
      g.quad(face(i, h, 1.98), face(i + 1, h, 1.98), b, a, faces[(j + 6 + i) % 6]!);
      g.tri(a, b, point, i === 2 ? lip : i % 2 ? vein : grain);
      if (i % 2 === 0) g.rod(a, point, 0.045, lip, 4);
    }
  }
}

// A suspended navigation wheel. The two inclined tracks cross only in
// projection. One set of moving markers follows the outer graduation.
function wheel({ bar, block }: Kit, y: number, h: number) {
  for (const s of pair) {
    const track = (i: number, offset = 0): Point => {
      const a = (i * Math.PI) / 12;
      const r = (s > 0 ? 7.21 : 5.19) + offset;
      return [r * Math.cos(a), y + s * 1.23 * Math.sin(a), r * Math.sin(a)];
    };
    for (let i = 0; i < 24; i++) {
      bar(track(i), track(i + 1), 0.22, s > 0 ? iron : copper, 6);
      bar(track(i, -0.34), track(i + 1, -0.34), 0.06, s > 0 ? ice : brass);
      bar(track(i, -0.37), track(i, i % 3 ? 0.22 : 0.61), 0.079, i % 3 ? steel : bone);
      if (i % 6 === 0) {
        bar([0, y, 0], track(i), 0.127, steel, 6);
        if (s > 0) {
          const [x, top, z] = track(i);
          bar([x, top, z], [x, h, z], 0.122, steel, 5);
          block(x, h - 0.53, z, 1.18, 1, 1.18, iron);
        }
      }
    }
  }
  bar([0, y - 0.79, 0], [0, h, 0], 1.22, iron, 14);
  bar([0, y - 0.88, 0], [0, y - 0.71, 0], 1.01, brass, 14);
  bar([0, y - 0.98, 0], [0, y - 0.85, 0], 0.72, black, 14);
}

export function transit(g: G, r: Room, t: number) {
  const y = centre(r),
    theta = t * 0.14;
  const { block, bar } = wallKit(g, r.x, r.z);
  for (let i = 0; i < 3; i++) {
    const a = theta + (Math.PI * 2 * i) / 3;
    const x = Math.cos(a),
      z = Math.sin(a);
    const h = y + 1.23 * z;
    bar([x * 6.48, h, z * 6.48], [x * 7.59, h, z * 7.59], 0.21, copper, 6);
    block(x * 6.53, h, z * 6.53, 0.43, 0.57, 0.43, i === 0 ? amber : ice);
  }
}

const centre = (r: Room) => (r.h > 20 ? 17.5 : 13.51 + (r.h - 16) * 0.39);

export function landmark(k: Kit, r: Room, plan: ExpeditionPlan) {
  if (r.form !== 'court') return;
  const y = centre(r);
  if (plan.site === 'cave') geode(k, plan, r.h, y);
  else if (plan.site === 'derelict') wheel(k, y, r.h);
  else boat(k, r.h, y);
  if (r.h <= 20) return;
  // In a full-width dock the transfer rails continue past the corner
  // piers. The repeated bays establish the scale from the outboard lane.
  const { block, bar } = k;
  for (const s of pair)
    for (const b of pair) {
      const z = b * 10.82;
      for (const h of [11.58, 15.28]) block(19 * s, h, z, 17.3, 0.49, 1.28, iron);
      for (let i = 0; i < 6; i++) {
        const x = (11.1 + i * 2.69) * s;
        bar([x, i % 2 ? 15.28 : 11.58, z], [x + s * 2.69, i % 2 ? 11.58 : 15.28, z], 0.19, steel, 5);
        block(x + s * 1.33, 11.27, z, 2.12, 0.26, 0.72, black);
        block(x + s * 1.33, 11.12, z, 1.76, 0.06, 0.42, plan.site === 'wreck' ? amber : ice);
        if (i % 2) bar([x, 15.28, z], [x, r.h, z], 0.097, copper, 5);
      }
    }
}
