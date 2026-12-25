// Receipts are a short, bounded part of the simulation snapshot. Drawing the same frame twice,
// pausing or opening the map cannot grant an item or replay an acquisition.
import { lootColor, lootDies, lootName, lootTier, type DropKind } from '../../platform/loot.ts';
import { supplyTier } from '../../platform/supplyGrades.ts';
import type { Receipt } from '../loot.ts';
import { projection, unitOrigin } from '../wrist.ts';
import type { Ctx } from './frame.ts';
import type { Edges } from './screen.ts';
import { ease } from './shared.ts';

const life = 4.5;
const fade = 0.4;
const dies = new Map<DropKind, Path2D[]>();
const paper = '#f5f1e6';
const brass = '#ffd085';

type Inset = { readonly l: number; readonly r: number; readonly b: number; readonly t: number };

const capacity = (touch: boolean) => (touch ? 4 : 6);

export function notices(receipts: readonly Receipt[], now: number, touch: boolean): Receipt[] {
  // Look beyond the visible slots for Credits. The run owns the combined amount,
  // so a new credit chain supersedes any older one still fading away.
  const limit = capacity(touch);
  const rows: Receipt[] = [];
  let credits: Receipt | undefined;
  for (let i = receipts.length - 1; i >= 0; i--) {
    const row = receipts[i]!;
    if (now < row.at) continue;
    if (now - row.at >= life + fade) break;
    if (row.kind === 'credits') credits ??= row;
    else if (rows.length < limit) rows.push(row);
    if (credits && rows.length >= limit - 1) break;
  }
  // Bottom to top. Preserve gear order and group materials above it.
  if (credits && rows.length === limit) rows.pop();
  const stock = ({ kind }: Receipt) => Number(kind === 'alloy' || kind === 'shards');
  rows.sort((a, b) => stock(a) - stock(b));
  if (credits) rows.push(credits);
  return rows;
}

export function motion(age: number, steady: boolean, pinned = false) {
  // Renew the amount without blanking or sliding the currency row on every coin.
  const enter = pinned ? 1 : ease(age / 0.22);
  const exit = ease((age - life) / fade);
  return {
    alpha: (steady ? 1 : enter) * (1 - exit),
    shift: steady ? 0 : 16 * (1 - enter) + 8 * exit,
    flash: steady ? 0 : 1 - ease(age / 0.55),
  };
}

export function drawStamp(ctx: Ctx, kind: DropKind, color: string, x: number, y: number, size: number) {
  let plates = dies.get(kind);
  if (!plates) {
    plates = lootDies[kind].map((path) => new Path2D(path));
    dies.set(kind, plates);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = '#131d26';
  ctx.fill(plates[0]!, 'evenodd');
  ctx.fillStyle = color;
  ctx.fill(plates[1]!, 'evenodd');
  ctx.fillStyle = '#ffffff76';
  ctx.fill(plates[2]!, 'evenodd');
  ctx.restore();
}

function caption(ctx: Ctx, label: string, x: number, y: number, size: number, color: string, title = false) {
  ctx.font = size + (title ? 'px Space, sans-serif' : 'px DM, monospace');
  ctx.fillStyle = color;
  ctx.fillText(label, x, y);
}

function rowPaint(ctx: Ctx, item: Receipt, touch: boolean, flash: number) {
  const color = lootColor(item);
  const currency = item.kind === 'credits';
  const stock = item.kind !== 'medkit';
  const compact = !touch && currency;
  const h = touch ? 26 : compact ? 21 : 30;
  const width = touch ? 142 : 170;
  const icon = touch ? 0 : width - h;
  const label = touch ? h + 6 : icon - 7;
  const entered = '+' + item.count.toLocaleString('en-US');
  ctx.textAlign = touch ? 'left' : 'right';
  ctx.textBaseline = 'alphabetic';
  if (compact) {
    ctx.shadowColor = '#010810';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    caption(ctx, entered + ' Credits', label, 15, 13 + flash, brass, true);
    drawStamp(ctx, item.kind, color, icon + 1, 1, 19);
    return;
  }
  const shade = ctx.createLinearGradient(0, 0, width, 0);
  shade.addColorStop(0, touch ? '#07131dfc' : '#07131d00');
  shade.addColorStop(0.33, '#07131deb');
  shade.addColorStop(1, touch ? '#07131ddd' : '#07131dfa');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, h);
  const light = ctx.createLinearGradient(0, 0, 0, h);
  light.addColorStop(0, color + '08');
  light.addColorStop(1, color + '42');
  ctx.fillStyle = light;
  ctx.fillRect(icon, 0, h, h);
  ctx.fillStyle = color;
  ctx.fillRect(touch ? 0 : width - 1.5, 0, 1.5, h);
  if (flash > 0) {
    ctx.save();
    ctx.globalAlpha *= flash * 0.36;
    ctx.fillRect(icon, 0, h, h);
    ctx.restore();
  }
  drawStamp(ctx, item.kind, color, icon + 4, 4, h - 8);
  if (stock) {
    caption(ctx, lootName(item), label, h * 0.5 + 4.5, 12, color, true);
    const count = touch ? width - 7 : label - ctx.measureText(lootName(item)).width - 10;
    ctx.textAlign = 'right';
    caption(ctx, entered, count, h * 0.5 + 4.5, 12 + flash, brass, true);
  } else {
    const grade = supplyTier(item.tier);
    const tier = lootTier(grade).toUpperCase();
    caption(ctx, tier, label, 10, 8.5, color);
    caption(ctx, lootName(item), label, h - 3, 12.5, paper, true);
    for (let k = 0; k <= grade; k++) {
      const shift = tier.length * 5.1 + 6 + 4 * k;
      ctx.fillStyle = color;
      ctx.fillRect(label + (touch ? shift : -shift - 2), 4, 2, 6);
    }
  }
}

export function feedBounds(edge: Inset, touch: boolean) {
  const x = touch ? edge.l + 13 : 768 + edge.r - 186;
  // Reserve the unfolded tab even when it is closed, so an incoming item
  // never jumps when the player holds the orbital key.
  const bottom = touch ? Math.min(239 + edge.b, 239 + edge.t) : 114 + edge.t + capacity(false) * 33;
  const top = touch ? Math.max(117 + edge.t, bottom - capacity(true) * 29) : bottom - capacity(false) * 33;
  return { x, top, bottom };
}

export function feedVisible(receipts: readonly Receipt[] | undefined, now: number) {
  const last = receipts?.at(-1);
  return !!last && now >= last.at && now - last.at < life + fade;
}

// The marker extends 16 px either side and its distance label ends 25 px below.
// Use a stable lane while the stack grows, then release it after the last fade.
export function clearPickups(
  x: number,
  y: number,
  receipts: readonly Receipt[],
  now: number,
  edge: Inset,
  touch: boolean,
) {
  if (!feedVisible(receipts, now)) return y;
  const box = feedBounds(edge, touch);
  if (x + 16 < box.x || x - 16 > box.x + (touch ? 142 : 170)) return y;
  if (y + 25 < box.top || y - 8 > box.bottom) return y;
  return touch ? 86 + edge.t : box.bottom + 13;
}

/** Responsive safe-area positions. Touch receipts occupy the gap between the portrait and left stick.
 * Desktop receipts end above captions, ammo and the optical sight's neighborhood. */
export function drawPickups(
  ctx: Ctx,
  receipts: readonly Receipt[],
  now: number,
  edge: Inset,
  touch: boolean,
  steady: boolean,
) {
  if (!receipts.length) return;
  const rows = notices(receipts, now, touch);
  if (!rows.length) return;
  const { x, top, bottom } = feedBounds(edge, touch);
  const fit = touch ? Math.min(1, (bottom - top) / (29 * capacity(true))) : 1;
  let y = top;
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i]!;
    const { alpha, shift, flash } = motion(now - row.at, steady, row.kind === 'credits');
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x + (touch ? -shift : shift), y);
    if (touch) ctx.scale(fit, fit);
    rowPaint(ctx, row, touch, flash);
    ctx.restore();
    y += touch ? 29 * fit : row.kind === 'credits' ? 24 : 33;
  }
}

// The glass covers the normal lanes. Keep the same receipts and clock on the
// clear strip to the right of the watch, with room for two rows of three.
const tile = { width: 78, height: 26, gap: 4, columns: 3 };
export function wristFeedBounds(edge: Edges) {
  const [x, y] = unitOrigin(edge);
  const top = y + projection.bottom + 12;
  const right = Math.min(x + projection.right, 768 + edge.r - 12 - tile.gap);
  const width = tile.columns * (tile.width + tile.gap) - tile.gap;
  const height = 2 * tile.height + tile.gap;
  const scale = Math.max(0, Math.min(1, (right - x - 480) / width, (432 + edge.b - top - 8) / height));
  return { right, top, scale, width, height };
}

export function drawWristPickups(
  ctx: Ctx,
  receipts: readonly Receipt[],
  now: number,
  edge: Edges,
  touch: boolean,
  steady: boolean,
) {
  const rows = notices(receipts, now, touch);
  if (!rows.length) return;
  const { right, top, scale } = wristFeedBounds(edge);
  if (!scale) return;
  ctx.save();
  ctx.translate(right, top);
  ctx.scale(scale, scale);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  for (let i = 0; i < rows.length; i++) {
    const item = rows[rows.length - 1 - i]!;
    const color = lootColor(item);
    const { alpha, shift, flash } = motion(now - item.at, steady, item.kind === 'credits');
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(
      -tile.width - (i % tile.columns) * (tile.width + tile.gap) + shift / 4,
      Math.floor(i / tile.columns) * (tile.height + tile.gap),
    );
    ctx.fillStyle = '#07131dec';
    ctx.fillRect(0, 0, tile.width, tile.height);
    ctx.fillStyle = color + '21';
    ctx.fillRect(0, 0, tile.height, tile.height);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 2, tile.height);
    if (flash > 0) {
      ctx.save();
      ctx.globalAlpha *= flash * 0.36;
      ctx.fillRect(0, 0, tile.height, tile.height);
      ctx.restore();
    }
    drawStamp(ctx, item.kind, color, 4, 3, 20);
    ctx.font = '14px Space, sans-serif';
    ctx.fillText('+' + item.count.toLocaleString('en-US'), tile.width - 7, 18, tile.width - tile.height - 10);
    ctx.restore();
  }
  ctx.restore();
}
