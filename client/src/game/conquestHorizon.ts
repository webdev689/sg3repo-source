// Terrain silhouettes on the orbit projection. They describe the world's biome, never a mission route.
import type { Bounds, Paint, World, XY } from './conquestTypes.ts';

const skies: Record<string, readonly [string, string, string]> = {
  ocean: ['#0a2c47', '#a4e9df', '#225261'],
  spore: ['#112f39', '#e0dc98', '#286058'],
  storm: ['#111838', '#bdc8fb', '#373e65'],
  frost: ['#23446f', '#f2faff', '#688fab'],
  cinder: ['#331427', '#ffab68', '#852c32'],
  desert: ['#482736', '#ffd495', '#a45946'],
  crystal: ['#2d244d', '#eaafff', '#69518f'],
  gas: ['#46253d', '#ffd78f', '#aa5942'],
  raum: ['#151e3a', '#ea996d', '#633245'],
};

const { min, max, abs, cos, sin, round } = Math;

export function horizon(paint: Paint, world: World, { x, y, w, h }: Bounds) {
  if (h < 10 || w < 20) return;
  const { kind } = world;
  const [sky, air, rock] = skies[kind] ?? skies.storm!;
  let seed = (world.seed * 1597) >>> 0;
  const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const left = (t: number) => x + w * t;
  const base = (t: number) => y + h * t;
  const point = (a: number, b: number): XY => [left(a), base(b)];
  const sea = kind === 'ocean',
    lava = kind === 'cinder',
    forest = kind === 'spore';
  const sun = 0.65 + roll() * 0.13;
  const light = left(sun);
  const lens = min(h, w * 0.55);
  paint.gradient(x, y, w, h * 0.69, sky, air);
  paint.gradient(x, base(0.69), w, h * 0.31, rock, '#081827');
  paint.glow(light, base(0.34), lens * 0.33, air + 'ed');
  if (kind !== 'storm') paint.circle(light, base(0.34), lens * 0.099, '#fff7dae5');
  for (let i = 0; i < 24; i++) {
    const span = 0.013 + roll() * 0.19;
    paint.rect(left(roll() * (1 - span)), base(0.13 + roll() * 0.35), w * span, 1, air + '35');
  }

  if (kind === 'gas') {
    // Layered cloud decks and a vortex. Gas giants have no landing surface.
    for (let i = 0; i < 6; i++) {
      const bottom = base(0.53 + i * 0.08);
      paint.gradient(x, bottom, w, h * 0.07, i % 2 ? rock + 'bc' : '#ffedc484', sky + '0a');
    }
    let last = point(0.41, 0.64);
    for (let i = 1; i <= 68; i++) {
      const t = i / 68;
      const angle = t * Math.PI * 5.5;
      const next = point(0.41 + cos(angle) * t * 0.145, 0.64 + sin(angle) * t * 0.091);
      paint.line(...last, ...next, i < 30 ? sky + 'af' : rock + 'd6', h * (0.023 + t * 0.012));
      last = next;
    }
    paint.circle(left(0.41), base(0.64), lens * 0.031, '#ffdb9f');
  } else {
    if (kind === 'storm') {
      const bolt = [point(sun, 0.093), point(sun - 0.065, 0.322), point(sun - 0.016, 0.289), point(sun - 0.112, 0.585)];
      for (let i = 1; i < bolt.length; i++) {
        paint.line(...bolt[i - 1]!, ...bolt[i]!, '#b2cdff71', 4);
        paint.line(...bolt[i - 1]!, ...bolt[i]!, '#fbfaff', 1.4);
      }
    }

    // One phase per range keeps connected ridges. Only the small, local facets vary per vertex.
    const count = max(24, round(w * 0.19));
    const cold = kind === 'frost';
    for (let layer = 0; layer < 3; layer++) {
      const phase = roll() * 6.28;
      const ink = [rock + '96', rock, '#071724'][layer]!;
      const foot = layer === 2 || (!sea && !lava) ? 1 : 0.69;
      const ridge = (t: number) => {
        const shoulder = abs(t - 0.57) * (layer === 2 ? 0.55 : 0.27);
        const wave = 0.68 * cos(t * 11 + phase) + 0.32 * cos(t * 26 + phase);
        if (layer === 2 && (sea || lava)) return min(1, 1.055 - max(0, 0.32 - t, t - 0.69) * 1.35 + wave * 0.048);
        const rough = cold ? 0.13 : 0.056;
        let top = 0.545 + 0.162 * layer - shoulder + wave * (cold ? 0.186 : 0.099) + (roll() - 0.5) * rough;
        if (kind === 'desert') top = round(top * 10) / 10;
        return min(foot, max(0.21, top));
      };
      let last = ridge(0);
      for (let i = 1; i <= count; i++) {
        const a = (i - 1) / count,
          b = i / count,
          mid = (a + b) / 2;
        const top = ridge(b);
        const start = point(a, last),
          end = point(b, top);
        paint.triangle(start, end, point(a, foot), ink);
        paint.triangle(end, point(b, foot), point(a, foot), ink);
        if (cold && layer < 2 && min(last, top) < 0.49) {
          const drift = point(mid, max(last, top) + 0.025);
          paint.triangle(start, end, drift, air + 'df', air + 'be', air + '1f');
        }
        if ((forest || (sea && (b < 0.25 || b > 0.85))) && layer > 0) {
          const tip = min(last, top) - (0.045 + roll() * 0.17) * (layer === 1 ? 0.61 : 1);
          paint.triangle(start, point(mid + (roll() - 0.5) * 0.009, max(0.03, tip)), end, ink);
        }
        last = top;
      }

      if (layer === 1 && (kind === 'crystal' || kind === 'raum')) {
        for (let i = 0; i < 17; i++) {
          const tower = left(0.05 + i * 0.053),
            span = w * (0.016 + roll() * 0.035);
          const top = base(0.61 - roll() * 0.275);
          if (kind === 'crystal' && i % 4 === 1) {
            const peak: XY = [tower + span * 1.2, top - h * 0.087];
            const root: XY = [tower + span * 0.76, base(0.87)];
            paint.triangle([tower, top], peak, root, air, air, rock);
            paint.triangle(peak, [tower + span * 1.47, top + h * 0.174], root, air, rock, '#30204e');
            continue;
          }
          paint.rect(tower, top, span, base(0.866) - top, '#151831');
          paint.rect(tower, top, 1, base(0.73) - top, air + '86');
          if (i % 3) paint.rect(tower + span * 0.28, top + h * 0.052, span * 0.53, 1, air);
        }
      }
      if (layer === 1 && lava) {
        paint.gradient(x, base(0.69), w, h * 0.31, '#6a3031', '#240e1f');
        paint.rect(x, base(0.69), w, 1, '#ffb648');
        let last = point(0.52, 0.69);
        for (let step = 1; step <= 9; step++) {
          const next = point(0.5 + step * 0.018 * sin(step * 1.13) + (roll() - 0.5) * 0.072, 0.69 + step * 0.032);
          paint.line(...last, ...next, '#ff6325', 1 + h * step * 0.009);
          paint.line(...last, ...next, '#ffda76', 1 + h * step * 0.003);
          last = next;
        }
      }
      if (layer === 1 && sea) {
        const water = world.id === 'calyx' ? '#af465f' : air;
        paint.gradient(x, base(0.69), w, h * 0.31, water, '#294962');
        for (let i = 0; i < 32; i++) {
          const spread = 0.025 + roll() * 0.12;
          const span = 0.006 + roll() * 0.08;
          const start = sun + (roll() * 2 - 1) * spread - span * 0.5;
          paint.rect(left(start), base(0.702 + spread * 1.6), w * span, 1, '#fff5c5ad');
        }
      }
    }
  }
  for (let row = 2; row < h; row += 3) paint.rect(x, y + row, w, 1, '#02142425');
  paint.gradient(x, base(0.71), w, h * 0.29, '#06142100', '#030811a1');
  paint.rect(x, y, min(w * 0.3, 55), 1, air);
  paint.rect(x, y, 1, 9, air);
  paint.rect(x + w - 20, y + h - 1, 20, 1, air);
  paint.rect(x + w - 1, y + h - 9, 1, 9, air);
}
