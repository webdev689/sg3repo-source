// Chart navigation in CSS pixels. Toolbars keep the chart visible between them.
import type { Paint, Bounds, ChartState } from './conquestTypes.ts';

import { emblem, localFleet } from './conquestFronts.ts';
import { holderColor } from './frontWords.ts';
import { kit, metal } from './conquestSurface.ts';

export const GOLD = kit.gold;
export const TEXT = kit.text;
export const MUTED = kit.muted;
export const WHITE = kit.text;
export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const round = Math.round;

/** Each stage includes both toolbars. Portrait screens place the briefing below the chart. */
export function layout(width: number, height: number, council = false): { stage: Bounds; brief: Bounds } {
  const stacked = width <= 1200 && height >= width;
  const top = Math.min(
    height,
    width < 368 || height < 350 ? 48 : width <= 860 || height < 540 ? 53 : round(clamp(height * 0.086, 57, 80)),
  );
  const room = height - top;
  if (stacked) {
    // The world, its control and the fixed action fit in 358px in two columns.
    const chart = round(width >= 650 ? Math.max(room * 0.53, room - 358) : room * 0.47);
    return { stage: { x: 0, y: top, w: width, h: chart }, brief: { x: 0, y: top + chart, w: width, h: room - chart } };
  }
  const sidebar = round(
    council
      ? clamp(width * 0.38, Math.min(280, width * 0.485), 585)
      : width <= 585
        ? Math.min(250, width * 0.44)
        : width <= 860 || height < 540
          ? clamp(width * 0.38, 268, 338)
          : clamp(width * 0.305, 322, 478),
  );
  return {
    stage: { x: 0, y: top, w: width - sidebar, h: room },
    brief: { x: width - sidebar, y: top, w: sidebar, h: room },
  };
}

export function button(paint: Paint, state: ChartState, id: string, x: number, y: number, w: number, h: number) {
  paint.hit(id, x, y, w, h);
  const active = state.hover === id && (!state.modal || id === 'dir-close');
  if (active) paint.rect(x, y, w, h, '#8fcdea18');
  return active;
}

export function chartAction(
  paint: Paint,
  { x, y, w, h }: Bounds,
  title: string,
  icon: string,
  size: number,
  hot: boolean,
  refused: boolean,
) {
  metal(paint, x, y, w, h, refused ? 'socket' : 'action', hot && !refused);
  const mid = round(y + h / 2);
  const span = Math.min(w - 44, paint.width(title, size, 'signal'));
  const start = x + (w - span) / 2 + 12;
  const tint = refused ? MUTED : hot ? WHITE : kit.actionText;
  paint.image(icon, start - 18, mid, 16, 16, tint);
  paint.text(title, start, mid + 1, size, '#021016', 'signal', 'left', span);
  paint.text(title, start, mid, size, tint, 'signal', 'left', span);
}

export function mast(paint: Paint, state: ChartState, width: number, height: number) {
  const full = width >= 950,
    small = width < 570;
  const inset = small ? 9 : full ? 18 : 12;
  const mid = round(height / 2),
    key = small ? 37 : 44;
  const high = full ? Math.min(42, height - 18) : 32;
  const y = mid - high / 2;
  paint.gradient(0, 0, width, height, kit.header[0], kit.header[1]);
  paint.clip({ x: 0, y: 0, w: width, h: height });
  paint.glow(width * 0.47, mid, width * 0.44, '#3d567f73');
  paint.clip(null);
  paint.rect(0, height - 1, width, 1, '#020812');
  let right = width - inset;
  const council = state.modal === 'council',
    fleets = state.modal === 'fleets',
    report = council || fleets;
  const tools: [string, string, string][] = [];
  if (!report) {
    tools.push(['index', 'field', 'Planets'], ['legend', 'log', 'Map key']);
    if (state.theater)
      tools.push(['war', 'war', 'War report'], ['fleets', 'ship', 'Fleets'], ['council', 'team', 'War Council']);
  }
  for (const [id, icon, label] of tools) {
    const show =
      width >= 1100 ||
      (full && !state.theater) ||
      (id === 'war' && full) ||
      (id === 'council' && width >= 475) ||
      (id === 'fleets' && width >= 565);
    const font = full ? 14 : 11;
    const span = show ? round(paint.width(label, font)) + 48 : key;
    right -= span;
    const hot = button(paint, state, id, right, 0, span, height);
    metal(paint, right + 2, y, span - 4, high, 'plate', hot);
    paint.image('icon-' + icon, right + (show ? 21 : key / 2), mid, 16, 16, hot ? GOLD : TEXT);
    if (show) paint.text(label, right + 36, mid, font, hot ? GOLD : TEXT);
  }
  if (report && state.theater?.pledge) {
    const who = state.theater.pledge,
      font = small ? 12 : full ? 19 : 16;
    paint.text(who.toUpperCase(), right, mid, font, holderColor(who), 'display', 'right');
    right -= paint.width(who.toUpperCase(), font, 'display') + font;
    emblem(paint, who, right, mid, font * 1.5);
    right -= font;
  } else if (!report && width >= 660 && (width >= 1320 || (!full && width >= 850) || !state.theater)) {
    const orbit = state.at ? state.at.name.toUpperCase() + ' ORBIT' : 'ORBIT UNKNOWN';
    const font = full ? 14 : 11;
    right -= inset;
    paint.text(orbit, right, mid, font, kit.ice, 'mono', 'right');
    right -= paint.width(orbit, font, 'mono') + 16;
    paint.image('icon-ship', right, mid, 16, 16, kit.ice);
    right -= 18;
  }
  let left = inset;
  const span = small ? 72 : full ? 108 : 88;
  const hot = button(paint, state, report ? 'dir-close' : 'bridge', left, 0, span, height);
  const tint = hot ? '#c2fff4' : kit.resume;
  const edge = left + span;
  paint.rect(left, y, span - 6, high, tint);
  paint.rect(edge - 6, y, 6, high - 6, tint);
  paint.triangle([edge - 6, y + high], [edge - 6, y + high - 6], [edge, y + high - 6], tint);
  paint.image('icon-back', left + (small ? 13 : 18), mid, 14, 14, kit.resumeText);
  paint.text(
    report ? 'MAP' : 'BRIDGE',
    left + (small ? 24 : 30),
    mid,
    small ? 11 : full ? 15 : 13,
    kit.resumeText,
    'signal',
    'left',
    span - (small ? 30 : 38),
  );
  left += span + inset;
  if (width >= 610 && right - left >= 250) {
    const logo = round(clamp(width * 0.122, 96, 185));
    paint.image('logo', left + logo / 2, mid, logo, round((logo * 360) / 1680));
    left += logo + inset;
    paint.rect(left, mid - 12, 1, 24, '#496378');
    left += inset;
  }
  const title = council ? 'WAR COUNCIL' : fleets ? 'FACTION FLEETS' : right - left < 85 ? 'MAP' : 'GALAXY MAP';
  const size = small ? 17 : round(clamp(width * 0.019, 19, 29));
  const labelWidth = Math.min(paint.width(title, size, 'display'), right - left - 9);
  const gap = right - left - labelWidth;
  if (gap > 76) {
    const wide = Math.min(height * 4, gap * 1.85);
    paint.image('panorama', right - gap / 2 - wide * 0.26, mid, wide, wide / 4);
  }
  for (let row = 3; row < height; row += 3) paint.rect(0, row, width, 1, kit.grain);
  paint.text(title, left, mid + 2, size, '#010812', 'display', 'left', labelWidth);
  paint.text(title, left, mid, size, GOLD, 'display', 'left', labelWidth);
}

const LAYERS = [
  ['terrain', 'field', 'Fronts'],
  ['power', 'war', 'Control'],
  ['lattice', 'hazard', 'Lattice'],
] as const;
export function toolbar(paint: Paint, state: ChartState, stage: Bounds) {
  const { w, y, h } = stage;
  const table = state.level <= 1;
  const tight = w < 585 || h < 400;
  const inset = tight ? 6 : w < 900 ? 12 : 23;
  const key = tight ? 36 : 40;
  const top = y + (tight ? 21 : 32);
  const bottom = y + h - (tight ? 22 : 34);
  const size = tight ? 11 : 13;
  const band = tight ? 41 : 53;
  const head = round(top - band / 2);
  const foot = round(bottom - band / 2);
  paint.gradient(0, y, w, head + band - y, ...kit.nav);
  paint.rect(0, head + band, w, 1, '#415466');
  paint.gradient(0, foot, w, y + h - foot, ...kit.nav);
  paint.rect(0, foot, w, 1, kit.edge[0]);
  const withLabel = w >= 735;
  // The centre strip always keeps its position, even when breadcrumbs collapse.
  let start = inset;
  const slot = round(Math.min((w - key * 2 - inset * 2) / 3, w < 520 ? 78 : w < 750 ? 100 : w < 850 ? 116 : 133));
  const left = round((w - slot * 3) / 2);
  if (table) {
    LAYERS.forEach(([layer, icon, label], index) => {
      const x = left + index * slot;
      const selected = layer === state.layer,
        high = button(paint, state, 'layer-' + layer, x, top - key / 2, slot, key);
      if (selected) metal(paint, x, head, slot, band, 'tab');
      else if (index) paint.rect(x, top - 10, 1, 20, kit.line);
      const tint = high || selected ? kit.tabText : MUTED;
      const glyph = slot >= 94;
      const faceSize = slot < 72 ? 14 : tight ? 16 : 21;
      const word = label.toUpperCase();
      const span = Math.min(paint.width(word, faceSize, 'display'), slot - (glyph ? 34 : 8));
      const center = x + slot / 2 + (glyph ? 12 : 0);
      if (glyph) paint.image('icon-' + icon, center - span / 2 - 15, top, 17, 17, tint);
      paint.text(word, center, top + 2, faceSize, '#020915', 'display', 'center', span);
      paint.text(word, center, top, faceSize, tint, 'display', 'center', span);
    });
  }
  if (state.level) {
    const hot = button(paint, state, 'up', start, top - key / 2, key, key);
    paint.image('icon-back', start + key / 2, top, 16, 16, hot ? GOLD : TEXT);
    start += key + 4;
  }
  const end = w - inset;
  const crumbs = ['Andromeda', state.sector.name, state.system.name, state.world.name].slice(0, state.level + 1);
  const local = !table && localFleet(state);
  const fleetWidth = local ? 32 + local.forces.length * 18 + (w >= 540 ? 75 : 0) : 0;
  if (local) {
    const x = end - fleetWidth;
    const hot = button(paint, state, local.id, x, top - key / 2, fleetWidth, key);
    metal(paint, x, top - 15, fleetWidth, 30, 'plate', hot);
    paint.image('icon-ship', x + 14, top, 15, 15, hot ? GOLD : TEXT);
    local.forces.forEach((who, i) => emblem(paint, who, x + 32 + 18 * i, top, 17));
    if (w >= 540)
      paint.text(
        local.forces.length === 1 ? '1 Fleet' : local.forces.length + ' Fleets',
        end - 8,
        top,
        size,
        hot ? GOLD : TEXT,
        'signal',
        'right',
        65,
      );
  }
  const limit = (table ? left : end - fleetWidth) - 5;
  let cursor = limit - crumbs.reduce((sum, label) => sum + round(paint.width(label, size, 'mono')) + 18, 0);
  for (let index = 0; index < crumbs.length; index++) {
    const name = (crumbs[index] ?? '').toUpperCase();
    const need = round(paint.width(name, size, 'mono')) + 18;
    if (cursor >= start) {
      const hot = button(paint, state, 'level-' + index, start, top - key / 2, need - 6, key);
      paint.text(
        name,
        start + 1,
        top,
        size,
        hot ? GOLD : index === state.level ? TEXT : MUTED,
        'mono',
        'left',
        need - 16,
      );
      if (index < state.level) paint.image('icon-forward', start + need - 8, top, 11, 11, '#658496');
      start += need;
    }
    cursor += need;
  }
  let right = w - inset;
  const row = (id: string, icon: string, caption: string, active = false, fromLeft = false) => {
    const span = caption ? round(paint.width(caption, size)) + 42 : key;
    if (!fromLeft) right -= span;
    const x = fromLeft ? start : right;
    const hot = button(paint, state, id, x, bottom - key / 2, span, key);
    const color = hot || active ? GOLD : id === 'position' ? kit.ice : TEXT;
    const boxH = tight ? 29 : 33;
    metal(paint, x + 2, bottom - boxH / 2, span - 4, boxH, active ? 'slot' : 'plate', hot);
    if (icon === 'minus') paint.rect(x + key / 2 - 6, bottom - 1, 12, 2, color);
    else paint.image('icon-' + icon, x + (caption ? 16 : key / 2), bottom, 16, 16, color);
    if (caption) paint.text(caption, x + 29, bottom, size, color);
    if (fromLeft) start += span;
  };
  row('zoom-in', 'plus', '');
  row('center', 'target', '');
  row('zoom-out', 'minus', '');
  if (table)
    row('camera', 'view', withLabel ? (state.overhead > 0.5 ? 'Tilt view' : 'Overhead') : '', state.overhead > 0.5);
  start = inset;
  if (state.at) row('position', 'ship', w >= 545 ? state.at.name : '', false, true);
  if (state.level === 3 && state.world.regions.length)
    row('overlay', 'war', w >= 560 ? 'Borders' : '', state.borders, true);
  const hint = state.level === 3 || (state.level === 0 && state.zoom === 1) ? 'Drag to turn' : 'Drag to move';
  if (right - start > paint.width(hint, 12) + 48) {
    if (!state.level) paint.image('icon-swivel', start + 12, bottom, 13, 13, MUTED);
    paint.text(hint, start + (state.level ? 5 : 30), bottom, 12, MUTED);
  }
}
