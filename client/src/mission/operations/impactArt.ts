// The room supplies damage and contact time. Drawing an impact cannot change a collider.
import type { Colour, G, Point } from '../render/g.ts';
import { looseFragments, type Loose } from './fieldFixtures.ts';
import { glassImpact } from './glassImpact.ts';
import { basis } from '../render/geometry.ts';
import { bearing, debrisAt, scatter, skins } from '../scene/fragments.ts';
import { drawSparks, fragCloud, hashFloat } from '../scene/smoke.ts';
import { clamp, ease } from '../scene/shared.ts';

export function drawCoverPanel(
  g: G,
  x: number,
  floorY: number,
  z: number,
  yaw: number,
  high: number,
  hp: number,
  scar: number,
  seed: number,
  paint?: Colour,
) {
  if (hp > 0) bearing(g, { x, z, high, hp, scar, side: false }, seed, paint ?? skins[seed & 3]!, floorY, yaw);
}

export interface ImpactArt {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
  dx: number;
  dz: number;
  seed: number;
  paint: Colour;
  broken: boolean;
  pane?: number;
  loose?: Loose;
  /** Only its pieces are thrown: what fills the air is drawn elsewhere, as a falling building's dust is. */
  quiet?: boolean;
  hit?: Point;
}

type Grade = (x: number, z: number) => number;

// Split a structural bay across its own width. Each strip leaves the wall at
// its original elevation, tumbles about its longest edge and rests in the cut.
function slabs(g: G, e: ImpactArt, age: number, ground: Grade) {
  const cs = Math.cos(e.yaw),
    sn = Math.sin(e.yaw);
  const count = Math.min(28, Math.max(5, Math.ceil(e.w * e.h * 0.35)));
  const size = clamp(Math.sqrt((e.w * e.h) / count), 0.45, 2.1);
  for (let i = 0; i < count; i++) {
    const r = (v: number) => hashFloat(17 * i + e.seed * 31 + v);
    const u = e.w * ((i + r(0)) / count - 0.5),
      v = (r(1) - 0.5) * e.d;
    const px = e.x + u * cs + v * sn,
      pz = e.z - u * sn + v * cs;
    const launch = e.y + e.h * (r(2) - 0.5) - ground(px, pz);
    const { height, travel } = debrisAt(Math.max(0.03, launch), 0.7 + 2.4 * r(3), age);
    const impulse = 0.32 + r(4) * 1.5;
    const x = px + travel * (e.dx * impulse + 4 * (r(5) - 0.5));
    const z = pz + travel * (e.dz * impulse + 4 * (r(6) - 0.5));
    const w = size * (0.41 + 0.66 * r(7)),
      h = size * (0.109 + 0.15 * r(8)),
      d = size * (0.27 + 0.46 * r(9));
    const y = ground(x, z) + height + h * 0.38;
    const angle = e.yaw + travel * (r(10) - 0.5) * 3.1;
    const tilt = (0.5 - r(11)) * 0.44 + clamp(height * 1.25) * (1.57 + travel * (r(12) - 0.5) * 6);
    const material = i % 5 === 0 ? '#34353a' : i % 3 === 0 ? '#747475' : e.paint;
    const roll = (r(13) - 0.5) * (0.32 + clamp(height * 1.5) * (0.93 + 2.25 * travel));
    g.box(x, y, z, w, h, d, material, angle, tilt, roll);
    // The dark welded edge stays attached to the broken plate.
    if (i % 4 === 1) {
      const t = w * 0.63 * Math.cos(roll),
        k = w * 0.63 * Math.sin(roll);
      const ux = t * Math.cos(angle) + k * Math.sin(tilt) * Math.sin(angle),
        uy = k * Math.cos(tilt),
        uz = -t * Math.sin(angle) + k * Math.sin(tilt) * Math.cos(angle);
      g.rod([x - ux, y - uy, z - uz], [x + ux, y + uy, z + uz], 0.035, '#3b312c', 4);
    }
  }
}

export function drawImpact(g: G, e: ImpactArt, age: number, ground: Grade, steady = false) {
  if (age < 0) return;
  if (e.pane !== undefined) return glassImpact(g, e, e.pane, steady ? 12 : age, ground);
  const [x, y, z] = e.hit ?? [e.x, e.y, e.z];
  const size = clamp(Math.sqrt(e.w * e.h) * 0.38, 0.75, 3.2);
  if (e.broken && e.loose) looseFragments(g, e, steady ? 12 : age, ground);
  else if (e.broken) {
    const time = steady ? 12 : age;
    const high = Math.max(0.1, e.y + e.h * 0.5 - ground(e.x, e.z));
    scatter(g, { x: e.x, z: e.z, dx: e.dx, dz: e.dz, high, scar: y }, e.seed, e.paint, time, ground);
    if (e.w > 1.6 || e.h > 2.2) slabs(g, e, time, ground);
  }
  if (steady || e.quiet || age > 2.35) return;
  const t = Math.max(0.001, age);
  drawSparks(g, [x, y, z], ground(x, z), t, false, e.seed);
  if (e.broken && !e.loose && t < 0.31) {
    const fire = 1 - ease(t / 0.31);
    g.glow(x, y, z, size * 2.3, '#ff832d', fire * 0.94);
    g.light(x, y + 0.45, z, '#ff9946', fire * 0.95, 4 + size * 2.5, 'blast');
  }
  // Keep the original frag smoke's ordered pixels and cooling palette.
  if (typeof OffscreenCanvas === 'undefined') return;
  const count = e.broken ? (e.loose ? 4 : 9) : 2;
  const { F } = basis(g.cam);
  for (let j = 0; j < count; j++) {
    const r = (i: number) => hashFloat(e.seed * 37 + j * 13 + i);
    const elapsed = t - r(1) * 0.087;
    const life = (e.broken ? 1.46 : 0.32) * (0.68 + 0.84 * r(2));
    if (elapsed <= 0 || elapsed >= life) continue;
    const progress = elapsed / life;
    const a = 6.283185 * r(3),
      reach = (1 - Math.exp(-4 * elapsed)) * size * (0.31 + r(4));
    const sky = g.cam.atmosphere,
      wave = sky?.weather?.wave;
    const drift = elapsed * (0.42 + Math.max(0, sky?.front ?? 0) * elapsed * 1.3);
    const px = x + reach * Math.cos(a) + drift * (wave?.[0] ?? 1),
      pz = z + reach * Math.sin(a) + drift * (wave?.[1] ?? 0);
    const d = (px - g.cam.x) * F[0] + (y - g.cam.y) * F[1] + (pz - g.cam.z) * F[2];
    const vis = ease((d - 0.18) / 0.96);
    const fade = 1 - (1 - ease((progress - 0.23) / 0.77)) * vis;
    if (fade > 0.92) continue;
    const w = size * (e.broken ? 1.8 : 0.52) * (0.53 + r(5) * 0.67) * (0.31 + ease(progress * 1.9));
    const py = Math.max(ground(px, pz) + 0.04, y - w * 0.32 + elapsed * (0.65 + 1.3 * r(6)));
    g.sprite(
      fragCloud((e.seed + j) & 3, e.broken && !e.loose ? clamp(1.03 - elapsed * 3.17) : 0, fade),
      px,
      py,
      pz,
      w,
      w * (0.65 + 0.54 * r(7)),
    );
  }
}
