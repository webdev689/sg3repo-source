import { kit, metal } from './conquestSurface.ts';
// Membership comes from the campaign. Neighbouring plates, and even entire
// bands, can belong to different systems. Raum is in Keel but has no plate.
import type { Bounds, ChartState, Paint, System, World, XY } from './conquestTypes.ts';
import { clashColor, clashMark } from './conquestFronts.ts';
import { type Standing, standing } from './conquestWar.ts';

const { min, max, round, cos, sin, PI } = Math;
const clamp = (value: number, low: number, high: number) => min(high, max(low, value));
const GOLD = kit.gold;
const tints = ['#80e0ea', '#bbb2ff', '#8ae1b8'];
export interface Group {
  star: System;
  bodies: World[];
  shape: number;
  ink: string;
  active: boolean;
  hot: boolean;
}

export function systems(state: ChartState) {
  const groups = new Map<string, Group>();
  const hover = state.data.worlds.find((item) => 'cell-' + item.id === state.hover)?.system;
  for (const sector of state.data.sectors) {
    if (state.level === 1 && sector.id !== state.sector.id) continue;
    const stars = state.data.systems.filter((item) => item.sector === sector.id);
    for (const [shape, star] of stars.entries()) {
      groups.set(star.id, {
        star,
        shape,
        ink: tints[shape % tints.length]!,
        bodies: state.data.worlds.filter((item) => item.system === star.id),
        active: star.id === state.world.system,
        hot: !state.modal && (state.hover === 'system-' + star.id || hover === star.id),
      });
    }
  }
  return groups;
}

type Mode = 'none' | 'rail' | 'strip' | 'side' | 'catalog';
interface Arrangement {
  map: Bounds;
  key: Bounds;
  mode: Mode;
}

export function systemLayout(state: ChartState, box: Bounds): Arrangement {
  const { x, y, w, h } = box;
  const margin = w < 585 || h < 400 ? 44 : 63;
  const inner = { x, y: y + margin, w, h: h - 2 * margin };
  if (!state.data.systems.length || inner.h < 95) return { map: box, key: inner, mode: 'none' };
  if (state.level === 0 && w >= 670 && inner.h >= 520) {
    const side = round(clamp(w * 0.2, 163, 222));
    const height = min(inner.h, 824);
    return {
      mode: 'rail',
      map: { x: x + side, y, w: w - side, h },
      key: { x: x + 10, y: round(y + (h - height) / 2), w: side - 12, h: height },
    };
  }
  if (state.level === 0 && state.systemsOpen) return { mode: 'catalog', map: box, key: inner };
  if (inner.h < 145) {
    const side = round(clamp(w * 0.33, 110, 175));
    return {
      mode: 'side',
      map: { x: x + side, y, w: w - side, h },
      key: { ...inner, w: side - 2 },
    };
  }
  const height = round(clamp(inner.h * 0.2, 42, w < 570 ? 63 : 82));
  return {
    mode: 'strip',
    map: { x, y, w, h: h - height },
    key: { x, y: y + h - height - margin, w, h: height },
  };
}

// Three silhouettes repeat in each sector. They stay recognizable over the
// Control and Lattice colours and do not use the one-region-to-go diamond.
function badge(paint: Paint, group: Group, x: number, y: number, radius: number, ink: string) {
  const count = [14, 3, 4][group.shape % 3]!;
  const size = count === 14 ? radius : radius * 1.22;
  const start = count === 4 ? -PI / 4 : -PI / 2;
  let lastX = x + size * cos(start),
    lastY = y + size * sin(start);
  for (let i = 1; i <= count; i++) {
    const bearing = start + (i * PI * 2) / count;
    const endX = x + size * cos(bearing),
      endY = y + size * sin(bearing);
    paint.line(lastX, lastY, endX, endY, ink, group.hot ? 1.7 : 1.2);
    lastX = endX;
    lastY = endY;
  }
}

interface Marker {
  x: number;
  y: number;
  globe: number;
  mini: boolean;
}
export function beacon(paint: Paint, group: Group | undefined, mark: Marker, radius: number) {
  if (!group) return;
  const { x, y, globe, mini } = mark;
  const { ink, hot, active } = group;
  if (hot) paint.glow(x, y, max(22, globe * 2.5), ink + 'c5');
  if (!mini || (radius < 115 && !hot)) return;
  const size = clamp(radius * 0.021, 4.2, 8);
  badge(paint, group, x, y, size * (hot ? 1.34 : 1), ink + (hot || active ? 'ff' : 'b8'));
}
export function nameBadge(paint: Paint, group: Group, x: number, y: number, size: number) {
  badge(paint, group, x, y, min(6, size * 0.37), group.ink);
}

// Only label members of the system currently being inspected. Smaller maps
// can use the directory alone if no placement leaves every beacon visible.
export function callout(
  paint: Paint,
  mark: Marker & { world: World; hovered: boolean; known: Standing | undefined },
  group: Group | undefined,
  area: Bounds,
  clear: (x: number, y: number, w: number, h: number) => boolean,
  obstacles: Bounds[],
) {
  // Where there is fighting the name always shows, and louder where it is the Axis.
  const { fights = [], axis = false } = mark.known ?? {};
  if (!mark.mini || (!mark.hovered && !group?.hot && (!fights.length || (area.w < 480 && !axis)))) return;
  const size = area.w >= 610 ? 13 : 11;
  const title = axis ? 'The Axis' + (area.w < 610 ? '' : ' over ' + mark.world.name) : mark.world.name;
  const half = paint.width(title, size) / 2 + 6;
  const height = size * 0.74;
  const above = height + (fights.length ? 15 : 11),
    beside = half + (fights.length ? 16 : 12);
  const rise = area.w * 0.09 + above;
  const choices: XY[] = [
    ...(axis ? ([-rise, -rise * 1.35, above * 1.5].map((down) => [0, down]) as XY[]) : []),
    [0, above],
    [0, -above],
    [beside, 0],
    [-beside, 0],
    [beside, -above],
    [-beside, -above],
    [beside, above],
    [-beside, above],
  ];
  for (const [across, down] of choices) {
    const x = mark.x + across,
      y = mark.y + down;
    if (!clear(x, y, half, height)) continue;
    const tint = mark.hovered ? GOLD : fights.length ? clashColor(fights[0]!) : (group?.ink ?? '#d5ebfc');
    if (across && down) paint.line(mark.x, mark.y, x, y, tint + '86');
    metal(paint, x - half, y - height, half * 2, height * 2, 'socket');
    paint.rect(x - half, y - height, 2, height * 2, tint);
    paint.text(title, x, y, size, mark.hovered ? GOLD : axis ? '#ffc3d6' : '#edfaff', 'signal', 'center');
    obstacles.push({ x: x - half, y: y - height, w: half * 2, h: height * 2 });
    break;
  }
}

function heading(paint: Paint, state: ChartState, area: Bounds, index: number) {
  const sector = state.data.sectors[index]!;
  const { x, y, w, h } = area;
  const id = 'sector-' + sector.id;
  const tint = state.sector.id === sector.id || state.hover === id ? GOLD : '#cae3ed';
  const icon = min(h * 0.65, 20);
  const size = min(h * 0.57, w / 8, 18);
  const mid = round(y + h / 2);
  paint.image('crest' + index, x + icon / 2 + 4, mid, icon, icon, tint);
  paint.text(sector.name.toUpperCase(), x + icon + 9, mid, size, tint, 'display', 'left', w - icon - 12);
  paint.hit(id, x, y, w, h);
}

function entry(paint: Paint, state: ChartState, group: Group, area: Bounds) {
  const { x, y, w, h } = area;
  const { star, ink, active, hot, bodies } = group;
  const size = min(clamp(w / 13.3, 11.5, 14), h * 0.268);
  const nameSize = min(size + 4.5, h * 0.33, 20);
  // Round the pitch once so fractional slots cannot lose a pixel between adjacent labels.
  const row = min(26, Math.ceil(h * 0.3));
  const start = y + (h - row * 3) / 2;
  const top = round(start + row * 0.5);
  const pad = w >= 149 ? 10 : 5;
  metal(paint, x, y + 1, w, h - 3, active ? 'slot' : 'plate', hot);
  badge(paint, group, x + pad + 6, top, min(5.7, nameSize * 0.37), ink);
  paint.text(
    star.name.toUpperCase(),
    x + pad + 18,
    top,
    nameSize,
    active ? GOLD : ink,
    'display',
    'left',
    w - pad - 35,
  );
  paint.image('icon-forward', x + w - pad - 4, top, 11, 11, active ? GOLD : '#a2bdcc');
  const width = (w - pad) / 2;
  for (const [slot, body] of bodies.entries()) {
    const left = round(x + pad + (slot % 2) * width);
    const mid = top + row * (1 + Math.floor(slot / 2));
    const visible = width >= 65 && h >= 40;
    if (visible) paint.planet(body, left + 5, mid, min(6, size * 0.43), body.seed, 0.26, state.time);
    const selected = state.world.id === body.id;
    const tint = state.hover === 'cell-' + body.id ? '#ffffff' : selected ? GOLD : '#d7e2ef';
    const lead = visible ? 16 : 0;
    const fight = standing(state.theater, body.id)?.fights[0],
      mark = fight && visible ? 5 : 0;
    paint.text(body.name, left + lead, mid, size, tint, 'signal', 'left', width - lead - 6 - mark * 3.6);
    if (fight && mark) {
      const end = left + lead + min(paint.width(body.name, size), width - lead - 6 - mark * 3.6);
      clashMark(paint, fight.clash, clashColor(fight), end + mark + 4, mid, mark, null);
    }
  }
  paint.hit('system-' + star.id, x, y, w, h);
}

function toggle(paint: Paint, state: ChartState, area: Bounds, opened: boolean) {
  const { x, y, w, h } = area;
  const hot = state.hover === 'toggle-systems';
  metal(paint, x + 2, y + 1, w - 4, h - 3, 'plate', hot);
  const mid = y + h / 2;
  const icon = opened ? 'icon-back' : 'icon-field';
  const title = opened ? (w < 100 ? 'Back' : 'Back to map') : 'Systems';
  const size = clamp(w * 0.16, 11, 14);
  if (w > 106) {
    const base = x + w / 2 - paint.width(title, size) / 2;
    paint.image(icon, base - 8, mid, 13, 13, GOLD);
    paint.text(title, base + 10, mid, size, GOLD);
  } else {
    paint.image(icon, x + w / 2, mid - 8, 13, 13, GOLD);
    paint.text(title, x + w / 2, mid + 9, size, GOLD, 'signal', 'center', w - 4);
  }
  paint.hit('toggle-systems', x, y, w, h);
}

export function directory(paint: Paint, state: ChartState, groups: Map<string, Group>, layout: Arrangement) {
  const { mode, key } = layout;
  const { x, y, w, h } = key;
  const entries = Array.from(groups.values());
  if (mode === 'none') return;
  paint.rect(x, y, w, h, kit.hard);
  if (mode === 'side') {
    const span = state.level === 0 ? 36 : 0;
    const list = span ? entries.filter((entry) => entry.active) : entries;
    const row = (h - span) / list.length;
    for (const [index, group] of list.entries()) entry(paint, state, group, { x, y: y + index * row, w, h: row });
    if (span) toggle(paint, state, { x, y: y + h - span, w, h: span }, false);
    return;
  }
  if (mode === 'strip') {
    const all = state.level === 0;
    const span = all ? round(clamp(w * 0.17, 56, 114)) : 0;
    const stars = entries.filter((item) => item.star.sector === state.sector.id);
    const current = all && (w - span) / stars.length < 96;
    const visible = current ? stars.filter((star) => star.active) : stars;
    const width = (w - span) / visible.length;
    for (const [index, group] of visible.entries()) {
      entry(paint, state, group, { x: x + span + width * index + 1, y, w: width - 2, h });
    }
    if (all) toggle(paint, state, { x, y, w: span, h: h - 1 }, false);
    return;
  }
  const across = mode === 'catalog';
  const count = state.data.sectors.length;
  const side = across && h < 145 ? 37 : 0;
  const span = across && !side ? clamp(h * 0.15, 24, 42) : 0;
  const width = across ? (w - side) / count : w;
  const height = across ? h - span : h / count;
  const head = min(34, height * 0.14);
  for (const [index, sector] of state.data.sectors.entries()) {
    const left = across ? x + width * index + 1 : x;
    const top = across ? y : y + height * index;
    const space = width - (across ? 2 : 0);
    heading(paint, state, { x: left, y: top, w: space, h: head }, index);
    const list = entries.filter((entry) => entry.star.sector === sector.id);
    const row = (height - head) / list.length;
    for (const [index, group] of list.entries()) {
      entry(paint, state, group, { x: left, y: top + head + index * row, w: space, h: row });
    }
  }
  if (side) toggle(paint, state, { x: x + w - side, y, w: side, h }, true);
  else if (across) toggle(paint, state, { x, y: y + h - span, w, h: span }, true);
}
