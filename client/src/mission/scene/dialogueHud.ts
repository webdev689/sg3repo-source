// One caption surface for the field, the films and in-person conversations.
// The caller owns the clock, the speaker and the clear space between controls.
import { uiPaint } from '../../platform/uiMotion.ts';
import { kit } from '../../platform/kitSurface.ts';
import { drawPilotGlyph } from '../../platform/pilotGlyph.ts';
import { captionRows } from '../captions.ts';
import type { Ctx } from './frame.ts';
import { cutOn } from './watchInk.ts';

export interface CaptionSpace {
  left: number;
  right: number;
  center: number;
  anchor: number;
  above: boolean;
  size: number;
  compact?: boolean;
}
interface Caption {
  name: string;
  ai?: boolean;
  line: string;
  detail?: string;
  channel?: 'radio' | 'playback';
  face?: OffscreenCanvas;
  level?: (offset: number) => number;
  progress?: number;
  warning?: string;
  warningAlpha?: number;
}

export function captionLayout(ctx: Pick<Ctx, 'font' | 'measureText'>, space: CaptionSpace, caption: Caption) {
  const { left, right, center, anchor, above, size, compact } = space;
  const { name, line, face } = caption;
  const side = face ? (compact ? 26 : 46) : 0;
  const inset = side ? side + 14 : 13;
  const title = compact ? 12 : 14;
  ctx.font = title + 'px Barlow';
  const mark = caption.ai ? 12 : 0;
  const reserve = mark ? mark + 3 : 0;
  const measured = Math.ceil(ctx.measureText(name.toUpperCase()).width) + reserve;
  const speaker = mark ? Math.min(measured, Math.floor((right - left) * (compact ? 0.42 : 0.78))) : measured;
  const start = inset + (compact ? speaker + 16 : 0);
  ctx.font = '9px DM';
  let headerWidth = inset + speaker + 22;
  if (!compact) {
    for (const text of [caption.detail, caption.warning]) {
      if (text) headerWidth += Math.ceil(ctx.measureText(text.toUpperCase()).width) + 9;
    }
  }
  const leading = size + 2;
  ctx.font = size + 'px Space';
  const width = Math.min(
    right - left,
    Math.max(headerWidth, compact ? 184 : 282, Math.ceil(ctx.measureText(line).width) + start + 15),
  );
  const rows = captionRows(ctx, line, width - start - 13);
  const height = Math.ceil(Math.max(side + 8, (compact ? 12 : 27) + rows.length * leading));
  const x = Math.round(Math.max(left, Math.min(right - width, center - width / 2)));
  const y = Math.round(above ? anchor - height : anchor);
  return { x, y, width, height, side, inset, start, title, speaker, mark, leading, rows };
}

export function drawCaption(ctx: Ctx, space: CaptionSpace, caption: Caption) {
  const { compact, size } = space;
  const { name, detail, channel, face, level, progress, warning } = caption;
  ctx.save();
  const { x, y, width, height, side, inset, start, title, speaker, mark, leading, rows } = captionLayout(
    ctx,
    space,
    caption,
  );
  ctx.translate(x, y);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const tint = channel === 'radio' ? kit.ice : kit.gold;
  const surface = ctx.createLinearGradient(0, 0, width, height);
  surface.addColorStop(0, kit.header[1] + 'fa');
  surface.addColorStop(0.72, kit.hard + 'f5');
  surface.addColorStop(1, kit.nav[1] + 'e8');
  cutOn(ctx, 0, 2, width, height, 6, '#03070ca8');
  cutOn(ctx, 0, 0, width, height, 6, surface, kit.edge[1]);
  ctx.fillStyle = tint;
  ctx.fillRect(7, 0, side || 29, 1.5);
  if (face) {
    const top = Math.round((height - side) / 2);
    cutOn(ctx, 3, top - 1, side + 2, side + 2, 3, kit.hard, kit.edge[0]);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(face, 4, top, side, side);
    ctx.fillStyle = tint;
    ctx.fillRect(side + 5, top + 5, 1, side - 10);
  }
  const mid = height / 2;
  const header = compact ? mid : 14;
  const end = width - 13;
  ctx.font = title + 'px Barlow';
  ctx.fillStyle = tint;
  ctx.fillText(name.toUpperCase(), inset, header, mark ? speaker - mark - 3 : compact ? speaker : end - inset);
  if (mark) drawPilotGlyph(ctx, inset + speaker - mark, Math.round(header - mark * 0.75), mark);
  if (compact) {
    ctx.fillStyle = kit.edge[0];
    ctx.fillRect(start - 9, header - 6, 1, 12);
  } else {
    let right = end;
    const begin = inset + speaker + 9;
    ctx.font = '9px DM';
    ctx.textAlign = 'right';
    // Never crowd the transcript or lose a range warning to secondary metadata.
    for (const label of [warning, detail]) {
      if (!label) continue;
      const words = label.toUpperCase();
      const length = Math.ceil(ctx.measureText(words).width);
      if (length > right - begin) continue;
      ctx.fillStyle = label === warning ? kit.gold : kit.muted;
      if (label === warning && caption.warningAlpha !== undefined)
        uiPaint(ctx, caption.warningAlpha, () => ctx.fillText(words, right, header));
      else ctx.fillText(words, right, header);
      right -= length + 9;
    }
    if (level && right - begin >= 38) {
      for (let i = 0; i < 13; i++) {
        const sample = level(i * 0.021);
        const h = 2 + 2 * sample;
        ctx.fillStyle = sample ? tint : kit.edge[0];
        ctx.fillRect(right - 2 - 3 * i, header - h / 2, 2, h);
      }
      right -= 46;
    }
    if (right > begin) {
      ctx.fillStyle = kit.line;
      ctx.fillRect(begin, header, right - begin, 1);
    }
  }
  ctx.textAlign = 'left';
  ctx.font = size + 'px Space';
  ctx.fillStyle = kit.text;
  const first = mid + (compact ? 0 : 8) - ((rows.length - 1) * leading) / 2;
  rows.forEach((row, i) => ctx.fillText(row, start, first + i * leading));
  if (progress !== undefined) {
    ctx.fillStyle = kit.line;
    ctx.fillRect(7, height - 1, width - 14, 1);
    ctx.fillStyle = tint;
    ctx.fillRect(7, height - 1, Math.round((width - 14) * progress), 1);
  }
  ctx.restore();
}
