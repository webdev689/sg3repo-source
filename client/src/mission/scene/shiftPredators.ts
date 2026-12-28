// State comes from the room. A sleeping pod is still a hittable body. A purple
// spine marks a real order, and a graft only brightens along a committed lane.
import type { Host, Spot } from '../run.ts';
import { serviceHatch } from '../operations/shiftHatch.ts';
import { pair } from '../operations/shiftKit.ts';
import type { G, Point } from '../render/g.ts';

type Grade = (x: number, z: number) => number;
const crust = '#261923',
  seam = '#793342',
  pale = '#c58376',
  light = '#fbb898';
type Signal = Pick<
  Host,
  | 'kind'
  | 'id'
  | 'form'
  | 't'
  | 'hp'
  | 'appearance'
  | 'pursuit'
  | 'x'
  | 'z'
  | 'lift'
  | 'mask'
  | 'volley'
  | 'status'
  | 'wind'
  | 'dealt'
  | 'graft'
  | 'hatch'
  | 'roots'
  | 'bearing'
  | 'stride'
  | 'travel'
  | 'territory'
  | 'tether'
  | 'vent'
> &
  Partial<Pick<Host, 'rank'>>;

// A crystal blade with three differently lit planes. Keep even a dying edge
// rooted to its own spot on the floor when the camera crosses the character.
function bud(g: G, root: Point, angle: number, h: number, w: number, face: string, tip: string) {
  const [x, y, z] = root,
    s = Math.sin(angle),
    c = Math.cos(angle);
  const left: Point = [x - c * w, y, z + s * w],
    right: Point = [x + c * w, y, z - s * w];
  const ridge: Point = [x + s * w * 1.6, y + h * 0.43, z + c * w * 1.6];
  const point: Point = [x + s * h * 0.41, y + h, z + c * h * 0.41];
  g.tri(left, ridge, point, face);
  g.tri(ridge, right, point, tip);
  g.tri(right, left, point, crust);
  g.tri(left, right, ridge, crust);
}

function nodule(g: G, at: Spot, grade: Grade, t: number, active: boolean, scale: number) {
  const { x, z } = at;
  for (let i = 0; i < 9; i++) {
    const a = i * 2.399963;
    const r = scale * (0.13 + i * 0.062);
    const u = x + Math.sin(a) * r,
      v = z + Math.cos(a) * r,
      y = grade(u, v);
    const wave = 0.5 + 0.5 * Math.sin(i * 1.75 + t * 3.6);
    const height = scale * (0.29 + 0.062 * (i % 3) + 0.09 * wave) * (active ? 1.35 : 0.72);
    bud(g, [u, y + 0.01, v], a, height, scale * 0.092, active ? seam : crust, active ? light : pale);
    if (i % 3 === 0)
      g.glow(u, y + height * 0.53, v, scale * 0.56, active ? '#ff5c3f' : '#b14d44', active ? 0.34 : 0.12);
  }
}

// Rake back to the previous wound. The artist cannot choose either end
// or angle of this attack. Both are the exact capsule in the active volley.
function graft(g: G, a: Spot, b: Spot, t: number, grade: Grade) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    length = Math.hypot(dx, dz);
  if (length < 0.1) return;
  const count = Math.min(27, Math.max(3, Math.ceil(length / 0.62)));
  const heading = Math.atan2(dx, dz);
  let last: Point = [a.x, grade(a.x, a.z) + 0.064, a.z];
  for (let i = 1; i <= count; i++) {
    const q = i / count,
      pulse = 0.5 + 0.5 * Math.sin(t * 5.4 - i * 0.92);
    const swing = Math.sin(q * Math.PI) * Math.sin(2.11 * i) * 0.17;
    const x = a.x + dx * q + (swing * dz) / length,
      z = a.z + dz * q - (swing * dx) / length;
    const next: Point = [x, grade(x, z) + 0.055 + pulse * 0.062, z];
    g.rod(last, next, 0.071 + pulse * 0.039, crust, 5);
    g.rod([last[0], last[1] + 0.072, last[2]], [x, next[1] + 0.072, z], 0.026, pulse > 0.53 ? light : seam, 4);
    const branch = heading + (i % 2 ? 1 : -1) * 1.79;
    const u = x + Math.sin(branch) * 0.39,
      v = z + Math.cos(branch) * 0.39;
    const base: Point = [u, grade(u, v) + 0.035, v];
    g.rod(next, base, 0.039, seam, 4);
    bud(g, base, branch, 0.13 + pulse * 0.22, 0.058, seam, pale);
    last = next;
  }
}

export function drawPursuit(g: G, e: Signal, steady: boolean, grade: Grade) {
  if (!e.pursuit || e.t < 0 || e.hp <= 0) return;
  if (e.hatch) {
    const { x, z } = e.hatch;
    serviceHatch(g, x, grade(x, z), z, steady ? 1 : (0.95 - e.t) / 0.54);
  }
  if (e.appearance < 0.48) return;
  const { x, z, pursuit } = e,
    y = e.lift ?? grade(x, z),
    t = steady ? 0 : e.t;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.6 + e.id);
  const active = e.wind || (e.status === 'attack' && !e.dealt);
  if (e.kind !== 'bulwark') {
    if (e.rank === 'elite') {
      const size = e.kind === 'husk' ? 1 : 0.56;
      for (const s of pair) {
        const foot: Point = [x + s * 0.29 * size, y + 1.16 * size, z];
        bud(g, foot, s * 1.57, 0.44 * size, 0.089 * size, '#723532', '#f2bf6c');
        g.glow(...foot, 0.51 * size, '#f0ab65', 0.17 + 0.1 * pulse);
      }
    }
    if (pursuit === 'drop' && e.vent) {
      const high = grade(x, z) + e.vent;
      const tip = y + 0.41;
      if (high > tip) g.rod([x, high, z], [x, tip, z], 0.022, pale, 4);
      g.glow(x, grade(x, z) + 0.12, z, 1.1, '#ed6143', 0.24);
    } else if (pursuit === 'sleep' || pursuit === 'rise') {
      const closed = pursuit === 'sleep';
      const size = e.kind === 'husk' ? 1 : 0.59;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + e.id;
        const u = x + Math.sin(a) * 0.4,
          v = z + Math.cos(a) * 0.4;
        const high = size * (closed ? 0.32 + 0.1 * (i % 3) + 0.047 * pulse : 0.19);
        bud(g, [u, y + 0.016, v], a + (closed ? Math.PI : 0), high, 0.12, crust, closed ? seam : pale);
      }
      g.glow(x, y + 0.28 * size, z, 1.1, closed ? '#b95349' : '#ff883c', closed ? 0.1 + 0.05 * pulse : 0.45);
    } else if (pursuit === 'retreat') {
      const size = e.kind === 'husk' ? 1 : 0.55;
      for (const side of pair) {
        const root: Point = [x + side * size * 0.24, y + size * 0.41, z];
        const tip: Point = [root[0] + side * size * 0.11, root[1] - size * (0.15 + 0.08 * pulse), z];
        g.rod(root, tip, 0.047 * size, seam, 4);
        g.glow(...tip, 0.35 * size, '#ab4133', 0.17);
      }
    } else if (pursuit === 'order') {
      // The same split crest as the one sending the command.
      for (const s of pair) {
        const root: Point = [x + s * 0.31, y + (e.kind === 'skitter' ? 0.17 : 0.92), z];
        bud(g, root, s * 1.57, 0.31 + 0.12 * pulse, 0.088, '#6b477e', '#e2a3ed');
        g.glow(...root, 0.61, '#db86e6', 0.3 + 0.18 * pulse);
      }
    }
    return;
  }
  const yaw = e.bearing ?? 0;
  if (e.form === 'tyrant' && e.territory) {
    const zone = e.territory;
    const point = (a: number, range: number, up: number): Point => {
      const u = zone.x + Math.sin(a) * range,
        v = zone.z + Math.cos(a) * range;
      return [u, grade(u, v) + up, v];
    };
    // A planted standard and its teeth remain fixed when their owner moves.
    for (let i = 0; i < 18; i++) {
      const a = (i * Math.PI) / 9;
      const tint = active ? '#db94ed' : '#8d638d';
      const tip = point(a, zone.radius, 0.047);
      for (const side of pair) g.rod(tip, point(a + side * 0.041, zone.radius - 0.48, 0.035), 0.029, tint, 3);
      if (i % 3 === 0) bud(g, point(a, 0.55, 0.027), a, 0.3 + 0.21 * pulse, 0.132, '#542847', tint);
    }
  }
  if (e.form === 'amalgamation') {
    if (e.tether) {
      const link = e.tether;
      const from = { x: link.fromX, z: link.fromZ };
      const strength = steady ? 1 : Math.max(0, Math.min(1, 1 - link.clock / 1.65));
      const along = 0.12 + 0.88 * strength;
      // The quick, bright movement goes into a body. A growing root
      // remains dull until the room confirms the new slowdown patch.
      const tip = { x: from.x + (link.x - from.x) * along, z: from.z + (link.z - from.z) * along };
      graft(g, from, tip, t, grade);
      if (link.feeding) {
        g.glow(link.x, grade(link.x, link.z) + 0.18, link.z, 1.4, light, 0.15 + 0.25 * strength);
        nodule(g, link, grade, t, false, 0.42 + strength * 0.3);
      }
    }
    const old = e.graft;
    // Outline the room's actual slowdown radius at each previous impact.
    // Branches stay low so crossing a root never conceals the next lock.
    if (e.roots)
      for (const root of e.roots) {
        if (!old || old.x !== root.x || old.z !== root.z) nodule(g, root, grade, t, false, 0.79);
        for (let i = 0; i < 10; i++) {
          const a = i * 0.2 * Math.PI;
          const spot = (angle: number, r: number, high: number): Point => {
            const u = root.x + Math.sin(angle) * root.radius * r;
            const v = root.z + Math.cos(angle) * root.radius * r;
            return [u, grade(u, v) + high, v];
          };
          const end = spot(a, 1, 0.044);
          const branch = spot(a + 0.066, 0.67, 0.1);
          g.rod(spot(a - 0.285, 0.29, 0.061), branch, 0.066, crust, 4);
          g.rod(branch, end, 0.045, seam, 4);
          g.rod(end, spot(a + 0.46, 1, 0.038), 0.021, '#e19576', 4);
          bud(g, branch, a, 0.15 + 0.08 * pulse, 0.055, seam, pale);
        }
      }
    if (old) {
      const returning = active && e.volley?.tracks.find(([, end]) => end.x === old.x && end.z === old.z);
      nodule(g, old, grade, t, !!returning, 1.15);
      if (returning) graft(g, returning[0], returning[1], t, grade);
    }
    if (active && e.volley?.phase === 0)
      for (const [a, b] of e.volley.tracks) {
        if (a.x === b.x && a.z === b.z) nodule(g, a, grade, t, true, 0.82);
      }
  } else if (e.form === 'tyrant' && active) {
    const teeth = e.mask === 3 ? 12 : e.mask ? 9 : 6;
    for (let i = 0; i < teeth; i++) {
      const angle = yaw + (i * 2 * Math.PI) / teeth,
        length = 1.77 + 0.07 * Math.sin(t * 4 + i);
      const u = x + Math.sin(angle) * length,
        v = z + Math.cos(angle) * length;
      const base: Point = [u, grade(u, v) + 0.026, v];
      bud(g, base, angle, 0.23 + 0.24 * pulse, 0.107, '#6c416d', '#dc92fa');
      if (i % 2 === 0) g.glow(...base, 0.83, '#cb87ee', 0.22);
    }
  } else if (e.form === 'ravager' && e.status === 'walk') {
    // Scratches stream opposite the actual travel angle, including sidesteps.
    const bearing = yaw + (e.travel ?? 0),
      travel = (e.stride ?? 0) * Math.PI;
    for (const s of pair) {
      const stroke = 0.5 + 0.5 * Math.sin(travel + s * 1.57);
      if (stroke < 0.28) continue;
      for (const toe of [-0.1, 0.1]) {
        const u = x + Math.cos(yaw) * (s * 0.91 + toe),
          v = z - Math.sin(yaw) * (s * 0.91 + toe);
        const a = u - Math.sin(bearing) * stroke * 1.03,
          b = v - Math.cos(bearing) * stroke * 1.03;
        g.rod([u, grade(u, v) + 0.058, v], [a, grade(a, b) + 0.044, b], 0.014, '#96afa6', 3);
        if (!steady) g.glow(u, y + 0.09, v, 0.34, '#b0f0d8', 0.26 * stroke);
      }
    }
  } else if ((e.form ?? 'bulwark') === 'bulwark' && active && (e.volley?.phase === 0 || e.volley?.phase === 4)) {
    const mark = e.volley.tracks[0]?.[1];
    if (mark) {
      const a = Math.atan2(mark.x - x, mark.z - z);
      for (const s of pair)
        for (let i = 0; i < 4; i++) {
          const u = mark.x + s * Math.cos(a) * (0.38 + i * 0.26),
            v = mark.z - s * Math.sin(a) * (0.38 + i * 0.26);
          bud(g, [u, grade(u, v) + 0.035, v], a, 0.22 + 0.11 * pulse, 0.094, '#61322b', '#ef9243');
        }
    }
  }
}
