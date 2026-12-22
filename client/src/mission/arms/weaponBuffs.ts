import { buffIcon, currentEffects, visibleEffects, type WeaponEffect } from '../../platform/weaponEffects.ts';
import { gearRow } from './hud.ts';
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

const tileHeight = 32;

/** The next free row clears both the equipped weapons and any active effects. */
export function aboveWeapons(edge: Pick<Edges, 'b'>, secondary: boolean, buffs = false) {
  const top = gearRow.foot + edge.b - (secondary ? 78 : 47);
  return top - gearRow.gap - (buffs ? tileHeight + gearRow.gap : 0);
}

// Keep the row between the movement stick and the topmost weapon, even with a second gun.
export function buffTiles(edge: Pick<Edges, 'l' | 'b'>, touch: boolean, secondary: boolean, count: number) {
  const w = 29,
    h = tileHeight;
  const y = aboveWeapons(edge, secondary) - h;
  return Array.from({ length: Math.min(5, count) }, (_, i) => ({
    x: gearRow.left + edge.l + i * (w + (touch ? gearRow.gap : 2)),
    y,
    w,
    h,
  }));
}

// The same small, fixed set of strokes as inspection. Parse only on first use.
const glyphs: Partial<Record<WeaponEffect['icon'], Path2D>> = {};

export function drawBuffs(
  ctx: OffscreenCanvasRenderingContext2D,
  p: Painter,
  edge: Pick<Edges, 'l' | 'b'>,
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
