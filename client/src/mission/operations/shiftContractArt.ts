// Field machinery uses the mission clock and the same deck frame as the work lights.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { G } from '../render/g.ts';
import type { ExpeditionPlan, Room } from './expeditionPlan.ts';
import { wallKit, ice, amber, alarm, pair } from './shiftKit.ts';
import { brine } from './shiftLake.ts';

type Kit = ReturnType<typeof wallKit>;
const iron = '#272f38',
  alloy = '#586169',
  brass = '#b6834b';
function carriage(k: Kit, x: number, working: boolean, t: number) {
  for (const sign of pair) {
    k.block(0, 0.039, sign * 0.78, 11, 0.075, 0.105, alloy);
    for (let i = -5; i <= 5; i++) k.block(i, 0.045, sign * 0.77, 0.14, 0.078, 0.42, iron);
    k.block(sign * 5.45, 0.22, 0, 0.2, 0.43, 1.95, brass);
  }
  // The load rides a suspended gantry. Soldiers can cross under the sling.
  const y = 2.83 + (working ? 0.032 * Math.sin(6 * t) : 0);
  for (const end of pair) {
    k.block(0, 5.25, end * 0.85, 12, 0.22, 0.19, iron);
    k.block(0, 5.1, end * 0.85, 12, 0.08, 0.11, alloy);
    for (const sign of pair) {
      k.block(x + sign * 1.16, 4.96, end * 0.85, 0.32, 0.22, 0.24, brass);
      k.bar([x + sign * 1.16, 4.96, end * 0.85], [x + sign * 1.33, y + 0.58, end * 0.78], 0.041, alloy);
    }
    k.block(x, y, end * 0.86, 3.2, 1.22, 0.1, brass);
    for (let i = -4; i <= 4; i++) k.block(x + i * 0.33, y, end * 0.94, 0.11, 0.98, 0.1, i % 2 ? alloy : iron);
    k.block(x, y - 0.5, end, 3.26, 0.1, 0.12, iron);
    k.block(x + end * 1.57, y, 0, 0.13, 1.39, 1.93, iron);
    k.block(x + end * 1.65, y + 0.2, 0, 0.042, 0.16, 1.5, working ? amber : ice);
  }
  k.block(x, y, 0, 3, 1.27, 1.68, '#3b4145');
  k.block(x, 0.09, 0, 3.2, 0.03, 1.92, '#171d23');
}
function repeater(k: Kit, t: number, active: boolean) {
  for (const sign of pair) k.bar([sign * 0.51, 0.06, -2.5], [0, 1.18, -2.5], 0.049, alloy);
  k.block(0, 1.32, -2.5, 0.74, 0.52, 0.47, iron);
  k.block(0, 1.39, -2.246, 0.53, 0.15, 0.037, active ? ice : amber);
  for (let i = 0; i < 5; i++)
    k.block(-0.21 + i * 0.1, 1.25, -2.247, 0.052, 0.067, 0.04, i === Math.floor(5 * t) % 5 ? ice : alloy);
  k.bar([0, 1.52, -2.5], [0, 2.95, -2.5], 0.028, alloy);
  const x = 0.61 * Math.cos(t),
    z = 0.61 * Math.sin(t);
  for (let j = 0; j < 3; j++) k.bar([-x, 2.16 + j * 0.21, -2.5 - z], [x, 2.16 + j * 0.21, -2.5 + z], 0.019, brass);
}
function litter(k: Kit, t: number, empty: boolean) {
  k.block(0, 0.21, 2.8, 2.37, 0.17, 0.84, iron);
  for (const side of pair) k.block(0, 0.32, 2.8 + side * 0.4, 2.6, 0.13, 0.08, brass);
  if (empty) return;
  const rise = 0.015 * Math.cos(t * 2.7);
  k.block(-0.78, 0.47, 2.8, 0.37, 0.34, 0.37, '#535451');
  k.block(-0.8, 0.59, 2.8, 0.29, 0.13, 0.39, '#1f363d');
  k.block(-0.19, 0.49 + rise, 2.8, 0.79, 0.38, 0.57, '#726854');
  for (const side of pair) {
    k.block(0.61, 0.413, 2.8 + side * 0.135, 0.88, 0.24, 0.23, '#525341');
    k.block(0.99, 0.513, 2.8 + side * 0.135, 0.19, 0.37, 0.24, iron);
    k.block(-0.22, 0.45 + rise, 2.8 + side * 0.329, 0.68, 0.2, 0.16, alloy);
  }
  for (const x of [-0.32, 0.55]) k.block(x, 0.545, 2.8, 0.086, 0.37, 0.71, '#373633');
  k.block(-1.03, 0.39, 3.12, 0.12, 0.14, 0.14, ice);
}
export function drawContract(g: G, plan: ExpeditionPlan, r: Room, s: ExpeditionState, steady: boolean) {
  const c = s.contract;
  if (!c || Math.hypot(g.cam.x - r.x, g.cam.z - r.z) > 65) return;
  const k = wallKit(g, r.x, r.z),
    t = steady ? 0 : s.t;
  const here = (p?: { x: number; z: number }) => p && Math.abs(r.x - p.x) < 0.01 && Math.abs(r.z - p.z) < 0.01;
  const close = Math.hypot(r.x - g.cam.x, r.z - g.cam.z) < 38;
  const panel = here(s.incident?.panel);
  const bit = r.role === 'roll' ? 1 : r.role === 'release' ? 2 : panel ? 4 : 0;
  if (close && c.kind === 3 && r.role === 'roll') tendrils(k, r.h, t, c.phase > 1, 0.95);
  if (close && c.kind === 7 && bit) tendrils(k, r.h, t, (c.mask & bit) !== 0, Math.min(1, s.t / 90));
  if (close && c.kind === 4 && r.role === 'release') flywheel(k, t, c.phase === 1);
  if (close && c.kind === 2 && (r.role === 'relay' || r.role === 'roll' || r.role === 'release'))
    flywheel(k, t, c.flood > 0 && c.flood < 1);
  if (close && c.kind === 6 && r.role === 'release') patrolKit(k, t, c.phase > 1);
  if (close && c.kind === 8 && (here(c.objective) || here(c.other)) && r.role !== 'arrival' && r.role !== 'relay')
    drillBit(k, t);
  if (c.kind === 1 && r.role === 'roll') carriage(k, -4 + 8 * (c.phase > 2 ? 1 : c.progress), c.phase === 2, t);
  if (c.kind === 2) {
    const pool = c.mask === 1 ? 'roll' : 'release';
    const amount = r.role === 'relay' ? 1 - c.flood : r.role === pool ? c.flood : 0;
    if (amount > 0.001) {
      const height = 0.11 + 0.68 * amount;
      const size = Math.min(19, r.w - 1, r.d - 1);
      k.mat(brine(3), 0, height, 0, size, size);
      for (const sign of pair)
        for (let j = 0; j < 8; j++) {
          const x = sign * (1.7 + j * 0.8);
          k.block(x, height + 0.018, Math.cos(t * 0.7 + j) * 4, 1.5, 0.015, 0.05, '#7a979a');
        }
    }
  }
  if ((c.kind === 5 && ['roll', 'relay'].includes(r.role)) || (c.kind === 5 && here(s.incident?.panel))) {
    const bit = r.role === 'roll' ? 4 : r.role === 'relay' ? 1 : 2;
    repeater(k, t, (c.mask & bit) !== 0);
  }
  if (here(c.rescue) || (c.survivor && here(c.kind === 6 ? plan.roll : s.incident?.panel))) litter(k, t, c.survivor);
  if (c.loss > 0 && c.leak && Math.abs(c.leak.x - r.x) <= r.w / 2 + 0.5 && Math.abs(c.leak.z - r.z) <= r.d / 2 + 0.5) {
    const x = c.leak.x - r.x,
      z = c.leak.z - r.z;
    for (let i = 0; i < 32; i++) {
      const u = 1 - ((i * 0.618 + t * 0.85) % 1);
      k.bar(
        [x * (1 - u * 0.49), 1.6 + u + (i % 7) * 0.38, z * (1 - u * 0.49)],
        [x * (1 - u * 0.53), 1.6 + u + (i % 7) * 0.38, z * (1 - u * 0.53)],
        0.011,
        '#98bcc5',
      );
    }
  }
  const active = here(c.objective) || here(c.other);
  if (active && (!c.completed || here(c.other)) && c.kind !== 1) {
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6;
      const lit = c.clock > 0 && c.clock < 8 ? alarm : c.kind === 3 ? amber : ice;
      k.block(2.16 * Math.sin(a), 0.084, 2.16 * Math.cos(a), 0.14, 0.052, 0.23, lit);
    }
  }
}

// Growth hangs from the pipework above the work aisle. Severed strands stay
// up by the ceiling. Neither pose obscures the sightline through the door.
function tendrils(k: Kit, height: number, t: number, cut: boolean, threat: number) {
  const root = Math.min(6.75, height - 0.42);
  for (const sign of pair) {
    k.block(sign * 2.94, root, 0, 0.29, 0.34, 5.1, iron);
    for (let i = 0; i < 6; i++) {
      const z = (i - 2.5) * 0.79;
      const reach = (cut ? 0.43 : 1.74 + threat * 1.27) * (0.81 + 0.15 * Math.cos(i * 21 + sign));
      let x = sign * 2.94,
        y = root;
      for (let j = 1; j <= 3; j++) {
        const xx = sign * (2.94 - 0.2 * j) + Math.sin(i * 8 + j + t * 0.67) * 0.18,
          yy = root - (reach * j) / 3;
        k.bar([x, y, z], [xx, yy, z + 0.14], 0.125 - 0.019 * j, cut ? '#47333a' : '#742e39', 5);
        if (j === 2) k.bar([xx, yy, z + 0.14], [xx + sign * 0.26, yy - 0.28, z + 0.32], 0.058, '#996958', 4);
        x = xx;
        y = yy;
      }
      k.block(x, y, z, 0.14, 0.26, 0.11, cut ? '#30262c' : i % 3 === 0 ? alarm : '#bf805c', 0.35, -sign * 0.38);
    }
  }
}

function flywheel(k: Kit, t: number, working: boolean) {
  const turn = working ? t * 1.6 : 0;
  k.block(0, 0.19, -2.02, 1.1, 0.36, 0.63, iron);
  k.block(0, 0.68, -2.02, 0.29, 0.96, 0.28, alloy);
  k.bar([0, 1.12, -2.14], [0, 1.12, -1.67], 0.104, brass, 7);
  for (let i = 0; i < 12; i++) {
    const a = turn + (i * Math.PI) / 6,
      b = turn + ((i + 1) * Math.PI) / 6;
    const x = 0.45 * Math.cos(a),
      y = 1.12 + 0.45 * Math.sin(a);
    k.bar([x, y, -1.67], [0.45 * Math.cos(b), 1.12 + 0.45 * Math.sin(b), -1.67], 0.051, '#ad4d31', 5);
    if (i % 3 === 0) k.bar([0, 1.12, -1.67], [x, y, -1.67], 0.037, brass, 5);
  }
  k.bar([0, 1.12, -1.66], [0.29 * Math.cos(turn), 1.12 + 0.29 * Math.sin(turn), -1.66], 0.043, ice, 4);
}

function drillBit(k: Kit, t: number) {
  k.block(0, 4.74, 0, 3.89, 0.36, 1.2, alloy);
  for (const sign of pair) k.block(sign * 1.58, 4.44, 0, 0.51, 0.47, 1.4, brass);
  k.bar([0, 3.32, 0], [0, 5.84, 0], 0.48, iron, 8);
  const drop = 0.3 * Math.sin(t * 0.53);
  for (let j = 0; j < 9; j++) {
    const a = t * 0.69 + (j * Math.PI * 2) / 9,
      x = 0.57 * Math.sin(a),
      z = 0.57 * Math.cos(a);
    k.bar([x, 4.61 + drop, z], [x, 3.12 + drop, z], 0.079, alloy, 4);
    k.bar([x, 3.12 + drop, z], [x * 0.48, 2.71 + drop, z * 0.48], 0.077, j % 3 ? brass : amber, 4);
  }
  k.block(0, 0.076, 0, 1.68, 0.121, 1.68, iron);
  for (const sign of pair) k.block(0, 0.16, sign * 0.68, 1.57, 0.08, 0.09, brass);
}
function patrolKit(k: Kit, t: number, retrieved: boolean) {
  const glint = Math.cos(t * 3.7) > 0.42;
  k.block(1.6, 0.24, -0.64, 0.87, 0.44, 1.08, '#515547');
  k.block(1.66, 0.46, -0.57, 0.63, 0.09, 0.49, '#32392e');
  for (const sign of pair) k.block(1.62 + sign * 0.26, 0.266, -0.64, 0.089, 0.48, 1.11, iron);
  if (retrieved) return;
  k.block(1.67, 0.562, -0.72, 0.26, 0.15, 0.37, iron);
  k.block(1.67, 0.647, -0.7, 0.21, 0.03, 0.24, glint ? amber : '#7d4938');
  k.bar([1.79, 0.63, -0.85], [1.83, 1.06, -0.96], 0.012, alloy);
  for (const sign of pair) k.block(1.19 + sign * 0.14, 0.093, -0.01, 0.17, 0.058, 0.25, alloy, 0.09, sign * 0.05);
}

/** The same field kit deployed away from the ship. Place its contact point over the surveyed mark. */
export function fieldStation(
  g: G,
  x: number,
  y: number,
  z: number,
  t: number,
  done: boolean,
  kind: 'kit' | 'wheel' | 'aerial',
) {
  if (kind === 'kit') patrolKit(wallKit(g, x - 1.6, z + 0.64, 'N', y), t, done);
  else if (kind === 'wheel') flywheel(wallKit(g, x, z + 2.02, 'N', y), t, done);
  else repeater(wallKit(g, x, z + 2.5, 'N', y), t, done);
}
