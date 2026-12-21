// Chart navigation in CSS pixels. Toolbars keep the chart visible between them.
import type { Paint, Bounds, ChartState } from './conquestTypes.ts';

export const GOLD = '#ffce84';
export const TEXT = '#d5e3e8';
export const MUTED = '#96b0bc';
export const WHITE = '#fff4db';
export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const round = Math.round;

/** Each stage includes both toolbars. Portrait screens place the briefing below the chart. */
export function layout(width: number, height: number): { stage: Bounds; brief: Bounds } {
  const stacked = width <= 1200 && height >= width;
  const top = Math.min(
    height,
    width < 368 || height < 350 ? 48 : width <= 860 || height < 540 ? 53 : round(clamp(height * 0.086, 57, 80)),
  );
  const room = height - top;
  if (stacked) {
    // Seven landing rows, their heading and the fixed action fit in 358px in two columns.
    const chart = round(width >= 650 ? Math.max(room * 0.53, room - 358) : room * 0.47);
    return { stage: { x: 0, y: top, w: width, h: chart }, brief: { x: 0, y: top + chart, w: width, h: room - chart } };
  }
  const sidebar = round(
    width <= 585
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
  const active = state.hover === id && !state.modal;
  if (active) paint.rect(x, y, w, h, '#8fcdea18');
  return active;
}

export function mast(paint: Paint, state: ChartState, width: number, height: number) {
  const full = width >= 860,
    small = width < 570;
  const inset = small ? 10 : full ? 24 : 14;
  const mid = round(height / 2),
    key = small ? 42 : 46;
  paint.rect(0, 0, width, height, '#081119');
  paint.rect(0, height - 1, width, 1, '#31424a');
  let right = width - (small ? 8 : inset);
  function tool(id: string, icon: string, caption: string, active = false) {
    const space = caption ? round(paint.width(caption, 13)) + 58 : key;
    right -= space;
    const hot = button(paint, state, id, right, 0, space, height);
    const tint = hot || active ? GOLD : '#b9cfd7';
    paint.image('icon-' + icon, right + (caption ? 25 : key / 2), mid, 16, 16, tint);
    if (caption) paint.text(caption, right + 42, mid, 13, tint);
  }
  tool('index', 'field', full ? 'Worlds' : '');
  tool('legend', 'log', full ? 'Map key' : '');
  if (width >= 680) {
    right -= 18;
    paint.rect(right, mid - 14, 1, 28, '#34414a');
    const orbit = state.at ? state.at.name.toUpperCase() + ' ORBIT' : 'ORBIT UNKNOWN';
    const length = paint.width(orbit, 13);
    right -= length + 18;
    paint.text(orbit, right, mid, 13, '#93e7ea');
    right -= 18;
    paint.image('icon-ship', right, mid, 13, 13, '#93e7ea');
  }
  let left = inset;
  {
    const span = small ? 74 : 99;
    const over = button(paint, state, 'bridge', left, 0, span, height);
    paint.image('icon-back', left + 10, mid, 13, 13, over ? WHITE : GOLD);
    paint.text('BRIDGE', left + 22, mid, small ? 13 : 17, GOLD, 'display');
    left += span;
    paint.rect(left, mid - 13, 1, 26, '#42505a');
    left += inset;
  }
  if (!small && width > 1170) {
    const logo = round(clamp(width * 0.116, 105, 193));
    paint.image('logo', left + logo / 2, mid, logo, round((logo * 360) / 1680));
    left += logo + inset;
    paint.rect(left, mid - 14, 1, 28, '#3d4d55');
    left += inset;
  }
  paint.text(
    'GALACTIC CONQUEST',
    left,
    mid,
    round(clamp(width * (small ? 0.045 : 0.02), 17, 34)),
    WHITE,
    'display',
    'left',
    right - left - 8,
  );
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
  const withLabel = w >= 735;
  // The centre strip always keeps its position, even when breadcrumbs collapse.
  let start = inset;
  const slot = round(Math.min((w - key * 2 - inset * 2) / 3, w < 520 ? 65 : w < 750 ? 75 : w < 850 ? 95 : 107));
  const left = round((w - slot * 3) / 2);
  if (table) {
    LAYERS.forEach(([layer, icon, label], index) => {
      const x = left + index * slot;
      const selected = layer === state.layer,
        high = button(paint, state, 'layer-' + layer, x, top - key / 2, slot, key);
      if (selected) paint.gradient(x + 2, top - key / 2, slot - 4, key, '#eeb55800', '#eeb55818');
      paint.rect(x + 2, top + key / 2 - 1, slot - 4, selected ? 2 : 1, selected ? GOLD : '#293d48');
      const tint = high || selected ? GOLD : MUTED;
      const glyph = slot >= 90;
      if (glyph) paint.image('icon-' + icon, x + slot * 0.19, top, 13, 13, tint);
      paint.text(label, x + slot / 2 + (glyph ? 10 : 0), top, size, tint, 'mono', 'center', slot - (glyph ? 31 : 6));
    });
  }
  if (state.level) {
    const hot = button(paint, state, 'up', start, top - key / 2, key, key);
    paint.image('icon-back', start + key / 2, top, 16, 16, hot ? GOLD : TEXT);
    start += key + 4;
  }
  const end = w - inset;
  const crumbs = ['Andromeda', state.sector.name, state.system.name, state.world.name].slice(0, state.level + 1);
  const limit = (table ? left : end) - 5;
  let cursor = limit - crumbs.reduce((sum, label) => sum + round(paint.width(label, size)) + 18, 0);
  for (let index = 0; index < crumbs.length; index++) {
    const name = (crumbs[index] ?? '').toUpperCase();
    const need = round(paint.width(name, size)) + 18;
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
    const color = hot || active ? GOLD : id === 'position' ? '#96d8dd' : TEXT;
    if (icon === 'minus') paint.rect(x + key / 2 - 6, bottom - 1, 12, 2, color);
    else paint.image('icon-' + icon, x + (caption ? 10 : key / 2), bottom, 16, 16, color);
    if (caption) paint.text(caption, x + 26, bottom, size, color);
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
  const hint =
    state.level === 3
      ? 'Drag to rotate'
      : state.level === 0
        ? state.zoom === 1
          ? 'Drag to turn'
          : 'Drag to pan'
        : 'Select a world';
  if (right - start > paint.width(hint, 12) + 48) {
    if (!state.level) paint.image('icon-swivel', start + 12, bottom, 13, 13, MUTED);
    paint.text(hint, start + (state.level ? 5 : 30), bottom, 12, MUTED);
  }
}
