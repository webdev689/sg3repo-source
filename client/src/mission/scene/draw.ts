// The 2D layer's few primitives and colours (`paint.js`), which the HUD, the vault's meter, the director and the
// touch controls all draw with. The fade and the vignette cover the whole screen, as they covered the reference's view,
// and the title's picture covers it, a soft copy filling what it leaves.
import { fontFamily, type Face } from '../../platform/fonts.ts';
import { fieldMotion } from '../hudMotion.ts';
import { ctx, edge } from './frame.ts';
import { clamp } from './shared.ts';

export const white = '#f3eee0',
  ice = '#8ededa',
  gold = '#f5bf75',
  ink = '#0a1019',
  red = '#f87559';

/** A filled rectangle. */
export const rect = (x: number, y: number, w: number, h: number, col: string | CanvasGradient) => {
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w, h);
};

/** A line of text, in one of the three faces: `DM`, `Space` or `Barlow`. */
export function text(
  s: string,
  x: number,
  y: number,
  size = 10,
  col = white,
  align: CanvasTextAlign = 'left',
  font: Face = 'DM',
) {
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = col;
  ctx.font = size + 'px ' + fontFamily[font];
  ctx.fillText(s, x, y);
}

/** A label above a vehicle or supplies. Only its opacity survives to the next projection. */
export function groundLabel(key: string, name: string, x: number, top: number, showing: boolean) {
  const wide = name.length * 6 + 16;
  const y = Math.max(90 + edge.t, top);
  const room = Math.min(x + wide / 2, edge.w - x + wide / 2, edge.h - y + 15);
  if (room <= 0) return;
  const alpha = fieldMotion.marker(key, showing, room);
  if (!alpha) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  rect(x - wide / 2, y - 15, wide, 15, '#07131eef');
  rect(x - wide / 2, y - 15, 2, 15, '#79f2d6');
  text(name, x + 1, y - 4.4, 10, white, 'center');
  ctx.restore();
}

/** The whole layer veiled in `col` by `f`. */
export function fade(f: number, col = '#04070d') {
  if (f > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(f);
    rect(0, 0, edge.w, edge.h, col);
    ctx.restore();
  }
}

type Pen = OffscreenCanvasRenderingContext2D;
const stills = new Map<string, { key: string; canvas: OffscreenCanvas }>();

/** Draws what `paint` paints in the box `x`, `y`, `w`, `h` of a layer that is moved and scaled but not turned. It is
 *  painted once into the layer's own pixels, `spill` of them more on each side for a shadow, and painted again only
 *  when its `state` or where the layer puts it changes. The layer keeps one picture under each `name`. */
export function still(
  name: string,
  state: unknown,
  [x, y, w, h]: readonly [number, number, number, number],
  spill: number,
  paint: (pen: Pen) => void,
) {
  const { a, d, e, f } = ctx.getTransform();
  const left = Math.floor(a * x + e) - spill,
    top = Math.floor(d * y + f) - spill,
    wide = Math.ceil(a * (x + w) + e) + spill - left,
    high = Math.ceil(d * (y + h) + f) + spill - top;
  const key = [state, a, d, e - left, f - top, wide, high].join();
  let own = stills.get(name);
  if (own?.key !== key) {
    const pen = new OffscreenCanvas(wide, high).getContext('2d')!;
    pen.setTransform(a, 0, 0, d, e - left, f - top);
    pen.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
    paint(pen);
    own = { key, canvas: pen.canvas };
    stills.set(name, own);
  }
  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(own.canvas, left, top);
  ctx.restore();
}

/** The darkened corners, stretched from the reference's view over the screen. They are a still, since a machine without
 *  a graphics card is slow to fill the screen with a gradient. */
export function vignette(k = 0.6) {
  ctx.save();
  ctx.scale(edge.w / 768, edge.h / 432);
  still('vignette', k, [0, 0, 768, 432], 0, (pen) => {
    const grad = pen.createRadialGradient(384, 198, 92, 384, 216, 454);
    grad.addColorStop(0, '#07101a00');
    grad.addColorStop(0.62, '#05102213');
    grad.addColorStop(1, 'rgba(2,4,10,' + k + ')');
    pen.fillStyle = grad;
    pen.fillRect(0, 0, 768, 432);
  });
  ctx.restore();
}

/** Where the title's 768×432 picture is drawn, as the opening's `#picture` is: grown to cover the screen, but never
 *  cut by more than 7.5% of its height at the top and the bottom, or 5% of its width at each side, so the film's
 *  captions, the logo and its start stay whole. */
export function titleBox() {
  const fit = Math.min(edge.w / 768, edge.h / 432);
  const most = edge.w / edge.h > 16 / 9 ? fit / 0.85 : fit / 0.9;
  const scale = Math.min(Math.max(edge.w / 768, edge.h / 432), most);
  return { x: (edge.w - 768 * scale) / 2, y: (edge.h - 432 * scale) / 2, w: 768 * scale, h: 432 * scale };
}

let glow: OffscreenCanvasRenderingContext2D | null = null;

/** A soft, dim copy of `picture` covering the screen where `box` leaves it bare, as the opening's `#glow` does: shrunk
 *  to 32×18 and drawn back up smoothed, a blur for the cost of a tiny copy, dimmed toward the stage's colour. */
export function surround(picture: CanvasImageSource, box: ReturnType<typeof titleBox>) {
  if (box.x <= 0 && box.y <= 0) return;
  glow ??= new OffscreenCanvas(32, 18).getContext('2d');
  if (!glow) return;
  glow.drawImage(picture, 0, 0, 32, 18);
  const scale = Math.max(edge.w / 768, edge.h / 432);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(glow.canvas, (edge.w - 768 * scale) / 2, (edge.h - 432 * scale) / 2, 768 * scale, 432 * scale);
  ctx.restore();
  rect(0, 0, edge.w, edge.h, '#050a1161');
}
