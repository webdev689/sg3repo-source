// All of this stone grows from one of the surveyed supports. At ground level
// the faces are still the collision piers, with four crossing fire lanes.
import type { Point } from '../render/g.ts';
import { black, copper, dark, iron, steel, tint } from '../wreck/kit.ts';
import type { ExpeditionPlan, Room } from './expeditionPlan.ts';
import { random } from './land.ts';
import { stone } from './shiftCave.ts';
import { amber, ice, pair, type Kit } from './shiftKit.ts';
import { weather } from './shiftVistas.ts';

// Two eroded bridges. Their shoulders terminate inside the two irregular
// buttresses on each bank. Edges meet exactly across consecutive sections.
function bridges({ g, p, bar }: Kit, plan: ExpeditionPlan, r: Room) {
  const rng = random(plan.seed ^ 0x26dda);
  const { faces, grain, lip, vein } = stone(plan.variant);
  for (const side of pair) {
    const foot = r.cover.filter((c) => Math.sign(c.z - r.z) === side && Math.abs(c.x - r.x) < 13);
    const [a, b] = foot.sort((a, b) => a.x - b.x);
    if (!a || !b) continue;
    const base = side > 0 ? 6.7 : 10.1;
    const chain: Point[][] = [];
    for (let i = 0; i <= 15; i++) {
      const t = i / 15,
        bend = Math.sin(t * Math.PI);
      const x = a.x - r.x + t * (b.x - a.x),
        z = a.z - r.z + t * (b.z - a.z) - side * bend * 2;
      const y = base + bend * 3.85;
      const shape: Point[] = [];
      for (let j = 0; j < 8; j++) {
        const angle = (j * Math.PI) / 4 + 0.12 * Math.sin(i * 0.89);
        const width = (1.36 + 0.58 * rng()) * (1.48 - bend * 0.61);
        shape.push(p(x, y + Math.sin(angle) * width, z + Math.cos(angle) * width));
      }
      chain.push(shape);
      if (!i) continue;
      const prior = chain[i - 1]!;
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8;
        const colour = faces[(i * 7 + j * 3 + Math.floor(4 * rng())) % faces.length]!;
        g.tri(prior[j]!, prior[k]!, shape[j]!, colour);
        g.tri(shape[j]!, prior[k]!, shape[k]!, tint(colour, 0.82));
        if (j === 4 || j === 7) g.rod(prior[j]!, shape[j]!, 0.07, j === 4 ? grain : vein, 5);
      }
      if (i < 3 || i > 12) continue;
      const v = z + 0.6 * side;
      // In an ice room water follows rigid blades. In the root chamber it
      // follows interlaced tendrils. A basalt roof instead weeps at a split.
      const drop = plan.variant === 2 ? 1.1 + 1.3 * rng() : 0.75 + 1.05 * rng();
      const point: Point = [x + 0.29, y - 1.34 - drop, v - 0.34];
      if (plan.variant === 1) {
        const tip = p(...point);
        for (let j = 0; j < 5; j++) {
          const shoulder = (n: number) => p(x + 0.39 * Math.cos(n * 1.257), y - 0.69, v + 0.43 * Math.sin(n * 1.257));
          g.tri(shoulder(j), shoulder(j + 1), tip, j % 3 === 0 ? lip : j % 2 ? vein : grain);
        }
      } else if (plan.variant === 2) {
        const turn: Point = [x - 0.42, y - 1.72, v + 0.26];
        bar([x, y, v], turn, 0.18, vein, 5);
        bar(turn, point, 0.089, faces[2], 5);
        for (const s of pair) {
          const tip = p(point[0] + s * 0.43, point[1] + 0.16, point[2] + s * 0.12);
          g.tri(p(...point), p(point[0] + s * 0.12, point[1] + 0.32, point[2] - 0.18), tip, s < 0 ? lip : vein);
        }
      } else {
        bar([x, y - 0.52, v], point, 0.16, faces[0], 6);
        bar(point, [point[0], point[1] - 0.09, point[2]], 0.13, i % 3 ? vein : lip, 6);
      }
    }
  }
}

function sluice(k: Kit, r: Room, plan: ExpeditionPlan) {
  const { block, bar } = k;
  const width = r.w - 1.45;
  const glow = weather(plan)[0];
  // The water is at boot depth. Transverse inspection slats keep the main
  // route and the two flanks dry and make the current visible between them.
  block(0, 0.009, 0, width, 0.014, 5.2, '#123342');
  const bays = Math.ceil(width / 3);
  for (let i = 0; i < bays; i++) {
    const x = width * ((i + 0.5) / bays - 0.5);
    for (const s of pair) {
      block(x, 0.031, s * 2.62, width / bays - 0.048, 0.057, 0.24, iron);
      block(x, 0.062, s * 2.64, width / bays - 0.22, 0.019, 0.053, glow);
    }
  }
  for (const x of [0, -width * 0.275, width * 0.275]) {
    for (let i = -6; i <= 6; i++) block(x + i * 0.33, 0.037, 0, 0.24, 0.046, 5.33, i % 3 ? steel : iron);
    for (const s of pair) block(x + s * 2.14, 0.058, 0, 0.11, 0.047, 5.26, amber);
  }
  for (const s of pair) {
    const y = 10.7;
    const z = s * 7.35;
    bar([-width / 2, y, z], [width / 2, y, z], 0.74, dark, 12);
    for (let i = 1; i < bays; i++) {
      const x = width * (i / bays - 0.5);
      bar([x - 0.13, y, z], [x + 0.13, y, z], 0.89, iron, 12);
      bar([x - 0.032, y, z], [x + 0.032, y, z], 0.92, copper, 12);
      if (i % 2) bar([x, y + 0.82, z], [x, r.h, z], 0.12, steel, 6);
    }
    // Valves over the regulators. Both downpipes land inside the outer
    // piers, never in the gaps beside them.
    for (const c of r.cover.filter((c) => s * (c.z - r.z) > 0 && Math.abs(c.x - r.x) > 13)) {
      const x = c.x - r.x;
      const v = c.z - r.z;
      bar([x, y, z], [x, y, v], 0.66, iron, 9);
      bar([x, 2, v], [x, y, v], 0.57, iron, 9);
      bar([x, y, z], [x, y, z - s * 1.37], 0.44, steel, 9);
      for (let j = 0; j < 10; j++) {
        const spoke = (n: number): Point => [
          x + 1.27 * Math.cos((n * Math.PI) / 5),
          y + 1.27 * Math.sin((n * Math.PI) / 5),
          z - s * 1.38,
        ];
        bar(spoke(j), spoke(j + 1), 0.12, copper, 5);
        if (!(j % 2)) bar(spoke(j), [x, y, z - s * 1.38], 0.091, amber);
      }
    }
  }
}

// Two lift cars on the same winding cable travel in opposite directions.
// They terminate above the traffic deck. The court lift remains rideable.
function headframe({ bar, block }: Kit, r: Room) {
  const top = r.h - 2;
  for (const s of pair) {
    const x = s * 8.6;
    block(x, top, 0, 1.67, 1.5, 19, iron);
    block(0, top, x, 17.4, 0.89, 1.76, dark);
    for (const z of pair) {
      const v = z * 2.12;
      bar([x, 7.6, v], [x, top, v], 0.19, steel, 6);
      block(x, 7.7, v, 1.37, 0.44, 1.43, black);
      bar([x, 7.7, v], [x, 7.7, z * 8.6], 0.34, copper, 5);
      for (let j = 0; j < 5; j++) block(x, 8.4 + j * 3.21, v, 0.48, 0.32, 0.5, j % 2 ? amber : steel);
    }
    for (let j = 0; j < 16; j++) {
      const rim = (n: number): Point => [
        x + 1.56 * Math.sin((n * Math.PI) / 8),
        top - 1.94 + 1.56 * Math.cos((n * Math.PI) / 8),
        0,
      ];
      bar(rim(j), rim(j + 1), 0.22, copper, 6);
      if (!(j % 2)) bar(rim(j), [x, top - 1.94, 0], 0.14, steel);
    }
    bar([x, top - 1.94, -0.62], [x, top - 1.94, 0.62], 0.6, black, 8);
    for (const z of pair) block(x, top - 1.94, z * 0.63, 0.71, 0.17, 0.06, amber);
  }
  bar([-8.6, top - 0.38, 0], [8.6, top - 0.38, 0], 0.12, steel, 6);
}

export function cavern(k: Kit, r: Room, plan: ExpeditionPlan) {
  if (r.landmark === 'grove') bridges(k, plan, r);
  if (r.landmark === 'sluice') sluice(k, r, plan);
  if (r.landmark === 'shaft') headframe(k, r);
}

export function cavernLife({ bar, block, g, p }: Kit, r: Room, plan: ExpeditionPlan, t: number) {
  if (r.landmark === 'shaft') {
    const top = r.h - 2;
    const lift = 0.5 + 0.5 * Math.sin(0.19 * t);
    for (const s of pair) {
      const x = s * 8.6,
        y = 8.12 + (top - 15.9) * (s > 0 ? lift : 1 - lift);
      for (const b of pair) {
        block(x, y + 1.91 + b * 1.91, 0, 3.62, 0.29, 4.12, b < 0 ? iron : copper);
        block(x, y + 1.92, b * 1.93, 3.46, 3.68, 0.17, black);
        block(x, y + 1.91, b * 2.055, 2.96, 1.14, 0.086, steel);
        block(x, y + 2.17, b * 2.108, 2.57, 0.51, 0.035, amber);
        for (const v of pair) {
          const u = x + v * 1.64;
          bar([u, y, b * 1.79], [u, y + 3.9, b * 1.79], 0.11, steel);
          bar([u, y, -b * 1.79], [u, y + 3.9, b * 1.79], 0.087, iron);
        }
      }
      bar([x + s * 1.56, y + 3.85, 0], [x + s * 1.56, top - 1.94, 0], 0.12, steel, 6);
      for (const v of pair) block(x + v * 1.28, y - 0.19, 0, 0.27, 0.087, 2.91, ice);
    }
  } else if (r.landmark === 'sluice') {
    const width = r.w - 1.49;
    for (let i = 0; i < 43; i++) {
      const z = 2.36 * Math.sin(i * 21.5);
      const phase = (0.025 * t * (1.6 + 0.38 * Math.cos(i)) + i * 0.61803) % 1;
      const x = width * (phase - 0.5),
        w = (0.15 + 0.81 * Math.sin(phase * Math.PI)) * Math.min(1, phase * 14, (1 - phase) * 14);
      if (w < 0.001) continue;
      const y = 0.019 + i * 0.00013;
      g.quad(
        p(x - w, y, z),
        p(x + w, y, z - 0.062),
        p(x + w * 0.5, y, z + 0.009),
        p(x - w, y, z + 0.052),
        i % 5 ? '#468594' : '#a9d6d4',
      );
    }
  } else if (r.landmark === 'grove') {
    const col = stone(plan.variant).lip;
    for (let i = 0; i < 15; i++) {
      const phase = (t * (0.29 + 0.12 * Math.cos(i)) + i * 0.371) % 1;
      const y = 0.18 + 7.4 * (1 - phase * phase);
      const a = 0.033 * Math.min(1, phase * 7, (1 - phase) * 10);
      if (a < 0.001) continue;
      const z = (i % 2 ? 1 : -1) * 6.3;
      block(Math.sin(i * 4.7) * 5.4, y, z, a, Math.max(0.002, a * (2 + 4 * phase)), a, col);
    }
  }
}
