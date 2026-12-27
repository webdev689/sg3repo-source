// Loose limestone follows the seams around each passage. Broad fluted overhangs stop well above the eye.
// Broken fragments spread out onto the deck, where the collision hull stays smooth under the squad's feet.
import type { Point } from '../render/g.ts';
import { tint } from '../wreck/kit.ts';
import { random } from './land.ts';
import type { Kit } from './shiftKit.ts';

export function fault(k: Kit, a: number, b: number, h: number, id: number, tunnel: boolean) {
  const { g, p } = k,
    r = random(id + 13719);
  const n = Math.ceil((b - a) / 1.81);
  const colours = ['#42403f', '#4b4742', '#5e534b', '#413536', '#36373c', '#565257'];
  const base = () => colours[Math.floor(r() * colours.length)]!;
  const tooth = (u: number, v: number, y: number, w: number, d: number, height: number, hue: string) => {
    const angle = r() * Math.PI,
      s = 5;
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
          j === 1 ? '#446e72' : base(),
        );
      }
    }
    rubble(u, 0.05, 0.62 + 0.52 * r(), 0.39 + 0.44 * r(), 0.18 + 0.6 * r());
    for (let j = 0; j < 6; j++) {
      const depth = 0.44 + r() * (tunnel ? 0.41 : 1.77);
      rubble(u + r() * 1.57 - 0.78, depth, 0.14 + 0.45 * r(), 0.18 + 0.39 * r(), 0.06 + 0.16 * r());
    }
  }
}
