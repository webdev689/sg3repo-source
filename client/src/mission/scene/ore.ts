// The fissures are driven by the current use action. Only the room can remove the crown.
// Keep the same foot, fault lines and scattered stone when the player returns to a mined site.
import { lootColor } from '../../platform/loot.ts';
import { shining, stony } from '../operations/siteKit.ts';
import type { G, Point } from '../render/g.ts';

const shale = [0x514943, 0x393739, 0x615850, 0x474342, 0x6b6257].map(stony);
const cut = stony(0x26272a);
const silver = lootColor({ kind: 'alloy', tier: 0 });
const vein = [0x698995, 0x94b3bf, shining(0xaed3df), 0x698393, 0xd6e1de];
const outline = [
  [-0.98, -0.31],
  [-0.33, -0.94],
  [0.83, -0.68],
  [1, 0.28],
  [0.25, 0.93],
  [-0.78, 0.65],
] as const;

// A low bed and a set of irregular, split columns. The metallic seam wraps each column
// and tilts with its fracture plane so it reads from every direction, even from above.
export function drawOre(
  g: G,
  x: number,
  y: number,
  z: number,
  yaw: number,
  state: 'intact' | 'broken',
  held: number,
  distance: number,
  floor: (x: number, z: number) => number,
) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const at = (u: number, v: number, w: number): Point => [x + u * c + w * s, y + v, z - u * s + w * c];
  const broken = state === 'broken';
  const close = distance < 16,
    mid = distance < 48;
  const gap = broken ? 1 : Math.min(1, Math.max(0, held)) ** 2;
  const size = 0.96 + s * 0.11;
  const top = at(0, 0.13, 0);
  const foot = outline.map(([a, b]) => {
    const [u, , w] = at(a * 0.77 * size, 0, b * 0.58);
    return [u, Math.min(y, mid ? floor(u, w) : y) - 0.09, w] as const;
  });
  const ledge = outline.map(([a, b]) => at(a * 0.55 * size, 0.12, b * 0.41));
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    g.quad(foot[i]!, foot[j]!, ledge[j]!, ledge[i]!, shale[i % 5]!);
    g.tri(ledge[i]!, ledge[j]!, top, broken ? cut : shale[1]!);
  }

  function rock(index: number, u: number, w: number, width: number, depth: number, height: number, lean: number) {
    const rich = height > 0.4 && !broken;
    const offset = rich ? gap * 0.18 : 0;
    const h = rich ? height - gap * 0.08 : height;
    const edge = (i: number, level: number, scale: number) => {
      const [a, b] = outline[i]!;
      const slope = a * (index % 2 ? 0.16 : -0.13) + b * 0.09;
      const v = level === 0 ? -0.04 : h * (level + slope);
      return at(u * (1 + offset) + a * width * scale + lean * level, v, w * (1 + offset) + b * depth * scale);
    };
    const cap = at(u * (1 + offset) + lean, h * 1.09, w * (1 + offset));
    const seam = 0.53 + 0.08 * Math.sin(index * 5 + yaw);
    const ring = (i: number) => ({
      base: edge(i, 0, 1.12),
      lower: rich && mid ? edge(i, seam, 0.96) : undefined,
      upper: rich && mid ? edge(i, seam + (i % 2 ? 0.11 : 0.19), 0.92) : undefined,
      tip: edge(i, 1, 0.63),
    });
    const first = ring(0);
    let a = first;
    for (let i = 0; i < outline.length; i++) {
      const b = i === outline.length - 1 ? first : ring(i + 1);
      const stone = shale[(i + index) % shale.length]!;
      const metal = vein[(i + index) % vein.length]!;
      if (a.lower && b.lower && a.upper && b.upper) {
        g.quad(a.base, b.base, b.lower, a.lower, stone);
        g.quad(a.lower, b.lower, b.upper, a.upper, metal);
        if (close && i % 2) {
          g.tri(a.upper, b.upper, a.tip, cut);
          g.tri(b.upper, b.tip, a.tip, stone);
        } else g.quad(a.upper, b.upper, b.tip, a.tip, i % 3 ? stone : metal);
      } else g.quad(a.base, b.base, b.tip, a.tip, rich && i % 2 ? metal : stone);
      g.tri(a.tip, b.tip, cap, rich ? metal : i % 2 ? stone : cut);
      a = b;
    }
  }

  if (!broken) {
    rock(0, -0.15, -0.08, 0.33, 0.29, 0.86 * size, -0.12);
    rock(1, 0.26, 0.09, 0.29, 0.29, 0.61 - c * 0.1, 0.11);
    if (mid) {
      rock(2, -0.17, 0.28, 0.25, 0.17, 0.44, -0.08);
      rock(3, 0.16, -0.24, 0.21, 0.18, 0.55, 0.05);
    }
    g.glow(...at(-0.2, 0.77 * size, -0.09), 0.64, silver, 0.26 + gap * 0.45);
  } else {
    // Sheared shoulders leave the middle clear for the unclaimed contents of this exact grid.
    rock(0, -0.46, -0.08, 0.18, 0.25, 0.26, -0.08);
    rock(1, 0.45, 0.14, 0.17, 0.18, 0.21, 0.05);
    if (mid) rock(3, 0.09, -0.34, 0.24, 0.12, 0.18, 0.06);
  }
  if (!mid) return;
  // Rough chips at the foot stop at a step edge. A change in the terrain moves them with the deposit.
  const count = close ? (broken ? 13 : 7) : 3;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.4 + s;
    const u = Math.cos(angle) * (0.61 + (i % 3) * 0.1),
      w = Math.sin(angle) * (0.51 + (i % 4) * 0.07);
    const [px, , pz] = at(u, 0, w);
    const ground = floor(px, pz);
    if (Math.abs(ground - y) > 0.36) continue;
    const r = 0.045 + (i % 5) * 0.017;
    const a = at(u - r, ground - y - 0.03, w - r);
    const b = at(u + r, ground - y - 0.03, w - r * 0.3);
    const d = at(u - r * 0.7, ground - y - 0.03, w + r);
    const tip = at(u + r * 0.19, ground - y + r, w);
    g.tri(a, b, tip, shale[i % 5]!);
    g.tri(b, d, tip, shale[(i + 1) % 5]!);
    g.tri(d, a, tip, cut);
  }
}
