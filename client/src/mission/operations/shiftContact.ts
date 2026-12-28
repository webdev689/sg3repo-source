// R2's reflected light, adapted to an expedition room. Run this while building
// the room cache. Never bake the position of the player or an active hazard.
import type { Camera, Colour, G } from '../render/g.ts';
import type { ExpeditionPlan, Room } from './expeditionPlan.ts';
import { deck } from './expeditionPlan.ts';
import { tone } from './ecology.ts';
import { windowFrame } from './shiftGlass.ts';
import { elevation } from './shiftStrata.ts';
import { canvas, wallKit } from './shiftKit.ts';

export function reflected(g: G, r: Room, plan: ExpeditionPlan): G {
  if (plan.seed < 109) return g;
  const bay = windowFrame(r, plan);
  const hot = plan.site === 'wreck';
  const sources = [
    { x: r.x, y: Math.min(5.2, r.h - 0.8), z: r.z, halfX: 1.7, halfZ: 0.33, rgb: hot ? 0xffb56e : 0x99dade },
  ];
  if (bay) {
    const side = bay.side === 'N' || bay.side === 'S';
    sources.push({
      x: bay.x,
      y: 3.1,
      z: bay.z,
      halfX: side ? bay.half : 0.08,
      halfZ: side ? 0.08 : bay.half,
      rgb: plan.site === 'derelict' ? 0x96ceff : plan.province.land[1],
    });
  }
  function paint(x: number, y: number, z: number, col: Colour) {
    const base = typeof col === 'number' ? col : parseInt(col.slice(1), 16);
    if (!Number.isFinite(base) || base >>> 24 || Math.max(base >>> 16, (base >> 8) & 255, base & 255) > 223) return col;
    const edge = Math.max(0, Math.min(r.w / 2 - Math.abs(x - r.x), r.d / 2 - Math.abs(z - r.z)) - 0.32);
    const cove = Math.max(0, 1 - edge / 1.05);
    const foot = Math.max(0, 1 - y / 0.72);
    const joint = Math.max(foot, 1 - (r.h - y) / 0.52);
    const shade = Math.max(0.62, 1 - 0.09 * foot - cove * (0.05 + 0.21 * joint));
    let strength = 0,
      tint = 0;
    for (const s of sources) {
      const dx = Math.max(0, Math.abs(x - s.x) - s.halfX),
        dz = Math.max(0, Math.abs(z - s.z) - s.halfZ),
        dy = (s.y - y) * 0.65;
      const gain = 1 - (dx * dx + dy * dy + dz * dz) / 16;
      if (gain > 0 && gain * gain > strength) {
        strength = gain * gain;
        tint = s.rgb;
      }
    }
    const amount = Math.round(strength * 12) / 12;
    return tone(base, tint, 0.117 * amount, Math.round(shade * 16) / 16);
  }
  const box: G['box'] = (x, y, z, w, h, d, col, ...rest) =>
    g.box(x, y, z, w, h, d, paint(x, y - deck, z, col), ...rest);
  return Object.assign(Object.create(g) as G, { box });
}

interface Trail {
  time: number;
  last: [number, number];
  left: boolean;
  prints: [number, number, number, number][];
}
const trails = new WeakMap<ExpeditionPlan, Trail>();
// Local wet boots only. A rewind, a new survey or a camera cut drops history.
// The stair grade follows the same projection as the floor vertices.
export function bootTrail(g: G, cam: Camera, plan: ExpeditionPlan, t: number, wet: boolean) {
  if (plan.seed < 109) return;
  const { x, y, z } = cam;
  let track = trails.get(plan);
  const move = track ? Math.hypot(x - track.last[0], z - track.last[1]) : 0;
  if (!track || t < track.time || move > 5 || t - track.time > 3) {
    track = { time: t, last: [x, z], left: false, prints: [] };
    trails.set(plan, track);
    return;
  }
  const height = y - elevation(plan, z) - deck;
  if (t > track.time && move > 0.79) {
    const [a, b] = track.last;
    track.last = [x, z];
    if (wet && height > 0.9 && height < 1.95) {
      const sign = track.left ? 1 : -1;
      track.left = !track.left;
      track.prints.push([
        x + (0.13 * sign * (z - b)) / move,
        z - (0.13 * sign * (x - a)) / move,
        Math.atan2(x - a, z - b),
        t,
      ]);
      if (track.prints.length > 28) track.prints.shift();
    }
  }
  track.time = t;
  for (const [u, v, yaw, born] of track.prints) {
    if (t - born > 19 || Math.hypot(x - u, z - v) > 19) continue;
    const col = t - born < 12 ? '#17202a' : '#2c3439';
    for (const off of [-0.09, 0.055])
      g.box(
        u + off * Math.sin(yaw),
        deck + 0.02,
        v + off * Math.cos(yaw),
        0.117,
        0.012,
        off > 0 ? 0.155 : 0.082,
        col,
        yaw,
      );
  }
}
export function baseShadow(g: G, x: number, z: number, w: number, d: number) {
  const picture = canvas('shift/contact', 48, 48, (b) => {
    for (let j = 0; j < 8; j++) {
      b.fillStyle = '#030a1116';
      b.fillRect(j * 2, j * 2, 48 - 4 * j, 48 - 4 * j);
    }
  });
  wallKit(g, x, z).mat(picture, 0, 0.015, 0, w + 0.85, d + 0.85);
}
