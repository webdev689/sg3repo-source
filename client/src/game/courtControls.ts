import { C, type Signal } from '../mission/arms/painter.ts';
import { drawFieldStrip, fieldCell, fieldPen, stripWidth } from '../mission/scene/gear.ts';
import { orbitalTab } from '../mission/scene/quickOrbitals.ts';
import type { View } from '../platform/messages.ts';
import { courtStrip, type Box } from './courtDirectory.ts';
type Ink = OffscreenCanvasRenderingContext2D;
export function label(
  ctx: Ink,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  limit: number,
  face = 'DM',
  align: CanvasTextAlign = 'left',
) {
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.font = `${size}px ${face}, sans-serif`;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, limit);
}

// The same cells own the artwork and hit regions, including on hybrid machines.
export function courtCommands(view: View, touch: boolean, pad: boolean) {
  const { left, top, w, h, scale } = courtStrip(view);
  const map = fieldCell(touch ? '' : pad ? 'VIEW' : 'TAB', 'DIRECTORY', C.ice);
  const pause = fieldCell(touch ? '' : pad ? 'START' : 'P', 'PAUSE', C.cloud);
  const cells = [map, pause],
    width = stripWidth(cells),
    height = touch ? 29 : 24;
  const x = left + w - (width + 13) * scale,
    y = top + h - (height + 13) * scale;
  const hit = Math.max(44, height * scale),
    seam = x + (map.width + 3) * scale;
  const bounds = { y: y + (height * scale - hit) / 2, h: hit };
  return {
    cells,
    width,
    height,
    x,
    y,
    scale,
    directory: { ...bounds, x, w: seam - x },
    pause: { ...bounds, x: seam, w: x + width * scale - seam },
  };
}

export function cityActions(
  ctx: Ink,
  signal: Signal,
  controls: ReturnType<typeof courtCommands>,
  vessel: Box | null,
  holdKey: string,
  progress: number,
) {
  const pen = fieldPen(ctx, signal);
  const { x, y, scale } = controls;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  drawFieldStrip(pen, controls);
  ctx.restore();
  if (!vessel) return;
  ctx.save();
  ctx.translate(vessel.x, vessel.y);
  ctx.scale(scale, scale);
  const width = Math.round(vessel.w / scale);
  const height = Math.round(vessel.h / scale);
  orbitalTab(pen, 0, 0, width, height, C.teal, 'VESSEL', holdKey);
  if (progress > 0) {
    pen.box(5, height - 3, width - 10, 2, C.steel);
    pen.box(5, height - 3, (width - 10) * progress, 2, C.teal);
  }
  ctx.restore();
}
