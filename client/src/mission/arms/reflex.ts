// A sight is drawn at overlay precision. All distances are in the camera's 192 x 108 units,
// measured from the aim ray, never from highlights or opaque pixels in an atlas.
import type { Foundry } from '../../platform/armory.ts';
export type Mark = 'point' | 'fork' | 'chevron' | 'ring' | 'cross';
export interface SightOptions {
  mark?: Mark;
  colour?: string;
  size?: number;
}
export type Pen = OffscreenCanvasRenderingContext2D;
export const dark = '#080d14';
export function line(g: Pen, c: string, w: number, ...points: number[]) {
  g.beginPath();
  g.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.strokeStyle = c;
  g.lineWidth = w;
  g.stroke();
}
export function face(g: Pen, c: string, ...points: number[]) {
  g.beginPath();
  g.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i]!, points[i + 1]!);
  g.closePath();
  g.fillStyle = c;
  g.fill();
}
export function arc(g: Pen, c: string, r: number, w: number, from = 0, to = 2 * Math.PI) {
  g.beginPath();
  g.arc(0, 0, r, from, to);
  g.strokeStyle = c;
  g.lineWidth = w;
  g.stroke();
}
function point(g: Pen, c: string, r: number) {
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fillStyle = c;
  g.fill();
}
// An interrupted centre keeps a small target visible. The under-stroke keeps a mark legible against sky.
export function mark(g: Pen, style: Mark, tint: string, tuning?: SightOptions) {
  const type = tuning?.mark ?? style;
  const colour = tuning?.colour ?? tint;
  g.save();
  const scale = Math.min(1.65, Math.max(0.6, tuning?.size ?? 1));
  g.scale(scale, scale);
  const edge = '#080b12ce';
  if (type === 'point') {
    point(g, edge, 1.04);
    point(g, colour, 0.64);
  } else if (type === 'ring') {
    arc(g, edge, 3.55, 0.94);
    arc(g, colour, 3.55, 0.38);
    point(g, edge, 0.84);
    point(g, colour, 0.49);
  } else {
    for (const outline of [true, false]) {
      const c = outline ? edge : colour;
      const w = outline ? 1.05 : 0.47;
      if (type === 'chevron') line(g, c, w, -3.2, 3, 0, 0, 3.2, 3);
      else {
        line(g, c, w, -4, 0, -1.35, 0);
        line(g, c, w, 1.35, 0, 4, 0);
        line(g, c, w, 0, 1.35, 0, 3.6);
        if (type === 'cross') line(g, c, w, 0, -4, 0, -1.35);
      }
    }
    if (type === 'cross') point(g, colour, 0.36);
  }
  g.restore();
}

export function projection(g: Pen, maker: Foundry, accent: string) {
  // The four stock handguns keep their R5 visual cues and leave the slide fully visible.
  switch (maker) {
    case 'Crimson':
      for (let j = 0; j < 4; j++) {
        const a = Math.PI * (j / 2 + 0.1);
        arc(g, '#142129', 5.4, 1.2, a, a + 0.95);
        arc(g, '#e1f5f7', 5.4, 0.55, a, a + 0.95);
      }
      break;
    case 'Dorset':
      for (const k of [-1, 1]) {
        line(g, dark, 1.7, k * 5.4, 2, k * 8, 2);
        line(g, '#e2ecf1', 0.85, k * 5.4, 2, k * 8, 2);
      }
      break;
    case 'Jovian':
      for (const k of [-1, 1]) {
        line(g, dark, 1.65, k * 3, -4, k * 5.3, -4, k * 8, -1, k * 7, 1);
        line(g, accent, 0.77, k * 3, -4, k * 5.3, -4, k * 8, -1, k * 7, 1);
      }
      break;
    case 'Saturnian':
      for (const k of [-1, 1]) {
        line(g, dark, 1.45, k * 8, -3, k * 5.5, 0, k * 3.5, 2.4);
        line(g, accent, 0.68, k * 8, -3, k * 5.5, 0, k * 3.5, 2.4);
      }
  }
}
