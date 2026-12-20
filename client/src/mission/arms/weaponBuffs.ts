import { buffIcon, currentEffects, visibleEffects, type WeaponEffect } from '../../platform/weaponEffects.ts';
import type { Run } from '../run.ts';
import type { Edges } from '../scene/screen.ts';
import { C, type Painter } from './painter.ts';

export interface FieldBuffs {
  readonly effects: readonly WeaponEffect[];
  readonly touch: boolean;
}

/** The rules own the clock. A swap must not carry the old weapon's timers across. */
export function fieldBuffs(
  run: Pick<Run, 'gun' | 'weaponEffects'> & { p: { hp: number }; dead: boolean | number },
  touch: boolean,
): FieldBuffs | undefined {
  if (!run.weaponEffects || run.dead || run.p.hp <= 0) return;
  const effects = visibleEffects(currentEffects(run.weaponEffects, run.gun));
  return effects.length ? { effects, touch } : undefined;
}

/** Four perks and one intrinsic. On touch the last two turn up beside Fire to leave Reload and Swap clear. */
export function buffTiles(edge: Pick<Edges, 'r' | 'b'>, touch: boolean, secondary: boolean, count: number) {
  const n = Math.min(5, count);
  const row = touch ? Math.min(3, n) : n;
  // Touch targets extend four pixels beyond the visible discs.
  const w = 29,
    h = 32;
  const right = 755 + edge.r;
  const bottom = (secondary && !touch ? 343 : 372) + edge.b - 2;
  return Array.from({ length: n }, (_, i) => ({
    x: right - w - Math.max(0, row - 1 - i) * (w + 2),
    y: bottom - h - Math.max(0, i - row + 1) * (h + 2),
    w,
    h,
  }));
}

// The same small, fixed set of strokes as inspection. Parse only on first use.
const glyphs: Partial<Record<WeaponEffect['icon'], Path2D>> = {};

export function drawBuffs(
  ctx: OffscreenCanvasRenderingContext2D,
  p: Painter,
  edge: Pick<Edges, 'r' | 'b'>,
  touch: boolean,
  secondary: boolean,
  effects: readonly WeaponEffect[],
) {
  buffTiles(edge, touch, secondary, effects.length).forEach(({ x, y, w, h }, i) => {
    const effect = effects[i]!;
    const { path, color, time, badge, ratio } = buffIcon(effect);
    const glyph = (glyphs[effect.icon] ??= new Path2D(path));
    const size = !time ? 22 : badge.length > 1 ? 14 : 18;
    p.bevel(x, y, w, h, 3, C.steel, C.glass);
    ctx.save();
    ctx.translate(x + (badge ? 2 : (w - size) / 2), y + ((time ? 20 : 30) - size) / 2);
    ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.35;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke(glyph);
    ctx.restore();
    if (badge) p.text(badge, x + w - 2, y + 3, C.hot, 1, 1);
    if (time) p.text(time, x + w / 2, y + 20, C.ice, 1, 0.5, false, time.length > 4 ? 0 : 1);
    p.box(x + 3, y + h - 3, w - 6, 2, C.steel);
    p.box(x + 3, y + h - 3, Math.round((w - 6) * ratio), 2, color);
  });
}
