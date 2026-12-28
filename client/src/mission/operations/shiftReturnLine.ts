// The trip clock, emergency lights, HUD and audio all follow the same pressure front.
// Game collision and movement penalties live in expedition/returning.rs.
import type { ExpeditionState } from '../../rules/operation.ts';
import type { G, Point } from '../render/g.ts';
import type { ExpeditionPlan, Room } from './expeditionPlan.ts';
import { deck, wallKit, alarm, ice, amber, pair } from './shiftKit.ts';
import { brine } from './shiftLake.ts';

export const delay = [0, 12, 29, 49, 82] as const;
const names = ['crew roll', 'lower deck', 'freight', 'relay', 'transmat'];
const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const floodSurface = (age: number) => 0.062 + clamp(age / 5) * 0.3;
type Line = NonNullable<ExpeditionState['returnLine']>;
export function front(line: Line) {
  if (line.cleared) return;
  const i = delay.findIndex((t, index) => t > line.seconds && (index !== 1 || !!line.low));
  return i === -1 ? undefined : { at: names[i]!, in: delay[i]! - line.seconds };
}
export function failureLevel(s: ExpeditionState) {
  const line = s.returnLine;
  if (!line || s.incident?.isolated) return 0;
  const time = line.seconds % 42;
  return clamp(Math.min((time - 12) / 2.5, (28 - time) / 4)) * line.strength;
}

export function busStop(plan: ExpeditionPlan, room: Room, line: Line) {
  if (room.role === 'roll') return 0;
  if (room.role === 'release') return 2;
  if (room.role === 'relay') return 3;
  if (room.role === 'arrival') return 4;
  return line.low &&
    Math.abs(room.x - line.low.x) < 0.01 &&
    Math.abs(room.z - line.low.z) < 0.01 &&
    room !== plan.rooms[0]
    ? 1
    : -1;
}
export function hazardMessage(state: ExpeditionState) {
  const line = state.returnLine;
  if (!line) return '';
  if (line.cleared) {
    if (line.strength > 0)
      return line.linked ? 'Both switches are off and the growth is receding.' : 'The growth is receding.';
    return line.linked ? 'Both switches stopped the growth.' : 'Return line isolated.';
  }
  const next = front(line);
  if (!next) return 'Growth at the transmat. Keep to the center.';
  if (next.in <= 6) return 'Growth approaching the ' + next.at + ' in ' + Math.ceil(next.in) + ' s.';
  return state.exit.phase === 'ready'
    ? 'Hold Use at the relay or freight switch to stop the spread.'
    : 'Keep the center aisle clear.';
}

// Thirteen branching veins and broken facets, anchored to a strip of deck.
// Only the tips advance. Old sections stay in place as the leading edge moves.
function shoot(g: G, base: Point, direction: number, height: number, pulse: number, wet: boolean) {
  const [x, y, z] = base;
  const c = Math.cos(direction),
    s = Math.sin(direction);
  const tip: Point = [x + c * height * 0.34, y + height, z + s * height * 0.34];
  const point = (j: number): Point => {
    const r = height * (j % 2 ? 0.17 : 0.24),
      a = direction + (j * Math.PI) / 3;
    return [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
  };
  const faces = wet
    ? ['#43222c', '#943c46', '#5c2535', '#386966', '#83bba8', '#345453']
    : ['#35232b', '#69333d', '#512637', '#2d584f', '#75ae8d', '#284139'];
  for (let j = 0; j < 6; j++) g.tri(point(j), tip, point(j + 1), faces[j]!);
  if (pulse > 0.1) g.glow(...tip, 0.58 * height, '#d6e789', pulse * 0.15);
}

function ring(
  g: G,
  r: Room,
  index: number,
  growth: number,
  time: number,
  steady: boolean,
  detail: number,
  water: number,
) {
  const reach = index === 4 ? 8.7 : 7.35;
  const wet = water > 0;
  for (let q = 0; q < 4; q++) {
    const point = (u: number, offset: number, h: number): Point => {
      const a = (q * Math.PI) / 2 + 0.28 + u * 1.01;
      const radius = reach + (index === 4 ? Math.max(-0.58, offset) : offset);
      return [r.x + Math.cos(a) * radius, deck + water + h, r.z + Math.sin(a) * radius];
    };
    const length = 13;
    for (let j = 0; j < length; j++) {
      const u = j / length;
      if (growth <= u) break;
      const w = Math.min(growth, (j + 1) / length);
      const edge = (a: number) => Math.sin(a * 16 + r.id + q) * 0.31 + Math.cos(a * 53 + r.id * 7) * 0.13;
      const lift = (a: number) => 0.111 + 0.044 * Math.sin(a * 39 + r.id - q);

      const from = point(u, edge(u), lift(u)),
        to = point(w, edge(w), lift(w));
      const h = clamp((growth - u) * length);
      const pulse = steady ? 0.5 : 0.45 + 0.4 * Math.sin(time * 2.8 - q - u * 6);
      const thickness = (0.094 + 0.033 * Math.sin(j * 7 + q)) * h;
      g.rod(from, to, thickness, j % 3 === 0 ? '#4a242e' : '#622b35', 5);
      const mid = (u + w) * 0.5;
      const side = (j + q) % 2 === 0 ? 1 : -1;
      const branch = point(mid, side * (0.87 + 0.26 * Math.cos(q * 5 + j * 3)), 0.048);
      const bend = point(u, side * 0.57, 0.11);
      if (detail > 0) {
        // Smaller capillaries taper away with distance. The main silhouette
        // stays on the same thirteen teeth as a soldier crosses the room.
        const crest = point(mid, edge(mid) + side * 0.064, lift(mid) + 0.108);
        const root = point(w, side * (1.32 + 0.12 * Math.sin(q + j)), 0.025);
        const color = pulse > 0.72 ? '#d08b6e' : '#ac615b';
        g.rod(from, crest, 0.038 * h * detail, color, 4);
        g.rod(crest, to, 0.03 * h * detail, '#9b4453', 4);
        g.rod(bend, root, 0.029 * h * detail, '#803d48', 4);
        g.rod(root, branch, 0.018 * h * detail, '#bb786c', 3);
        shoot(g, bend, j - 1.2, (0.22 + 0.15 * Math.sin(j + q)) * h * detail, 0, wet);
        if (j % 3 === 0) {
          shoot(g, from, q - j, 0.44 * h * detail, 0, wet);
          shoot(g, from, q - j + 2.4, 0.26 * h * detail, 0, wet);
        }
      }
      g.rod(from, bend, 0.055 * h, '#622d38', 4);
      g.rod(bend, branch, 0.042 * h, '#7d3b44', 4);
      const height = (0.46 + 0.29 * Math.cos(r.id + j * 7) + 0.2 * Math.sin(j * 1.37 + q)) * h;
      shoot(g, branch, j + q * 2, Math.max(height, 0.24 * h), pulse, wet);
      if (j % 2 === 0) {
        shoot(g, to, j, (0.52 + 0.32 * Math.cos(j * 1.77 + q)) * h, pulse, wet);
        if (detail > 0) shoot(g, to, j + 2.1, 0.37 * h * detail, 0, wet);
      }
    }
  }
}

export function drawReturn(g: G, plan: ExpeditionPlan, r: Room, s: ExpeditionState, steady: boolean) {
  const line = s.returnLine;
  if (!line) return;
  const index = busStop(plan, r, line);
  const near = Math.hypot(r.x - g.cam.x, r.z - g.cam.z);
  if (near > 68) return;
  const t = steady ? 0 : s.t;
  const cut = failureLevel(s);
  const k = wallKit(g, r.x, r.z);
  const age = index === -1 ? -100 : line.seconds - delay[index];
  const growth = clamp(age / 8) * line.strength;
  const danger = age >= -4 && growth < 1 && !line.cleared;
  const pulse = steady ? 0.6 : 0.65 + 0.29 * Math.cos(t * 3.4);
  const restore = line.cleared ? ice : alarm;
  // The work lamps fail in sequence. Independent battery lights point along
  // the four safe approaches and remain stable with reduced motion.
  if (cut > 0 || danger || index === 2 || index === 3 || index === 4) {
    const lit = danger ? amber : line.cleared ? ice : alarm;
    for (const side of pair) {
      for (const cross of pair) {
        const x = side * 1.32,
          z = cross * (index === 4 ? 7.9 : 6.98);
        k.block(x, 0.043, z, 0.13, 0.062, 0.85, '#30343a');
        k.block(x, 0.083, z, 0.095, 0.026, 0.59, lit);
        g.glow(...k.p(x, 0.11, z), 1.7, lit, pulse * 0.41);
      }
    }
    if (cut > 0) g.light(r.x, deck + 2.7, r.z, restore, cut * 0.7, 8.5);
  }
  // The spine breaks the surface as water rises. Keep the silhouettes and
  // the boundary of the slowing effect legible above both kinds of flood.
  const wet = plan.site === 'wreck' && !s.incident?.isolated;
  let water = wet && index === 0 && s.incident?.age !== undefined ? floodSurface(s.incident.age) : 0;
  if (index === 1 && wet && age > 0) {
    const h = 0.41 * clamp(age / 12) * line.strength;
    water = h;
    if (h > 0.018) {
      const size = 17.8;
      k.mat(brine(3), 0, h, 0, size, size);
      for (const side of pair) {
        const u = side * 8.73;
        k.block(u, h * 0.5, 0, 0.19, h, 17.69, '#375864');
        k.block(0, h * 0.5, u, 17.69, h, 0.19, '#375864');
        for (let i = 0; i < 7; i++) {
          const drift = ((i * 2.246 + t * 0.61) % 15) - 7.5;
          k.block(u * 0.55, h + 0.014, drift, 0.29 + i * 0.077, 0.015, 0.027, '#94c9c9', 0, 0.025);
        }
      }
    }
  }
  if (growth > 0.001) ring(g, r, index, growth, t, steady, clamp((28 - near) / 9), water);
  if (danger || cut > 0.1) {
    const h = Math.min(5.15, r.h - 0.55);
    const sparks = index % 2 === 0 || plan.site === 'derelict';
    for (const side of pair) {
      const x = 4.6 * side,
        z = side * 3.9;
      k.block(x, h, z, 0.73, 0.22, 0.6, '#443c38');
      k.block(x, h - 0.14, z, 0.52, 0.073, 0.34, danger ? amber : alarm);
      if (steady || near > 30) continue;
      for (let i = 0; i < 9; i++) {
        const ft = (t + i * 0.063 + r.id * 0.7) % 2.6;
        if (ft > 1.04) continue;
        const y = h - 0.24 - 4.9 * ft * ft;
        if (y < 0.01) continue;
        const p = k.p(x + Math.cos(i) * ft * 1.9, y, z + Math.sin(i) * ft * 1.24);
        if (sparks)
          g.rod(p, [p[0] + 0.022, p[1] + 0.026 + ft * 0.11, p[2] - 0.04], 0.012, i % 4 ? amber : '#ffefe0', 3);
        else g.box(...p, 0.047, 0.035, 0.031, '#998c7f', ft * 7);
      }
    }
  }
}
