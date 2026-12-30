// The beacon and the strike share one instrument just above the field prompt.
import { ordnanceIcon, pieceOf } from '../../platform/ordnance.ts';
import { fieldRail } from '../arms/hud.ts';
import { C } from '../arms/painter.ts';
import { fieldMotion } from '../hudMotion.ts';
import { text } from './draw.ts';
import { ctx, edge, touchMode } from './frame.ts';
import { fieldPen } from './gear.ts';
import { fieldLane } from './prompt.ts';
import { clamp } from './shared.ts';

export const deploymentTop = 331;

/** The same beveled glass and lit edge as the field controls. */
export function callPlate(x: number, y: number, width: number, height: number, tone: string) {
  const pen = fieldPen(ctx, { glyphs: {} });
  pen.bevel(x, y, width, height, 5, C.ink, C.glass, true);
  pen.box(x + 6, y + 1, Math.min(25, width - 12), 1, tone);
  return pen;
}

interface Deployment {
  slot: number;
  state: string;
  tone: string;
  left: string;
  full: number;
  vessel?: ImageBitmap | null;
  urgent?: boolean;
}

export function drawDeployment({ slot, state, tone, left, full, vessel, urgent }: Deployment) {
  const piece = pieceOf(slot);
  if (!piece) return;
  const lane = fieldLane(edge, touchMode);
  const width = clamp(lane.right - lane.left, 1, 230);
  const origin = Math.round(clamp(lane.center - width / 2, lane.left, lane.right - width));
  const scale = width / 230;
  const paint = () => {
    ctx.save();
    ctx.translate(origin, deploymentTop + edge.b + Math.round(31 * (1 - scale)));
    if (scale !== 1) ctx.scale(scale, scale);
    const pen = callPlate(0, 0, 230, 31, tone);
    const bay = vessel ? 52 : 30;
    pen.bevel(4, 4, bay, 23, 3, C.steel, C.night);
    if (vessel) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(5, 5, 50, 21);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      // The live hull is lit for the sky. The second pass keeps it legible at this size.
      ctx.drawImage(vessel, 0.6, 0, 61, 30.5);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(vessel, 0.6, 0, 61, 30.5);
      ctx.restore();
    } else ordnanceIcon(pen, piece.id, 11, 9, piece.tint);
    const start = bay + 10;
    text(piece.name.toUpperCase(), start, 12, 12, C.hot, 'left', 'Barlow');
    text(state, start, 22, 10, tone, 'left', 'Space');
    if (left) {
      const label = left === 'READY' || left === 'WAIT';
      pen.bevel(175, 4, 50, 18, 3, C.steel, C.night);
      text(left, 200, 17, label ? 10 : 12, label ? tone : C.ice, 'center', label ? 'Space' : 'DM');
    }
    fieldRail(pen, start, 24, 220 - start, 4, clamp(full), tone, C.ice, tone);
    ctx.restore();
  };
  if (urgent) {
    // A danger cue must never fade in, or linger after a soldier gets clear.
    fieldMotion.forget('support');
    paint();
  } else fieldMotion.draw(ctx, 'support', paint, 3);
}
