// Colour returning from the open sky and the local lamp. The gun itself is already shaded.
// Keep the quietest sky channel at zero so a neutral sky leaves the approved art alone.
import type { Point } from '../render/g.ts';

const black: Point = [0, 0, 0];
const bounce = new Map<number, Point>();

export function reflected(sky: number | undefined, lamp: Point | undefined): Point {
  if (!sky) return lamp ?? black;
  let cast = bounce.get(sky);
  if (!cast) {
    const r = sky >>> 16,
      g = (sky >> 8) & 255,
      b = sky & 255;
    const low = Math.min(r, g, b);
    cast = [(r - low) / 216, (g - low) / 216, (b - low) / 216];
    if (bounce.size >= 128) bounce.clear();
    bounce.set(sky, cast);
  }
  if (!lamp || lamp[0] + lamp[1] + lamp[2] === 0) return cast;
  return [Math.min(1, cast[0] + lamp[0]), Math.min(1, cast[1] + lamp[1]), Math.min(1, cast[2] + lamp[2])];
}

let last = -1,
  colour = '';
// One bounded composite inside the gun's existing 192 by 108 plate. No second gun sheet,
// pixel readback, reticle tint or new screen layer. Cache the CSS ink between exposures.
export function glint(g: OffscreenCanvasRenderingContext2D, light: Point, x: number, y: number, w: number, h: number) {
  const [r, green, b] = light;
  const peak = Math.max(r, green, b);
  if (peak < 0.018) return;
  const step = 15 / peak;
  const key =
    (Math.round(r * step) << 12) |
    (Math.round(green * step) << 8) |
    (Math.round(b * step) << 4) |
    Math.round(peak * 15);
  if (key !== last) {
    last = key;
    colour = '#' + (key >>> 4).toString(16).padStart(3, '0');
  }
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.16 * peak;
  g.fillStyle = colour;
  g.fillRect(x, y, w, h);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}
