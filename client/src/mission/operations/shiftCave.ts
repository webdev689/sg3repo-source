// Rock follows the seams around each passage. Broad fluted overhangs stop well above the eye.
// Broken fragments spread out onto the deck, where the collision hull stays smooth under the squad's feet.
import type { Point } from '../render/g.ts';
import { tint } from '../wreck/kit.ts';
import { random } from './land.ts';
import type { Kit } from './shiftKit.ts';

// Each seam has its own fracture and sediment. Share the tones with the crushed stone on ramps.
const geology = [
  {
    faces: ['#372b30', '#463a3a', '#59505a', '#383438', '#322c37', '#443d48', '#292a33'],
    vein: '#a54832',
    lip: '#ffac52',
    grain: '#9a7357',
  },
  {
    faces: ['#253542', '#314e63', '#3f6985', '#518397', '#7aa6b4', '#477289', '#2b4765'],
    vein: '#69adc7',
    lip: '#c6f8ff',
    grain: '#aae3f3',
  },
  {
    faces: ['#2d302a', '#403a33', '#544c3d', '#4d5842', '#385149', '#434536', '#282833'],
    vein: '#667849',
    lip: '#b0ca7a',
    grain: '#a28d60',
  },
] as const;
export const stone = (variant: number) => geology[variant]!;

export function fault(k: Kit, a: number, b: number, h: number, id: number, tunnel: boolean, variant: number) {
  const { g, p } = k,
    r = random(id + 13719);
  const n = Math.ceil((b - a) / 1.81);
  const { faces: colours, vein, lip } = stone(variant);
  const base = () => colours[Math.floor(r() * colours.length)]!;
  const tooth = (u: number, v: number, y: number, w: number, d: number, height: number, hue: string) => {
    const angle = r() * Math.PI,
      s = variant === 1 ? 4 : 5;
    const tips = Array.from({ length: s }, (_, i) => {
      const rad = (i * 2 * Math.PI) / s + angle;
      return p(u + w * Math.cos(rad), y - 0.21 * r(), v + d * Math.sin(rad));
    });
    const mid = Array.from({ length: s }, (_, i) => {
      const rad = (i * 2 * Math.PI) / s + angle + 0.3;
      return p(u + w * 0.7 * Math.cos(rad), y - height * (0.19 + 0.47 * r()), v + d * 0.68 * Math.sin(rad));
    });
    const tip = p(u + (r() - 0.5) * w, y - height, v + 0.33 * d);
    for (let i = 0; i < s; i++) {
      const j = (i + 1) % s;
      g.tri(tips[i]!, tips[j]!, mid[i]!, tint(hue, 0.62 + r() * 0.38));
      g.tri(tips[j]!, mid[j]!, mid[i]!, tint(hue, 0.54 + r() * 0.43));
      g.tri(mid[i]!, mid[j]!, tip, tint(hue, 0.65 + r() * 0.59));
    }
  };
  const rubble = (u: number, v: number, w: number, d: number, h: number) => {
    const ring: Point[] = [];
    for (let i = 0; i < 5; i++) {
      const angle = (i * 2 * Math.PI) / 5;
      ring.push(p(u + w * Math.cos(angle), -0.029, v + d * Math.sin(angle)));
    }
    const q = p(u + w * (r() - 0.5) * 0.71, h, v + d * (r() - 0.5)),
      colour = base();
    for (let i = 0; i < 5; i++) g.tri(ring[i]!, ring[(i + 1) % 5]!, q, tint(colour, 0.46 + r() * 0.94));
  };
  for (let i = 0; i < n; i++) {
    const u = a + ((i + 0.5) * (b - a)) / n,
      v = tunnel ? 0.35 : 1.34;
    const fall = Math.min(h - 4.4, 2.1 + r() * h * 0.38);
    if (!tunnel || i % 2 === 0) {
      tooth(u, v, h + 0.1, 1.56 + r(), v + r(), fall, base());
      for (let j = 0; j < 3; j++) {
        const length = Math.min(h - 4.62, fall * (0.72 + 0.72 * r()));
        tooth(
          u - 0.6 + j * 0.45,
          v * 0.38 + r() * v,
          h - 0.71,
          0.19 + r() * 0.37,
          0.19 + r() * 0.48,
          length,
          j === 1 ? vein : base(),
        );
      }
    }
    // Leave the collar, sightline and the walking surface clear. Upper formations grow from the wall,
    // low ones hug its face. Their silhouette changes too, even with the colour grade turned down.
    if (u > a + 0.83 && u < b - 0.83 && (i + id) % 2 === 0) {
      const top = Math.min(h - 0.3, 5.7);
      if (variant === 0) {
        for (let j = -1; j <= 1; j++) {
          const x = u + j * 0.47,
            high = top - 0.78 * r() - Math.abs(j) * 0.45;
          k.bar([x, 0, -0.13], [x, high, -0.13], 0.31, base(), 6);
          k.bar([x, high, -0.13], [x, high + 0.044, -0.13], 0.285, vein, 6);
          if (!j) k.bar([x - 0.1, high - 0.74, 0.158], [x + 0.04, high - 0.13, 0.158], 0.026, lip);
        }
      } else if (variant === 1) {
        const root = p(u - 0.32, top, 0.2),
          bottom = p(u + 0.32, 0.18, 0.12),
          edge = p(u + 0.04, top * 0.47, 0.245);
        g.tri(root, edge, p(u - 0.5, top * 0.57, -0.14), vein);
        g.tri(bottom, edge, p(u + 0.63, top * 0.62, -0.09), base());
        g.tri(root, edge, bottom, lip);
        tooth(u - 0.12, 0.41, top + 0.42, 0.19, 0.24, 1.62, vein);
      } else {
        const joint: Point = [u + 0.22, top * 0.55, 0.19];
        k.bar([u - 0.27, top + 0.4, 0.43], joint, 0.14, '#564331', 5);
        for (const sign of [-1, 1]) {
          const fork: Point = [u + sign * 0.39, 1.69, 0.16];
          k.bar(joint, fork, 0.088, '#66513b', 5);
          k.bar(fork, [u + sign * 0.63, 0.06, 0.13], 0.053, '#483d2c', 5);
          g.tri(p(...fork), p(u + sign * 0.49, 1.84, 0.26), p(u + sign * 0.66, 1.93, 0.17), vein);
        }
      }
    }
    rubble(u, 0.05, 0.62 + 0.52 * r(), 0.39 + 0.44 * r(), 0.18 + 0.6 * r());
    for (let j = 0; j < 6; j++) {
      const depth = 0.44 + r() * (tunnel ? 0.41 : 1.77);
      rubble(u + r() * 1.57 - 0.78, depth, 0.14 + 0.45 * r(), 0.18 + 0.39 * r(), 0.06 + 0.16 * r());
    }
  }
}
