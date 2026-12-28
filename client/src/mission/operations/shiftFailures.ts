// The field clock belongs to the crew. Rejoining during a flood rebuilds the same water
// line and the same fallen joists, without replaying their fall or advancing a local timer.
import type { ExpeditionPlan, Room } from './expeditionPlan.ts';
import type { ExpeditionState } from '../../rules/operation.ts';
import type { G, Point } from '../render/g.ts';
import { dark, steel, iron, black, copper } from '../wreck/kit.ts';
import { brass, bone } from '../wreck/insignia.ts';
import { elevation } from './shiftStrata.ts';
import { random } from './land.ts';
import { deck, ice, amber, alarm, enamel, wallKit, type Kit, pair } from './shiftKit.ts';
import { contractReader } from './shiftContract.ts';
import { failureLevel, floodSurface } from './shiftReturnLine.ts';
import { brine } from './shiftLake.ts';
import { frozen, wet } from './shiftReveal.ts';
import { tape } from '../wreck/walkStamps.ts';

const unit = (x: number) => Math.max(0, Math.min(x, 1));

export function outage(plan: ExpeditionPlan, state: ExpeditionState, x: number, z: number) {
  const blackout = failureLevel(state);
  const c = state.incident;
  if (c?.age === undefined || c.isolated) return blackout;
  const edge = Math.max(Math.abs(x - plan.roll.x), Math.abs(z - plan.roll.z));
  return Math.max(blackout, unit((16 - edge) / 5) * unit(c.age / 1.4) * (state.returnLine?.strength ?? 1));
}

function breaker(g: G, r: Room, state: ExpeditionState) {
  const c = state.incident;
  if (!c?.panel || r.x !== c.panel.x || r.z !== c.panel.z) return;
  const k = wallKit(g, r.x, r.z);
  const reader = contractReader(state, r);
  const offline = reader ? reader.status === 'idle' : !c.isolated && state.exit.phase !== 'locked';
  const on = reader ? reader.status === 'done' : c.isolated;
  const lit = on ? ice : offline ? steel : amber;
  const title =
    reader?.label ??
    (c.isolated
      ? c.job === 1 || c.job === 2
        ? 'ONLINE'
        : 'ISOLATED'
      : offline
        ? 'OFFLINE'
        : c.job === 1
          ? 'POWER FREIGHT'
          : c.job === 2
            ? 'CLOSE BREAKER'
            : 'ISOLATE LINE');
  // A flush service box sits in the unobstructed centre of the crossing.
  k.block(0, 0.052, 0, 2.24, 0.066, 1.7, black);
  k.block(0, 0.089, 0, 2.08, 0.03, 1.54, steel);
  k.block(0.2, 0.12, 0, 1.44, 0.036, 1.29, dark);
  for (let j = -1; j <= 1; j++) {
    const x = j * 0.38 + 0.2;
    k.block(x, 0.156, 0, 0.31, 0.046, 1.04, iron);
    for (const s of pair) k.block(x, 0.19, 0.38 * s, 0.21, 0.037, 0.16, copper);
    k.block(x, 0.204, on ? -0.21 : 0.21, 0.17, 0.05, 0.48, lit);
  }
  for (const s of pair) {
    const face = wallKit(g, r.x, r.z, s === 1 ? 'N' : 'S');
    face.mat(enamel(title, lit), 0, 0.061, 1.27, 2.27, 0.51);
    face.mat(tape(), 0, 0.058, 1.68, 2.3, 0.19);
    for (let i = 0; i < 3; i++) {
      const v = 2.15 + i * 0.4;
      for (const a of pair) face.bar([a * 0.42, 0.064, v + 0.2], [0, 0.064, v], 0.037, lit);
    }
  }
  k.block(-0.71, 0.139, 0, 0.33, 0.06, 1.23, black);
  k.block(-0.71, 0.19, 0, 0.064, 0.06, 1.07, lit);
  if (offline) return;
  g.glow(...k.p(0, 0.3, 0), 2.9, lit, 0.45);
  g.light(...k.p(0, 0.62, 0), lit, 0.38, 3.4);
}

// One continuous bilge texture, cropped around the reader. Slabs meet the
// deck all the way to the dry centre, even at maximum depth on a lower floor.
function basin({ p, block, g }: Kit, y: number, x: number, z: number, w: number, d: number) {
  const left = x - w / 2,
    right = x + w / 2,
    front = z - d / 2,
    back = z + d / 2;
  block(x, y / 2 - 0.01, z, w, y + 0.004, d, '#163641');
  g.tile(brine(3), p(left, y, front), p(right, y, front), p(right, y, back), p(left, y, back), [
    (left + 12) / 24,
    (front + 12) / 24,
    (right + 12) / 24,
    (back + 12) / 24,
  ]);
}

function runoff(k: Kit, s: number, y: number, t: number) {
  // Draw the parabolic stream in short sections, ending at the current water
  // level. A small collar of spray spreads from the actual point of contact.
  const fall = Math.sqrt((2 * (3.49 - y)) / 9.81);
  const stream = (q: number): Point => [s * (6 + 0.63 * fall * q), 3.49 - (3.49 - y) * q * q, 6.9 + 1.31 * fall * q];
  for (let i = 0; i < 10; i++) {
    const q = (i + (((t / fall) * 10) % 1)) / 10;
    k.bar(stream(i / 10), stream((i + 1) / 10), 0.061 - i * 0.0037, '#6096a3');
    k.bar(stream(q), stream(Math.min(1, q + 0.043)), 0.071 - i * 0.0037, '#afdad8');
  }
  const [x, , z] = stream(1);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      q = (i * 0.317 + t * 1.3) % 1;
    const radius = 0.11 + 0.62 * q;
    k.block(
      x + radius * Math.cos(a),
      y + 0.024 + 0.57 * q * (1 - q),
      z + radius * Math.sin(a),
      0.056 + 0.081 * q,
      0.023,
      0.036,
      i % 3 ? '#88b6bd' : '#cddfd9',
      a,
    );
  }
}

function flood(k: Kit, age: number, t: number, plan: ExpeditionPlan) {
  const y = floodSurface(age);
  for (const s of pair) {
    basin(k, y, 0, 7.5 * s, 24, 9);
    basin(k, y, 7.5 * s, 0, 9, 6);
    runoff(k, s, y, t);
  }
  const { p, g } = k;
  // Ripples use one horizontal quad each. Hidden side walls would cost
  // five extra faces per glint and show up at a shallow viewing angle.
  const glint = (x: number, z: number, w: number, d: number, h: number, colour: string) => {
    g.quad(
      p(x - w / 2, h, z - d / 2),
      p(x + w / 2, h, z - d / 2),
      p(x + w / 2, h, z + d / 2),
      p(x - w / 2, h, z + d / 2),
      colour,
    );
  };
  // Reflect the two actual warning lamps and the reader under the hoist.
  const eye = k.g.cam,
    x0 = eye.x - plan.roll.x,
    z0 = eye.z - plan.roll.z;
  const eyeY = eye.y - deck - elevation(plan, plan.roll.z) - y;
  if (eyeY > 0.04) {
    for (const [u, v, h, paint] of [
      [4.3, 0, 5.3, '#da775b'],
      [-4.3, 0, 5.3, '#da775b'],
      [0, 0, 3.9, '#83d5cc'],
    ] as const) {
      const f = eyeY / (eyeY + h - y);
      const z = z0 + (v - z0) * f,
        x = x0 + (u - x0) * f;
      for (let n = -7; n <= 7; n++) {
        const ox = x + 0.19 * Math.sin(41 * n + t * 2.1),
          oz = z + n * 0.12;
        if (Math.max(Math.abs(ox), Math.abs(oz)) > 11.5 || Math.max(Math.abs(ox), Math.abs(oz)) < 3.6) continue;
        glint(ox, oz, (0.46 + 0.35 * Math.sin(n * 73 + t * 1.43)) * (1 - Math.abs(n) / 8), 0.045, y + 0.031, paint);
      }
    }
  }
  for (let j = 0; j < 68; j++) {
    const x = 11.43 * Math.cos(86.3 * j),
      z = 11.56 * Math.sin(3.75 * j + 0.4);
    if (Math.abs(x) < 3.2 && Math.abs(z) < 3.2) continue;
    const crest = 0.5 + 0.5 * Math.sin(t * 1.83 + x + z * 2.7);
    glint(x, z, 0.11 + 0.87 * crest, 0.021 + 0.041 * crest, y + 0.018, j % 7 ? '#356071' : '#8fa8ac');
  }
}

function pipes(k: Kit, r: Room) {
  for (const s of pair) {
    k.bar([s * 6, r.h, 6.9], [s * 6, 3.67, 6.9], 0.17, steel, 8);
    for (const h of [4.3, 7.6, 10.9]) {
      k.bar([s * 6, h, 6.9], [s * 6, h + 0.24, 6.9], 0.23, iron, 8);
      k.bar([s * 6, h + 0.09, 6.9], [s * 6, h + 0.16, 6.9], 0.24, brass, 8);
    }
    k.block(s * 6, 3.64, 6.9, 0.43, 0.32, 0.66, iron);
    k.block(s * 6, 3.59, 6.9, 0.47, 0.12, 0.69, copper);
    k.block(s * 6, 3.48, 6.9, 0.31, 0.05, 0.39, black);
    // The drain grates surround the dry reader on every approach.
    k.block(s * 2.93, 0.026, 0, 0.13, 0.044, 6, dark);
    k.block(0, 0.026, s * 2.93, 5.86, 0.044, 0.13, dark);
    for (let i = -4; i <= 4; i++) {
      k.block(s * 2.93, 0.051, 0.63 * i, 0.11, 0.013, 0.22, brass);
      k.block(0.63 * i, 0.051, s * 2.93, 0.22, 0.013, 0.11, brass);
    }
  }
}

function collapse(k: Kit, age: number, t: number, steady: boolean) {
  // Both broken ends remain suspended. Only small rubble reaches the walking surface.
  const fall = unit((age - 10.6) / 1.4);
  const drop = steady ? Number(fall >= 1) : fall * fall;
  for (const s of pair) {
    const end: Point = [s * (1.2 + drop), 8.9 - 5.5 * drop, 1.52 * drop * s];
    k.bar([s * 12.1, 9.36, 0], end, 0.27, iron, 4);
    k.bar([s * 12.1, 9.7, 0.18], [end[0], end[1] + 0.32, end[2] + 0.18], 0.098, brass, 4);
    k.bar([s * 5, 12.6, 0.53], end, 0.033, black);
    k.block(...end, 0.65, 0.2, 0.36, copper);
    k.g.glow(...k.p(...end), 1.66, amber, 0.33);
  }
  if (!drop) return;
  const rng = random(416);
  for (let j = 0; j < 58; j++) {
    const u = (rng() - 0.5) * 22,
      z = (rng() - 0.5) * 3.7,
      span = rng() * 0.25 + 0.07;
    const a = unit((age - 10.9 - rng() * 0.54) / 0.56);
    const y = steady ? 0.06 : 8.3 * (1 - a * a) + 0.06;
    k.block(u, y, z, span * 1.6, span * 0.58, span, j % 3 ? '#544940' : steel, j + Math.sin(t + u) * Number(a < 1), j);
  }
}

// Keep the fittings on the room batch. Losing power changes the lenses and
// the coupling, never the lamp hangers, feed lines, or their mounting points.
export function fittings(k: Kit, r: Room, plan: ExpeditionPlan) {
  if (r.role !== 'roll') return;
  if (plan.site === 'wreck') pipes(k, r);
  for (const s of pair) {
    if (plan.site === 'derelict') {
      k.bar([9.3, r.h, s * 3.6], [9.3, 5.1, s * 0.73], 0.26, iron, 8);
      k.bar([9.3, 5.1, s * 0.73], [10.17, 4.06, s * 0.19], 0.204, steel, 8);
      k.block(10.21, 4.1, s * 0.19, 0.57, 0.62, 0.22, black);
    }
    k.block(s * 4.3, 5.49, 0, 1.19, 0.18, 0.43, black);
    k.bar([s * 4.3, 5.43, 0], [s * 4.3, r.h, 0], 0.05, black);
    for (const b of pair) {
      const x = s * 9.05,
        z = b * 9.05;
      k.block(x, 6.1, z, 1.25, 0.19, 0.38, black);
      k.bar([x, 6.14, z], [x, r.h, z], 0.071, iron);
    }
  }
}

function vacuum(k: Kit, age: number | undefined, t: number) {
  const pressure = age === undefined ? 0 : unit(age / 5) * unit(1 - age / 22);
  if (age === undefined) k.block(10.21, 4.1, 0, 0.59, 0.64, 0.22, copper);
  if (!pressure) return;
  for (let i = 0; i < 64; i++) {
    const v = (i * 0.681 + t * (0.22 + 0.01 * (i % 8))) % 1;
    const a = i + v * 4;
    const x = -10 + 20 * v * v;
    const y = 4 + (1 - v) * Math.sin(a) * 3.15,
      z = (1 - v) * Math.cos(a) * 8;
    const w = pressure * unit((1 - v) * 12) * unit(v * 9);
    if (i % 5 === 0) k.block(x, y, z, 0.27 * w, 0.017, 0.13 * w, bone, a, a * 3);
    else k.bar([x, y, z], [x + 0.87 * w, y, z * 0.962], 0.012 * w, ice);
  }
  k.g.glow(...k.p(10.1, 4, 0), 3.5, ice, pressure * 0.57);
}

export function failure(g: G, plan: ExpeditionPlan, r: Room, state: ExpeditionState, steady: boolean) {
  breaker(g, r, state);
  if (r.role !== 'roll') return;
  const c = state.incident;
  const k = wallKit(g, r.x, r.z);
  const t = steady ? 0 : state.t;
  const age = c?.isolated ? undefined : c?.age;
  const live = age !== undefined;
  if (plan.site === 'derelict') vacuum(k, age, t);
  if (plan.site === 'cave') collapse(k, c?.isolated ? 0 : (c?.age ?? 0), t, steady);
  const strength = 0.44 + 0.19 * Math.sin(t * 3.7);
  for (const s of pair) {
    k.block(s * 4.3, 5.34, 0, 1.05, 0.18, 0.36, live ? alarm : iron);
    if (!live) continue;
    g.glow(...k.p(s * 4.3, 5.19, 0), 3.5, alarm, strength);
    g.light(...k.p(s * 4.3, 4.62, 0), alarm, strength * 2, 8);
  }
  for (const s of pair) {
    for (const b of pair) {
      const x = s * 9.05,
        z = b * 9.05;
      k.block(x, 6.04, z, 1.09, 0.14, 0.39, live ? amber : iron);
      if (live) g.glow(...k.p(x, 6, z), 3.6, amber, 0.45);
    }
  }
  if (plan.site === 'wreck' && live) flood(k, age, t, plan);
}

// An impact has wrung the overhead ribs off square. Three rigid lifeboat
// shells sit in the sloping cradle over the casualty lock, clear of the street.
export function rescue(g: G, r: Room, plan: ExpeditionPlan) {
  if (plan.site !== 'wreck' || r.role !== 'arrival') return;
  const k = wallKit(g, r.x, r.z + r.d * 0.5 - 0.25, 'S');
  for (const s of pair) {
    k.bar([s * 12.5, 9.4 + s * 1.49, 0.67], [s * 5.6, 6.08 + s * 0.77, 1.98], 0.32, steel);
    k.bar([s * 12.5, 10.2 + s * 1.49, 0.67], [s * 5.6, 6.88 + s * 0.77, 1.98], 0.12, brass);
  }
  for (let i = -1; i <= 1; i++) {
    const u = i * 4.4,
      h = 7.3 + i * 0.48;
    k.bar([u, 12.7, 0.66], [u, h + 1.88, 2.7], 0.18, iron);
    for (let j = -3; j <= 3; j++) {
      const y = h + j * 0.53;
      const w = 1.86 - Math.max(0, Math.abs(j) - 1) ** 2 * 0.198;
      k.block(u - 0.09 * j, y, 2.54, w, 0.6, 1.57, j === 2 ? black : j === -2 ? brass : '#8c948c', 0, -0.14);
      k.block(
        u - 0.09 * j,
        y,
        3.36,
        w * 0.69,
        0.51,
        0.07,
        j === 2 ? '#25495a' : j === -2 ? '#a8672e' : steel,
        0,
        -0.14,
      );
    }
    for (const s of pair) {
      k.bar([u + s * 1.12 - 0.23, h + 1.44, 3.38], [u + s * 1.12 + 0.23, h - 1.44, 3.38], 0.089, iron, 6);
      k.block(u + s * 0.58, h + 0.58, 3.48, 0.165, 0.15, 0.09, ice);
    }
    k.panel(enamel('0' + (i + 2), bone), u, h - 0.41, 3.43, 0.78, 0.43);
  }
}

export function seep(k: Kit, plan: ExpeditionPlan, r: Room, half: number, t: number) {
  if (plan.site === 'derelict') return;
  if (plan.site === 'cave') {
    const colour = ['#cb8448', '#7bc4ef', '#94bea2'][plan.variant]!;
    k.block(0, 1.27, -1.65, half * 2.17, 0.04, 1.92, ['#332729', '#153747', '#223934'][plan.variant]!);
    for (let i = 0; i < 22; i++) {
      const phase = i + t * 0.64;
      const u = half * Math.sin(27.4 * i);
      k.block(u, 1.297, -1.63 + 0.79 * Math.cos(i), 0.16 + 0.13 * (1 + Math.sin(phase)), 0.009, 0.026, colour);
    }
    for (const s of pair) {
      const a = half * 0.73 * s;
      k.bar([a, 1.26, -1.44], [a + s * 0.27, 2.47, -1.59], 0.12, colour, 5);
      k.g.glow(...k.p(a, 1.49, -1.46), 1.75, colour, 0.38);
    }
    return;
  }
  if (r.role !== 'relay' && r.role !== 'arrival' && r.role !== 'pump') return;
  const u = half * 0.7;
  const rain = wet(plan),
    snow = frozen(plan);
  const col = snow ? bone : rain ? '#83b9ce' : plan.province.climate === 'ash' ? '#ea9959' : '#bea375';
  k.block(u, 5.42, 0.49, 1.72, 0.38, 0.72, black, 0, -0.18);
  k.bar([u - 0.63, 5.62, 0.53], [u + 0.71, 4.61, 1.63], 0.089, iron);
  k.bar([u + 0.71, 4.61, 1.63], [u + 0.36, 3.47, 1.66], 0.045, copper);
  for (let i = 0; i < 19; i++) {
    const a = (i * 0.373 + t * (rain ? 0.86 : snow ? 0.19 : 0.35)) % 1;
    const x = u + Math.sin(i * 29 + a * 3) * (0.48 + a * 0.6),
      z = 0.6 + 2.87 * a;
    const y = 5.17 - a * 4.94;
    const size = 0.033 * unit((1 - a) * 13);
    k.block(x, y, z, size, rain ? 0.19 : size, size, col, -0.54);
  }
}
