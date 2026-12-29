// The luminous centre is drawn on the aim ray after weather. Widths are in the
// 192 x 108 camera, so the same stepped core survives zoom and a turning slide.
import { face, mark, type Pen, type SightOptions } from './reflex.ts';
import type { Sight } from './sights.ts';

function pixel(g: Pen, colour: string, x: number, y: number, w: number, h: number) {
  face(g, colour, x, y, x + w, y, x + w, y + h, x, y + h);
}

// A square core with clipped corners, a dark key line for bright skies and
// three low-opacity steps of spill. No per-frame blur or lighting of the gun.
function light(g: Pen, colour: string, r: number, alpha: number) {
  g.globalAlpha = alpha;
  const c = r * 0.55;
  face(g, colour, -c, -r, c, -r, c, -c, r, -c, r, c, c, c, c, r, -c, r, -c, c, -r, c, -r, -c, -c, -c);
}

function indices(g: Pen, s: Sight, tint: string) {
  const key = '#0b1019d9';
  for (const sign of [-1, 1]) {
    const tick = (d: number, y: number, w: number, h: number) => {
      const x = sign * d - w / 2;
      pixel(g, key, x - 0.23, y - 0.23, w + 0.46, h + 0.46);
      pixel(g, tint, x, y, w, h);
    };
    if (s.kind === 'reflex') {
      tick(3.75, -0.23, 1.45, 0.46);
    } else if (s.kind === 'optic' && s.maker === 'Crimson') {
      for (let i = 0; i < 4; i++) {
        tick(1.05 + i * 0.85, -3.05 + i * 0.8, 0.86, 0.78);
        tick(1.05 + i * 0.85, 2.27 - i * 0.8, 0.86, 0.78);
      }
    } else if (s.kind === 'optic' && s.maker === 'Saturnian') {
      for (let i = 0; i < 4; i++) tick(1.35 + i * 0.8, 2.55 + i * 0.8, 0.8, 0.8);
    } else if (s.maker === 'Dorset' && (s.kind === 'optic' || s.kind === 'scope')) {
      for (let i = 0; i < 4; i++) tick(0.95 + i * 0.8, 0.65 + i * 0.8, 0.82, 0.8);
    }
  }
}

export function emitter(g: Pen, s: Sight, tint: string, options?: SightOptions) {
  const colour = options?.colour ?? tint;
  const scale = Math.min(1.65, Math.max(0.6, options?.size ?? 1));
  g.save();
  g.scale(scale, scale);
  light(g, colour, 3.2, 0.07);
  light(g, colour, 2.25, 0.14);
  light(g, colour, 1.55, 0.26);
  g.globalAlpha = 1;
  if (!options?.mark) indices(g, s, colour);
  if (!options?.mark || options.mark === 'point') {
    light(g, '#0b1019', 1.04, 0.8);
    light(g, colour, 0.79, 1);
    pixel(g, '#fffce7', -0.32, -0.32, 0.64, 0.64);
  } else {
    // A selected open mark must stay open, even on top of a long sight's ladder.
    g.restore();
    mark(g, options.mark, colour, options);
    return;
  }
  g.restore();
}
