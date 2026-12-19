// Everything is solved from mission time. Skipping frames, pausing on the wrist and
// restoring a checkpoint all give the same dust, falling metal and broken fittings.
import type { G } from '../render/g.ts';
import { black, cold, copper, seed, steel, warm } from '../wreck/kit.ts';
import { tiles } from '../wreck/skins.ts';
import { ease, sin } from './shared.ts';

function dust() {
  const key = 'contact-dust';
  const cached = tiles.get(key);
  if (cached) return cached;
  const c = new OffscreenCanvas(48, 48);
  const ctx = c.getContext('2d')!,
    rand = seed(15481);
  for (let y = 0; y < 48; y++)
    for (let x = 0; x < 48; x++) {
      const d = ((x - 24 + 3 * sin(y * 0.37)) ** 2 + (y - 24 + 2 * sin(x * 0.56)) ** 2) / 484;
      if (rand() > 0.145 * (1 - d)) continue;
      ctx.fillStyle = rand() < 0.6 ? '#6d7976' : '#485259';
      ctx.fillRect(x, y, 1, 1);
    }
  tiles.set(key, c);
  return c;
}

/** A directional blow through a seam. The normal points into the aisle. */
export function spall(
  g: G,
  q: number,
  x: number,
  y: number,
  z: number,
  nx: number,
  nz: number,
  count: number,
  steady: boolean,
) {
  if (q < 0 || q > 1.25) return;
  const rand = seed(Math.round(17863 * x + 991 * y - 27 * z));
  for (let i = 0; i < (steady ? Math.ceil(count / 4) : count); i++) {
    const speed = (steady ? 0.47 : 1) * (0.74 + 3.86 * rand()),
      side = (rand() - 0.5) * 3.9;
    const time = q - 0.086 * rand();
    const vx = nx * speed + nz * side,
      vz = nz * speed - nx * side,
      vy = rand() * 4.8 - 0.97;
    const px = x + vx * time,
      pz = z + vz * time;
    const py = y + time * (vy - 6.6 * time);
    const half = 0.014 + rand() * 0.029;
    if (time < 0 || py < half || py > 4.76 || Math.abs(px) > 3.85) continue;
    if (i % 5 === 1 && !steady && time < 0.38) {
      g.rod([px, py, pz], [px - vx * 0.04, py - (vy - 13.2 * time) * 0.04, pz - vz * 0.04], 0.009, warm, 4);
      g.glow(px, py, pz, 0.19, '#ff8b42', 0.4);
    } else
      g.box(
        px,
        py,
        pz,
        half * 1.7,
        half * 0.8,
        half * 3,
        [steel, copper, black, cold][i % 4]!,
        14 * time + i,
        time * 18,
      );
  }
  // Delayed plumes cling to the split after the heavy pieces hit the deck.
  for (let i = 0; i < (steady ? 1 : 3); i++) {
    const t = q - i * 0.09;
    if (t < 0 || t >= 1.04) continue;
    const d = 0.8 * ease(t / 0.55),
      s = (i - 1) * (0.18 + 0.3 * t);
    const w = (0.22 + 0.87 * ease(t / 0.57)) * (1 - ease((t - 0.56) / 0.48));
    g.sprite(dust(), x + nx * d + nz * s, y + 0.26 * t - w * 0.55, z + nz * d - nx * s, w, w);
  }
}
