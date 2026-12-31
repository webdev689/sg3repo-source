// Receipts are a short, bounded part of the simulation snapshot. Drawing the same frame twice,
// pausing or opening the map cannot grant an item or replay an acquisition.
import { fontFamily } from '../../platform/fonts.ts';
import { full, shortCount } from '../../platform/quantity.ts';
import { lootColor, lootName, lootTier } from '../../platform/loot.ts';
import { supplyTier } from '../../platform/supplyGrades.ts';
import { drawItem } from '../itemArt.ts';
import type { Receipt } from '../loot.ts';
import { fieldMotion } from '../hudMotion.ts';
import { projection, unitOrigin } from '../wrist.ts';
import type { Ctx } from './frame.ts';
import type { Edges } from './screen.ts';
import { ease } from './shared.ts';

const life = 4.5;
const fade = 0.4;
const paper = '#f5f1e6';
const brass = '#ffd085';

type Inset = { readonly l: number; readonly r: number; readonly b: number; readonly t: number };

const capacity = (touch: boolean) => (touch ? 4 : 6);
const touchWidth = 142;
const tile = { width: 78, height: 26, gap: 4, columns: 3 };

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

function caption(ctx: Ctx, label: string, x: number, y: number, size: number, color: string) {
  ctx.font = size + 'px ' + fontFamily.Space;
  ctx.fillStyle = color;
  ctx.fillText(label, x, y);
}

// Leave the label and icon their own space. Keep the exact amount whenever it fits and
// abbreviate with the same downward truncation as the inventory badge on narrower displays.
export function pickupAmount(ctx: Ctx, count: number, x: number, y: number, size: number, width: number) {
  ctx.font = size + 'px ' + fontFamily.DM;
  ctx.fillStyle = brass;
  ctx.textAlign = 'right';
  let label = '+' + full(count);
  if (ctx.measureText(label).width > width) {
    label = '+' + shortCount(String(count));
    if (ctx.measureText(label).width > width) label = '+' + shortCount(String(count), true);
  }
  ctx.fillText(label, x, y, width);
}

function rowPaint(ctx: Ctx, item: Receipt, touch: boolean, flash: number) {
  const color = lootColor(item);
  const currency = item.kind === 'credits';
  const compact = !touch && currency;
  const h = touch ? 26 : compact ? 21 : 30;
  const width = touch ? touchWidth : 170;
  const icon = touch ? 0 : width - h;
  ctx.textAlign = touch ? 'left' : 'right';
  ctx.textBaseline = 'alphabetic';
  if (compact) {
    const label = icon - 7;
    ctx.shadowColor = '#010810';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    caption(ctx, lootName(item), label, 15, 13, brass);
    const end = label - ctx.measureText(lootName(item)).width - 6;
    pickupAmount(ctx, item.count, end, 15, 13 + flash, end);
    drawItem(ctx, item.kind, item.tier, icon + 1, 1, 19);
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
  drawItem(ctx, item.kind, item.tier, icon + 3, 3, h - 6);
  pickupLabel(ctx, item, touch, flash, width, h);
}

/** The icon is on the outside edge. Leave the measured name clear when printing the amount. */
export function pickupLabel(ctx: Ctx, item: Receipt, touch: boolean, flash: number, width: number, h: number) {
  const label = touch ? h + 6 : width - h - 7;
  const color = lootColor(item);
  const patch = item.kind === 'medkit';
  if (patch) {
    const grade = supplyTier(item.tier);
    const tier = lootTier(grade).toUpperCase();
    caption(ctx, tier, label, 10, 8.5, color);
    const extent = ctx.measureText(tier).width;
    for (let k = 0; k <= grade; k++) {
      const shift = extent + 6 + 4 * k;
      ctx.fillRect(label + (touch ? shift : -shift - 2), 4, 2, 6);
    }
  }
  const y = patch ? h - 3 : h * 0.5 + 4.5;
  const name = lootName(item);
  caption(ctx, name, label, y, patch ? 12.5 : 12, patch ? paper : color);
  const span = ctx.measureText(name).width;
  const end = touch ? width - 7 : label - span - 10;
  const start = touch ? label + span + 6 : 0;
  pickupAmount(ctx, item.count, end, y, 12 + flash, end - start);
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
  if (x + 16 < box.x || x - 16 > box.x + (touch ? touchWidth : 170)) return y;
  if (y + 25 < box.top || y - 8 > box.bottom) return y;
  return touch ? 86 + edge.t : box.bottom + 13;
}

/** On a phone with squadmates, share the space under their tab with the orders.
 * The four receipts fit in two rows of wrist tiles, never wider than the original lane. */
export function squadFeedBounds(edge: Inset, list: number, open: boolean) {
  if (open) return;
  const lane = feedBounds(edge, true);
  const top = Math.max(list, lane.top);
  const width = tile.width * 2 + tile.gap;
  const height = tile.height * 2 + tile.gap;
  const scale = Math.min(touchWidth / width, (lane.bottom - top) / height);
  return scale > 0 ? { x: lane.x, top, width, height, scale } : undefined;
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
  squad?: { list: number; open: boolean },
) {
  if (!receipts.length) return;
  const rows = notices(receipts, now, touch);
  if (!rows.length) return;
  if (touch && squad) {
    const grid = squadFeedBounds(edge, squad.list, squad.open);
    if (!grid) return;
    // The retiring picker must not paint its last frame over incoming receipts.
    fieldMotion.forget('squadOrders');
    ctx.save();
    ctx.translate(grid.x, grid.top);
    ctx.scale(grid.scale, grid.scale);
    drawTiles(ctx, rows, now, steady, 'squad');
    ctx.restore();
    return;
  }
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
  drawTiles(ctx, rows, now, steady, 'wrist');
  ctx.restore();
}

function drawTiles(ctx: Ctx, rows: readonly Receipt[], now: number, steady: boolean, where: 'wrist' | 'squad') {
  const wrist = where === 'wrist';
  const columns = wrist ? tile.columns : 2;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.textBaseline = 'alphabetic';
  for (let i = 0; i < rows.length; i++) {
    const item = rows[rows.length - 1 - i]!;
    const color = lootColor(item);
    const { alpha, shift, flash } = motion(now - item.at, steady, item.kind === 'credits');
    ctx.save();
    ctx.globalAlpha *= alpha;
    const x = (i % columns) * (tile.width + tile.gap) - shift / 4;
    ctx.translate(wrist ? -tile.width - x : x, Math.floor(i / columns) * (tile.height + tile.gap));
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
    drawItem(ctx, item.kind, item.tier, 4, 2, 22);
    pickupAmount(ctx, item.count, tile.width - 7, 18, 14, tile.width - tile.height - 10);
    ctx.restore();
  }
}
