// Common marks for the projected glass, in the same logical pixels as the field HUD.
import { rect, text } from './draw.ts';
import { ctx } from './frame.ts';

export const glow = '#85f8db',
  paper = '#f0f6f2',
  muted = '#a3bdca',
  night = '#06121e',
  amber = '#ffd082';

export function cut(x: number, y: number, width: number, height: number, corner: number, fill: string, rim?: string) {
  cutOn(ctx, x, y, width, height, corner, fill, rim);
}

// Sol Court draws to a separate canvas without binding a combat frame.
export function cutOn(
  ctx: OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  corner: number,
  fill: string | CanvasGradient,
  rim?: string,
) {
  ctx.beginPath();
  ctx.moveTo(x + corner, y);
  ctx.lineTo(x + width - corner, y);
  ctx.lineTo(x + width, y + corner);
  ctx.lineTo(x + width, y + height - corner);
  ctx.lineTo(x + width - corner, y + height);
  ctx.lineTo(x + corner, y + height);
  ctx.lineTo(x, y + height - corner);
  ctx.lineTo(x, y + corner);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (rim) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = rim;
    ctx.stroke();
  }
}

// Arrow caps use pixels so they match the quick-call keys on every platform.
export function cap(key: string, x: number, y: number, tint = paper) {
  const w = key.length === 1 ? 16 : key.length === 2 ? 21 : 28;
  cut(x - w / 2, y - 7, w, 14, 2, tint);
  if (key === '↑' || key === '↓') {
    const dir = key === '↑' ? 1 : -1;
    for (let i = 0; i < 4; i++) rect(x - i - 0.5, y + (i - 4) * dir, 1 + i * 2, 1, night);
    rect(x - 1, y + (dir > 0 ? -1 : -4), 2, 6, night);
  } else text(key, x, y + 3.5, key.length > 3 ? 8 : 10, night, 'center', 'Space');
}

export function marker(x: number, y: number, id: number | string, active: boolean, tint: string, done = false) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = night;
  ctx.fillRect(-8, -8, 16, 16);
  ctx.strokeStyle = tint;
  ctx.lineWidth = 1;
  if (active) {
    ctx.strokeRect(-10, -10, 20, 20);
    ctx.fillStyle = tint;
    ctx.fillRect(-7.5, -7.5, 15, 15);
  } else ctx.strokeRect(-7.5, -7.5, 15, 15);
  ctx.rotate(-Math.PI / 4);
  if (done) {
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-1, 3);
    ctx.lineTo(4, -3);
    ctx.stroke();
  } else text(String(id), 0, 3.75, 11.5, active ? night : tint, 'center', 'Space');
  ctx.restore();
}
