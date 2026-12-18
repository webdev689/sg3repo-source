// The 2D layer's few primitives and colours (`paint.js`), which the HUD, the vault's meter, the director and the
// touch controls all draw with. The fade and the vignette cover the whole screen, as they covered the reference's view.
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
  font = 'DM',
) {
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = col;
  ctx.font = size + 'px ' + font + ', sans-serif';
  ctx.fillText(s, x, y);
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

/** The darkened corners, stretched from the reference's view over the screen. */
export function vignette(k = 0.6) {
  ctx.save();
  ctx.scale(edge.w / 768, edge.h / 432);
  const grad = ctx.createRadialGradient(384, 198, 92, 384, 216, 454);
  grad.addColorStop(0, '#07101a00');
  grad.addColorStop(0.62, '#05102213');
  grad.addColorStop(1, 'rgba(2,4,10,' + k + ')');
  rect(0, 0, 768, 432, grad);
  ctx.restore();
}
