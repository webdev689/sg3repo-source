// The 1× glass carries its own registration mark. Split it off once when the weapon sheet opens, before the
// sight is composited over a burst. The three fine posts belong on the mission overlay, after the cel is enlarged.
import type { GunAtlas, Tile } from './firearmAtlas.ts';

type Pen = OffscreenCanvasRenderingContext2D;
type Pane = { strip: OffscreenCanvas; top: number; w: number; h: number; x: number; y: number };
export type Reflex = ReadonlyMap<Tile, Pane>;

// In a 12 × 12 sample of the pane, only the dot is opaque. Its four pixels can become nine in a turned frame.
// Reject a cropped or ambiguous mark instead of erasing hardware. Reuse the original glass, including its alpha.
function liftDot(patch: ImageData) {
  const { data, width: w, height: h } = patch;
  let left = w,
    right = -1,
    top = h,
    bottom = -1,
    count = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (data[4 * (y * w + x) + 3] !== 255) continue;
      count++;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  if (count < 4 || left < 1 || top < 1 || right >= w - 1 || bottom >= h - 1) return;
  if (right - left < 1 || right - left > 2 || bottom - top < 1 || bottom - top > 2) return;
  const glass = 4 * ((top - 1) * w + left);
  if (!data[glass + 3]) return;
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      const i = 4 * (y * w + x);
      if (data[i + 3] === 255) data.copyWithin(i, glass, glass + 4);
    }
  return [(left + right + 1) / 2, (top + bottom + 1) / 2] as const;
}

export function prepareReflex(sheet: ImageBitmap, gun: GunAtlas[string]): Reflex {
  const panes = new Map<Tile, Pane>();
  // Position 0 is integral to the gun. Among fitted sights only the reflex is 1×, even in Rouge's reordered table.
  const view = gun.views.find((v, i) => i > 0 && v.zoom === 1 && v.optic);
  if (!view?.optic) return panes;
  const tiles = [view.optic.aim, ...view.optic.shot[1]];
  const width = Math.max(...tiles.map((tile) => (tile ? gun.at[tile[0]]![2] : 0)));
  const height = tiles.reduce((sum, tile) => sum + (tile ? gun.at[tile[0]]![3] : 0), 0);
  if (!width || !height) return panes;
  const strip = new OffscreenCanvas(width, height);
  const g = strip.getContext('2d', { willReadFrequently: true });
  if (!g) return panes;
  let top = 0;
  tiles.forEach((tile, i) => {
    if (!tile) return;
    const [u, v, w, h] = gun.at[tile[0]]!;
    // The pistol already contains its rotation. The bore locates the search window, never the final aim point.
    const kick = i && view.turns ? view.kick[0][1][i - 1] : undefined;
    const x = 96 + (kick?.[0] ?? 0) - 6;
    const y = (view.turns ? 62 : 54) + (kick?.[1] ?? 0) - 6;
    const col = x - tile[1],
      row = y - tile[2];
    if (col < 0 || row < 0 || col + 12 > w || row + 12 > h) return;
    g.drawImage(sheet, u, v, w, h, 0, top, w, h);
    const patch = g.getImageData(col, top + row, 12, 12);
    const mark = liftDot(patch);
    if (mark) {
      g.putImageData(patch, col, top + row);
      panes.set(tile, { strip, top, w, h, x: x + mark[0], y: y + mark[1] });
    }
    top += h;
  });
  return panes;
}

export function drawPosts(ctx: Pen, pane: Pane, dx: number, dy: number) {
  ctx.save();
  ctx.translate(pane.x + dx, pane.y + dy);
  ctx.scale(0.25, 0.25);
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-4, 0);
  ctx.moveTo(4, 0);
  ctx.lineTo(10, 0);
  ctx.moveTo(0, 4);
  ctx.lineTo(0, 7.5);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(27,5,8,0.60)';
  ctx.stroke();
  ctx.lineWidth = 1.08;
  ctx.strokeStyle = '#ff493b';
  ctx.stroke();
  ctx.beginPath();
  ctx.restore();
}
