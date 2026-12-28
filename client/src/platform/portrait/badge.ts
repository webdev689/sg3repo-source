// Use the same frame, source pixels and promotion insignia on the HUD and the Starfarer ID.
import { C, type Painter } from './painter.ts';
import { woundedFraction } from './portraitMood.ts';
import { drawRank, type SoldierRank } from './soldierRank.ts';

export const badgeWidth = 61;
export const badgeHeight = 60;

// The soldier's warning starts when the room flags low health. A vehicle keeps its last-quarter alarm.
export function badgeState(health: number, maxHp: number, hurt: number, turret = false) {
  const critical = health > 0 && (turret ? health <= maxHp * 0.25 : health < maxHp * woundedFraction);
  return { critical, accent: critical || hurt > 0.05 ? C.warn : C.gold };
}

export function drawPortraitBadge(
  ctx: OffscreenCanvasRenderingContext2D,
  pen: Painter,
  x: number,
  y: number,
  id: { portrait: OffscreenCanvas; soldierRank?: SoldierRank },
  accent: string,
) {
  const { box, bevel, line } = pen;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  bevel(x, y, badgeWidth, badgeHeight, 6, C.ink, '#172333', true);
  bevel(x + 2, y + 2, 57, 56, 5, '#405164', '#2b3b4a');
  for (let i = 0; i < 6; i++) box(x + 4, y + 9 + i * 8, 53, 1, '#50667b55');
  ctx.beginPath();
  ctx.moveTo(x + 3, y + 7);
  ctx.lineTo(x + 7, y + 3);
  ctx.lineTo(x + 54, y + 3);
  ctx.lineTo(x + 58, y + 7);
  ctx.lineTo(x + 58, y + 53);
  ctx.lineTo(x + 54, y + 57);
  ctx.lineTo(x + 7, y + 57);
  ctx.lineTo(x + 3, y + 53);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(id.portrait, x + 2, y + 2);
  ctx.restore();
  if (id.soldierRank !== undefined) drawRank(pen, x, y, id.soldierRank);
  box(x + 6, y + 1, 15, 1, accent);
  line(x + 1, y + 6, x + 6, y + 1, accent);
  box(x + 1, y + 6, 1, 9, accent);
}
