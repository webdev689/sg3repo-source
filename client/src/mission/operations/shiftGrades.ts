// Keep the existing wall kits in local coordinates. Translate their vertices at the final drawing calls,
// including temporary effects on a ramp. Cache ownership and the camera remain on the real field renderer.
import type { G, Point } from '../render/g.ts';
import { black, copper, dark, iron, steel } from '../wreck/kit.ts';
import type { ExpeditionPlan, Hall } from './expeditionPlan.ts';
import { amber, deck, ice, mouth, pair, plate, shale, wallKit } from './shiftKit.ts';
import { stone } from './shiftCave.ts';
import { weather } from './shiftVistas.ts';
import { elevation } from './shiftStrata.ts';
import { dressPassage } from './shiftPassage.ts';

export function onDeck(view: G, plan: ExpeditionPlan, lamp?: G['light']): G {
  const up = (z: number) => elevation(plan, z);
  const raise = ([x, y, z]: Point): Point => [x, y + up(z), z];
  const calls: Pick<G, 'box' | 'rod' | 'tile' | 'tri' | 'quad' | 'glow' | 'light' | 'cache'> = {
    box: (x, y, z, ...rest) => view.box(x, y + up(z), z, ...rest),
    rod: (a, b, ...rest) => view.rod(raise(a), raise(b), ...rest),
    tile: (tex, a, b, c, d, uv, beyond) => view.tile(tex, raise(a), raise(b), raise(c), raise(d), uv, beyond),
    tri: (a, b, c, ...rest) => view.tri(raise(a), raise(b), raise(c), ...rest),
    quad: (a, b, c, d, col) => view.quad(raise(a), raise(b), raise(c), raise(d), col),
    glow: (x, y, z, ...rest) => view.glow(x, y + up(z), z, ...rest),
    light: (x, y, z, ...rest) => {
      if (lamp) lamp(x, y + up(z), z, ...rest);
      else view.light(x, y + up(z), z, ...rest);
    },
    cache: (...args) => view.cache(...args),
  };
  return Object.assign(Object.create(view) as G, calls);
}

// Grade sections share the same profile at adjoining ends. Furrows stay shallow up to
// shoulder height and the overhangs grow out of the high seam above the running lane.
type Section = (u: number, y: number, v: number) => Point;
function cut(
  g: G,
  p: Section,
  plan: ExpeditionPlan,
  s: number,
  v: number,
  w: number,
  h: number,
  bay: number,
  first: boolean,
  last: boolean,
) {
  const { faces, vein, lip } = stone(plan.variant);
  const fold = (at: number, i: number) => {
    const wave = Math.sin(i * 3.7 + s * 0.71);
    return [
      p(s * mouth, 0, at),
      p(s * (2.974 + wave * 0.043), 2.34 + wave * 0.37, at),
      p(s * (2.98 - wave * 0.058), 4.73 - wave * 0.28, at),
      p(s * (1.59 + wave * 0.64), h, at),
    ] as const;
  };
  const a = fold(v, bay),
    b = fold(w, bay + 1);
  // The corners return to the jambs. No exposed back face at the first or last facet.
  if (first) g.tri(a[2], a[3], p(s * mouth, h, v), faces[0]);
  if (last) g.tri(b[2], b[3], p(s * mouth, h, w), faces[0]);
  for (let i = 0; i < 3; i++) {
    g.tile(shale((bay + i) % 4, plan.variant), a[i + 1]!, b[i + 1]!, b[i]!, a[i]!);
  }
  const mid = (v + w) / 2;
  const point = p(s * (0.94 + 0.64 * Math.sin(bay + s)), 4.62 + 0.33 * (bay % 4), mid);
  g.tri(a[2], b[2], point, faces[0]);
  g.tri(a[3], a[2], point, faces[4]);
  g.tri(b[2], b[3], point, faces[1]);
  g.tri(a[3], point, b[3], faces[5]);
  g.rod(a[2], point, 0.052, vein);
  if (bay % 2 === 0) {
    const seam = p(2.897 * s, 2.41, mid);
    g.tri(a[2], b[1], seam, faces[3]);
    g.tri(a[1], seam, a[2], vein);
    g.rod(p(2.911 * s, 1.4, mid - 0.29), seam, 0.028, lip);
  }
}

// Lower armour, the service belt and the weathered upper plates have separate seams.
// A damaged stretcher way carries lashings. Refrigerated galleries carry cooling fins.
function lining(g: G, p: Section, plan: ExpeditionPlan, s: number, v: number, w: number, h: number, bay: number) {
  const cold = plan.site === 'derelict';
  const seam = s * mouth;
  const panel = (bottom: number, top: number, j: number) => {
    const lit = j === 0 && bay % 3 === 1;
    const tex = plate('wall', (bay + 2 * j + s + 1) % 4, lit ? (cold ? 'pool' : 'ember') : j === 2 ? 'edge' : 'dim');
    g.tile(tex, p(seam, top, v), p(seam, top, w), p(seam, bottom, w), p(seam, bottom, v));
  };
  panel(0, 2.93, 0);
  panel(2.93, 5.34, 1);
  panel(5.34, h, 2);
  const band = (x: number, y: number, width: number, c: string) => {
    g.quad(p(s * x, y, v), p(s * x, y, w), p(s * x, y + width, w), p(s * x, y + width, v), c);
  };
  band(2.959, 0.04, 0.39, dark);
  band(2.933, 0.41, 0.073, iron);
  band(2.941, 2.62, 0.61, black);
  const tone = weather(plan)[0];
  band(2.928, 2.68, 0.076, bay % 3 === 1 ? tone : cold ? steel : copper);
  const mid = (v + w) / 2;
  if (cold) {
    for (let j = -2; j <= 2; j++) {
      const z = mid + (w - v) * j * 0.135;
      g.quad(
        p(2.896 * s, 2.83, z),
        p(2.896 * s, 2.83, z + 0.081),
        p(2.896 * s, 3.13, z + 0.167),
        p(2.896 * s, 3.13, z + 0.086),
        steel,
      );
    }
    g.rod(p(s * 2.84, 5.36, v), p(s * 2.84, 5.36, w), 0.16, steel, 6);
  } else {
    g.rod(p(s * 2.93, 3.22, v), p(s * 2.93, 5.38, w), 0.092, copper);
    g.rod(p(s * 2.922, 5.34, v), p(s * 2.922, 5.34, w), 0.082, black);
    if (bay % 2 === 1) {
      g.quad(
        p(2.916 * s, 2.8, v + 0.12),
        p(2.916 * s, 2.8, mid),
        p(2.916 * s, 3.09, mid),
        p(2.916 * s, 3.09, v + 0.12),
        iron,
      );
      g.rod(p(s * 2.884, 2.94, v + 0.19), p(s * 2.884, 2.94, mid - 0.068), 0.046, tone);
    }
  }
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
  let bay = id;
  for (let j = 1; j < stops.length; j++) {
    const a = stops[j - 1]!,
      b = stops[j]!;
    const n = Math.ceil((b - a) / 2.8);
    const rise = Math.sign(elevation(plan, b) - elevation(plan, a));
    for (let i = 0; i < n; i++, bay++) {
      const v = a + ((b - a) * i) / n,
        w = a + ((b - a) * (i + 1)) / n;
      for (const u of [-3, -1, 1]) {
        const variant = (bay + u + 4) % 4;
        const light = u !== -1 ? 'edge' : bay % 3 === 1 ? (plan.site === 'wreck' ? 'ember' : 'pool') : 'dim';
        const skin = cave && u !== -1 ? shale(variant, plan.variant) : plate('deck', variant, light);
        g.tile(skin, p(u, 0, v), p(u + 2, 0, v), p(u + 2, 0, w), p(u, 0, w));
      }
      const ceiling = cave ? shale(bay % 4, plan.variant) : plate('roof', 0, 'edge');
      g.tile(ceiling, p(-mouth, h, w), p(mouth, h, w), p(mouth, h, v), p(-mouth, h, v));
      for (const s of pair) {
        if (cave) cut(g, p, plan, s, v, w, h, bay, j === 1 && i === 0, j === stops.length - 1 && i === n - 1);
        else lining(g, p, plan, s, v, w, h, bay);
        const u = s * 2.892;
        g.rod(p(u, 1.02, v), p(u, 1.02, w), 0.057, steel, 6);
        g.rod(p(u, 1.02, v), p(s * 3.015, 0.36, v), 0.056, black);
        const line = s * 2.26;
        g.quad(
          p(line - 0.035, 0.016, v),
          p(line + 0.035, 0.016, v),
          p(line + 0.035, 0.016, w),
          p(line - 0.035, 0.016, w),
          marker,
        );
        // The climbing treads angle uphill from either direction. The bright outer clips
        // echo the handrail couplings at the head and foot of the slope.
        if (rise) {
          for (const t of [0.29, 0.66]) {
            const at = v + (w - v) * t,
              near = at + rise * 0.15;
            const from = s * 1.09,
              to = s * 2.05;
            g.quad(
              p(from, 0.016, near),
              p(to, 0.016, at),
              p(to, 0.016, at + 0.103),
              p(from, 0.016, near + 0.103),
              iron,
            );
            g.quad(
              p(from, 0.016, near),
              p(to, 0.016, at),
              p(to, 0.016, at - 0.051),
              p(from, 0.016, near - 0.051),
              dark,
            );
          }
        }
      }
    }
    for (const s of pair) {
      const clip = (at: number) => {
        g.box(x + 2.927 * s, deck + 1.02, at, 0.18, 0.18, 0.17, iron);
        g.box(x + 2.85 * s, deck + 1.02, at, 0.027, 0.113, 0.059, marker);
      };
      clip(a === north ? a + 0.12 : a);
      if (b === south) clip(b - 0.12);
    }
  }
  dressPassage(
    wallKit(g, x, z),
    hall,
    plan,
    id,
    breaks.map((v) => v - z),
  );
}
