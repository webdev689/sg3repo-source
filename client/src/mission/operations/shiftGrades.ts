// Keep the existing wall kits in local coordinates. Translate their vertices at the final drawing calls,
// including temporary effects on a ramp. Cache ownership and the camera remain on the real field renderer.
import type { G, Point } from '../render/g.ts';
import { black, dark, iron, steel } from '../wreck/kit.ts';
import type { ExpeditionPlan, Hall } from './expeditionPlan.ts';
import { amber, deck, ice, mouth, pair, plate, shale } from './shiftKit.ts';
import { elevation } from './shiftStrata.ts';

export function onDeck(view: G, plan: ExpeditionPlan): G {
  const up = (z: number) => elevation(plan, z);
  const raise = ([x, y, z]: Point): Point => [x, y + up(z), z];
  const calls: Pick<G, 'box' | 'rod' | 'tile' | 'tri' | 'quad' | 'glow' | 'light' | 'cache'> = {
    box: (x, y, z, ...rest) => view.box(x, y + up(z), z, ...rest),
    rod: (a, b, ...rest) => view.rod(raise(a), raise(b), ...rest),
    tile: (tex, a, b, c, d, uv, beyond) => view.tile(tex, raise(a), raise(b), raise(c), raise(d), uv, beyond),
    tri: (a, b, c, ...rest) => view.tri(raise(a), raise(b), raise(c), ...rest),
    quad: (a, b, c, d, col) => view.quad(raise(a), raise(b), raise(c), raise(d), col),
    glow: (x, y, z, ...rest) => view.glow(x, y + up(z), z, ...rest),
    light: (x, y, z, ...rest) => view.light(x, y + up(z), z, ...rest),
    cache: (...args) => view.cache(...args),
  };
  return Object.assign(Object.create(view) as G, calls);
}

// The land samples and these tiles break at precisely the same heights. Nothing flat bridges a ramp.
// Sparse ribs run across the grade, pipes and handrails follow it. No steps to catch a carried casualty.
export function incline(g: G, hall: Hall, plan: ExpeditionPlan, id: number) {
  const { x, z, h, d } = hall;
  const north = z - d / 2,
    south = z + d / 2;
  const breaks = plan.rises.filter((v) => v > north && v < south).reverse();
  const stops = [north, ...breaks, south];
  const cave = plan.site === 'cave';
  const marker = plan.site === 'wreck' ? amber : ice;
  const p = (u: number, y: number, v: number): Point => [x + u, deck + y, v];
  for (let j = 1; j < stops.length; j++) {
    const a = stops[j - 1]!,
      b = stops[j]!;
    const n = Math.ceil((b - a) / 2.8);
    for (let i = 0; i < n; i++) {
      const v = a + ((b - a) * i) / n,
        w = a + ((b - a) * (i + 1)) / n;
      for (const u of [-3, -1, 1]) {
        const variant = (i + id + u + 4) % 4;
        const skin = cave && u !== -1 ? shale(variant, plan.variant) : plate('deck', variant, 'edge');
        g.tile(skin, p(u, 0, v), p(u + 2, 0, v), p(u + 2, 0, w), p(u, 0, w));
      }
      g.quad(p(-mouth, h, w), p(mouth, h, w), p(mouth, h, v), p(-mouth, h, v), dark);
      for (const s of pair) {
        const edge = s * mouth;
        const rock = cave ? shale(i % 4, plan.variant) : plate('wall', id % 4, 'dim');
        g.tile(rock, p(edge, h, v), p(edge, h, w), p(edge, 0, w), p(edge, 0, v));
        const u = s * 2.85;
        g.rod(p(u, 0, v), p(u, h - 1.1, v), 0.13, iron);
        g.rod(p(u, h - 1.1, v), p(u * 0.58, h - 0.12, v), 0.16, steel);
        g.rod(p(s * 2.68, 1.02, v), p(s * 2.68, 1.02, w), 0.07, steel, 6);
        g.rod(p(s * 2.68, 1.02, v), p(u, 0.3, v), 0.055, black);
        g.rod(p(s * 2.15, 0.014, v), p(s * 2.15, 0.014, w), 0.024, marker);
        g.rod(p(s * 1.56, h - 0.38, v), p(s * 1.56, h - 0.38, w), 0.17, black, 6);
      }
      if (i % 2 === 0) {
        g.box(x, deck + h - 0.27, v, 3.5, 0.28, 0.38, iron);
        g.box(x, deck + h - 0.43, v, 2.55, 0.06, 0.17, marker);
      }
    }
  }
}
