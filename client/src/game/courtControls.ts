import { C, type Signal } from '../mission/arms/painter.ts';
import { drawFieldStrip, fieldCell, fieldPen, stripWidth } from '../mission/scene/gear.ts';
import { orbitalTab } from '../mission/scene/quickOrbitals.ts';
import { fontFamily, type Face } from '../platform/fonts.ts';
import type { UiMotion } from '../platform/uiMotion.ts';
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
  face: Face = 'Space',
  align: CanvasTextAlign = 'left',
) {
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.font = `${size}px ${fontFamily[face]}`;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, limit);
}

// The same cells own the artwork and hit regions, including on hybrid machines.
export function courtCommands(view: View, touch: boolean, pad: boolean) {
  const map = fieldCell(touch ? '' : pad ? 'VIEW' : 'TAB', 'DIRECTORY', C.ice);
  const commands = hubCommands(view, touch, pad, map);
  const { x, seam, pause } = commands;
  return { ...commands, directory: { ...pause, x, w: seam - x } };
}

/** Pause, after any cell of the place's own. */
export function hubCommands(view: View, touch: boolean, pad: boolean, own?: ReturnType<typeof fieldCell>) {
  const { left, top, w, h, scale } = courtStrip(view);
  const pause = fieldCell(touch ? '' : pad ? 'START' : 'P', 'PAUSE', C.cloud);
  const cells = own ? [own, pause] : [pause],
    width = stripWidth(cells),
    height = touch ? 29 : 24;
  const x = left + w - (width + 13) * scale,
    y = top + h - (height + 13) * scale;
  const hit = Math.max(44, height * scale),
    seam = own ? x + (own.width + 3) * scale : x;
  const bounds = { y: y + (height * scale - hit) / 2, h: hit };
  return {
    cells,
    width,
    height,
    x,
    y,
    scale,
    seam,
    pause: { ...bounds, x: seam, w: x + width * scale - seam },
  };
}

// Exit frames run after the rest of the HUD, so each part restores its own layout
// from the root transform. A control's hit box is always at its resting position.
export function hubParts(ctx: Ink, ratio: number, motion?: UiMotion) {
  return (name: string, offset: number, ink: () => void) => {
    const paint = () => {
      ctx.save();
      ctx.scale(ratio, ratio);
      ctx.imageSmoothingEnabled = false;
      ink();
      ctx.restore();
    };
    if (motion) motion.draw(ctx, name, paint, offset);
    else paint();
  };
}

export function hubActions(
  ctx: Ink,
  signal: Signal,
  controls: ReturnType<typeof hubCommands>,
  destination: 'VESSEL' | 'SOL COURT',
  travel: Box | null,
  holdKey: string,
  progress: number,
  part: ReturnType<typeof hubParts>,
) {
  const pen = fieldPen(ctx, signal);
  const { x, y, scale } = controls;
  part('commands', 4, () => {
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    drawFieldStrip(pen, controls);
  });
  if (!travel) return;
  part('travel', -4, () => {
    ctx.translate(travel.x, travel.y);
    ctx.scale(scale, scale);
    const width = Math.round(travel.w / scale);
    const height = Math.round(travel.h / scale);
    orbitalTab(pen, 0, 0, width, height, C.teal, destination, holdKey);
    if (progress > 0) {
      pen.box(5, height - 3, width - 10, 2, C.steel);
      pen.box(5, height - 3, (width - 10) * progress, 2, C.teal);
    }
  });
}
