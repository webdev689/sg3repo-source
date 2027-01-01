// The map is the control surface. Bearings live at the edges, intel and records
// only open on request. Destinations and the vessel's berth never share a button.
import type { ChartPaint } from './conquestPaint.ts';
import type { Bounds, ChartState, Paint } from './conquestTypes.ts';
import { allegiance, mission } from './conquestTypes.ts';
import { clamp, button } from './conquestBars.ts';
import { kit, metal } from './conquestSurface.ts';
import { holdingsBar, localFleet } from './conquestFronts.ts';
import { standing, fightsOf, fightAt } from './conquestWar.ts';
import { planetKinds } from '../platform/warWords.ts';
import { planetWords } from './planetWords.ts';
import { nextOrder } from './conquestHud.ts';
import { horizon } from './conquestHorizon.ts';
import { halo } from './conquestLight.ts';

const { text, ice, gold, muted } = kit;
const { min, max, round, PI } = Math;
const shadow = '#030a12e6';
const typeOf = (state: ChartState) => planetKinds[state.world.kind as keyof typeof planetKinds] ?? '';

function key(
  ui: Paint,
  state: ChartState,
  id: string,
  x: number,
  y: number,
  w: number,
  title: string,
  icon: string,
  ink: string = text,
  h = 44,
) {
  const hot = button(ui, state, id, x, y, w, h);
  const mid = round(y + h / 2);
  const guided = id === state.firstWatch?.target;
  if (guided) metal(ui, x + 2, y + 4, w - 4, h - 8, 'slot', hot);
  const color = hot ? '#ffffff' : guided ? gold : ink;
  const size = w >= 106 ? 15 : 13;
  if (icon) ui.image('icon-' + icon, title ? x + 13 : x + w / 2, mid, 17, 17, color);
  if (title) {
    const left = x + (icon ? 27 : 3);
    ui.text(title, left + 1, mid + 2, size, shadow, 'signal', 'left', w - (left - x) - 2);
    ui.text(title, left, mid, size, color, 'signal', 'left', w - (left - x) - 2);
  }
  if (hot) ui.rect(x + 3, y + h - 5, w - 6, 1, color);
}

/** Use the space between the bearing and instruments, clear of the map's selection
 * and the separate travel order. The hint has no hit box of its own. */
function watchCaption(ui: Paint, state: ChartState, left: number, right: number, mid: number) {
  if (!state.firstWatch) return right;
  const { hint } = state.firstWatch;
  const size = right - left > 300 ? 15 : 12;
  const span = min(right - left, max(114, Math.ceil(ui.width(hint, size)) + 22));
  if (span < 72) return right;
  const x = right - span;
  metal(ui, x, mid - 20, span, 40, 'socket');
  ui.rect(x, mid - 18, 2, 36, gold);
  const narrow = ui.width(hint, size) > span - 16;
  const split = narrow ? hint.lastIndexOf(' ', Math.ceil(hint.length / 2)) : -1;
  if (split > 0) {
    ui.text(hint.slice(0, split), x + 9, mid - 8, size, text, 'signal', 'left', span - 16);
    ui.text(hint.slice(split + 1), x + 9, mid + 7, size, text, 'signal', 'left', span - 16);
  } else {
    ui.text('FIRST WATCH', x + 9, mid - 8, 10, gold, 'mono', 'left', span - 16);
    ui.text(hint, x + 9, mid + 7, size, text, 'signal', 'left', span - 16);
  }
  return x - 8;
}

export function dismiss(ui: Paint, state: ChartState, width: number, h: number) {
  ui.gradient(0, 0, width, h, '#030914ec', '#07131fc4');
  key(ui, state, state.modal ? 'dir-close' : 'details', 10, 0, 110, 'MAP', 'back', ice, h);
  const title = state.modal ? 'ANDROMEDA' : state.world.name.toUpperCase() + '   /   INTEL';
  const end = watchCaption(ui, state, 223, width - 14, h / 2);
  ui.text(title, end, h / 2, 17, text, 'display', 'right', end - 130);
}

function bearing(ui: Paint, state: ChartState, width: number, height: number, pad: number) {
  const { level, sector, system, world } = state;
  const small = width < 600 || height < 420;
  const heading = [
    'ANDROMEDA',
    sector.name.toUpperCase(),
    system.name.toUpperCase() + ' SYSTEM',
    world.name.toUpperCase(),
  ][level]!;
  const sub = ['GALAXY MAP', 'SECTOR', sector.name.toUpperCase(), system.name.toUpperCase() + ' SYSTEM'][level]!;
  const font = small ? 20 : round(clamp(width * 0.024, 24, 44));
  const tools = width - pad - (width >= 930 ? 292 : width > 590 ? 190 : 132) - (state.union ? unionKey(width) : 0);
  const right = watchCaption(
    ui,
    state,
    pad + (width < 480 ? 104 : 156),
    tools - (state.firstWatch ? 5 : 0),
    max(2, pad - 4) + 22,
  );
  const x = pad + font * 0.68,
    y = pad + font * 0.96;
  const edge = pad + font * 1.78;
  const span = max(52, right - edge);
  const radius = font * 0.54;
  ui.glow(x, y, radius * 2.3, '#25bfff50');
  halo(ui, x, y, radius, radius, ice, PI * 0.63, PI * 2.36, 1.5);
  ui.triangle([x, y - radius * 1.25], [x - radius * 0.64, y + radius * 0.97], [x, y + radius * 0.47], text);
  ui.triangle([x, y - radius * 1.25], [x, y + radius * 0.47], [x + radius * 0.64, y + radius * 0.97], ice);
  ui.text(heading, edge + 1, y - font * 0.24 + 2, font, shadow, 'display', 'left', span);
  ui.text(heading, edge, y - font * 0.24, font, text, 'display', 'left', span);
  const layer = { terrain: 'FRONTS', power: 'CONTROL', lattice: 'LATTICE' }[state.layer];
  const layerSwitch = level < 2;
  const label = layerSwitch ? (width < 560 ? layer : sub + '   /   ' + layer) : 'GALAXY   /   ' + sub;
  ui.text(label, edge, y + font * 0.56, small ? 10 : 13, ice, 'mono', 'left', span);
  const hit = min(right - pad, edge - pad + max(ui.width(label, 13), ui.width(heading, font, 'display')) + 7);
  const depth = max(48, y + font);
  if (layerSwitch) button(ui, state, 'layer-cycle', level ? edge : pad, 0, level ? hit + pad - edge : hit, depth);
  if (level) button(ui, state, 'level-0', 0, 0, layerSwitch ? edge : pad + hit, depth);
  if (state.hover === (layerSwitch ? 'layer-cycle' : 'level-0')) ui.rect(edge, y + font * 0.94, min(span, 128), 1, ice);
}

/** The width of the key a Union's frigate has beside the others. */
const unionKey = (width: number) => (width >= 930 ? 90 : 44);

function instruments(ui: Paint, state: ChartState, width: number, height: number, pad: number) {
  const wide = width >= 930;
  const y = max(2, pad - 4);
  let x = width - pad;
  const tool = (id: string, caption: string, icon: string, span: number, ink: string = text) => {
    x -= span;
    key(ui, state, id, x, y, span, caption, icon, ink);
  };
  tool('tools', wide ? 'TOOLS' : '', 'field', wide ? 86 : 44, state.tools ? gold : text);
  tool('index', wide ? 'FIND' : '', 'pin', wide ? 77 : 44);
  if (state.theater) {
    const count = fightsOf(state.theater).length;
    tool('war', width > 590 ? 'WAR  ' + count : '', 'war', width > 590 ? 99 : 44, count ? '#ffa993' : text);
  }
  if (state.union) tool('union', wide ? 'UNION' : '', 'team', unionKey(width));
  const fleet = localFleet(state);
  if (!state.tools) {
    const incoming = state.signals?.incoming(state.data);
    if (state.signals?.sent(state.time)) {
      ui.text('SQUAD PINGED', width - pad - 5, y + 62, 12, '#e6c7ff', 'mono', 'right', 120);
    } else if (
      incoming &&
      (incoming.world !== state.world ||
        (incoming.site !== undefined && (state.level !== 3 || incoming.site !== state.site)))
    ) {
      const span = min(162, width * 0.47);
      const left = width - pad - span;
      ui.gradient(left, y + 44, span, 44, '#170c24e6', '#160d2000');
      key(ui, state, 'rendezvous', left, y + 44, span, incoming.label, 'pin', '#ffb7f2', 44);
    } else if (fleet && (width >= 660 || height > width || state.level === 3))
      key(ui, state, fleet.id, width - pad - 100, y + 45, 100, 'FLEETS ' + fleet.forces.length, 'ship', ice);
    return;
  }
  const rows = [
    ['cinematic', 'Hide HUD', 'view'],
    ['legend', 'Guide', 'log'],
    ['center', 'Recenter', 'target'],
  ];
  if (state.signals?.canMark) rows.unshift(['ping', 'Ping squad', 'pin']);
  if (state.level <= 1) rows.push(['camera', 'Tilt', 'swivel']);
  if (state.level === 3) rows.push(['overlay', 'Borders', 'view']);
  if (state.theater) rows.push(['fleets', 'Fleets', 'ship'], ['council', 'Council', 'team']);
  const columns = height - y - 100 < rows.length * 40 && width >= 315 ? 2 : 1;
  const lines = Math.ceil(rows.length / columns);
  const step = min(46, (height - y - 100) / lines);
  const span = 143;
  x = width - pad - span * columns;
  ui.hit('menu-panel', x, y + 44, span * columns, step * lines);
  ui.rect(x, y + 44, span * columns, step * lines, '#03101bf7');
  ui.rect(x, y + 44, span * columns, 1, ice);
  rows.forEach(([id, caption, icon], i) =>
    key(
      ui,
      state,
      id!,
      x + 7 + Math.floor(i / lines) * span,
      y + 44 + (i % lines) * step,
      span - 14,
      caption!,
      icon!,
      text,
      step,
    ),
  );
}

function landscape(ui: Paint, state: ChartState, x: number, y: number, w: number, height: number) {
  const { world } = state;
  const tall = height >= 620 && w > 180;
  const depth = round(w * 0.46);
  if (height >= 440 && w >= 154) {
    horizon(ui, world, { x, y, w, h: depth });
    y += depth + 11;
  }
  if (tall) {
    const lineHeight = 19;
    let line = '';
    for (const word of (planetWords[world.id] ?? '').split(' ')) {
      const added = line ? line + ' ' + word : word;
      if (ui.width(added, 15, 'signal') > w && line) {
        if (y > height - 193) break;
        ui.text(line, x, y + 6, 15, text, 'signal', 'left', w);
        line = word;
        y += lineHeight;
      } else line = added;
    }
    if (line && y <= height - 193) ui.text(line, x, y + 6, 15, text, 'signal', 'left', w);
    y += lineHeight + 8;
  }
  return y;
}

function readout(
  ui: Paint,
  state: ChartState,
  width: number,
  height: number,
  pad: number,
  focus?: Bounds,
  previous?: { x: number; y: number },
) {
  const { world, level } = state;
  const tall = height > width * 1.15;
  const orbit = level === 3;
  const small = width < 840 || height < 490;
  const size = small ? 17 : 24;
  const hit = height < 380 ? 34 : 42;
  const w = tall ? width - 2 * pad : round(min(clamp(width * 0.216, 132, 326), width * 0.284));
  let left = orbit || !focus || focus.x + focus.w / 2 > width * 0.55;
  let x = left || tall ? pad : width - pad - w;
  let y = tall
    ? height - (orbit ? 166 : 144)
    : orbit
      ? pad + (small ? 62 : 88)
      : round(clamp((focus ? focus.y + focus.h / 2 : height * 0.47) - 55, min(98, height * 0.27), height - 158));
  // Prefer the side away from the inspected world. A small screen or
  // rotated sector may put a selectable world there. Move the reading
  // before giving its commands priority over the target under them.
  if (previous) {
    x = previous.x;
    y = previous.y;
    left = x === pad;
  } else if (!tall && !orbit && ui.crowded) {
    const top = min(119, height * 0.29);
    const bottom = height - (small ? 146 : 197);
    const goal = y;
    let best = Infinity;
    for (const side of [left, !left]) {
      const start = side ? pad : width - pad - w;
      for (let i = 0; i <= 14; i++) {
        const local = i ? round(top + ((bottom - top) * (i - 1)) / 13) : goal;
        const over = ui.crowded({ x: start - 7, y: local - 11, w: w + 14, h: size + hit + 48 });
        const score =
          over * height + Math.abs(local - goal) + (start === pad ? 0 : 1) + (side === left ? 0 : height * 0.35);
        if (score < best) {
          best = score;
          x = start;
          y = local;
        }
      }
      if (best < height * 0.35) break;
    }
    left = x === pad;
  }
  const surface = tall && orbit;
  if (surface && focus && focus.y > 205 && width >= 350) {
    const card = min(165, w * 0.42),
      top = 111;
    horizon(ui, world, { x, y: top, w: card, h: 70 });
    const story = planetWords[world.id] ?? '';
    const span = w - card - 13;
    const lines: string[] = [];
    let words = '';
    for (const word of story.split(' ')) {
      const more = words ? words + ' ' + word : word;
      if (words && ui.width(more, 13, 'signal') > span) {
        lines.push(words);
        words = word;
      } else words = more;
    }
    if (words) lines.push(words);
    if (lines.length <= 5)
      lines.forEach((line, i) =>
        ui.text(line, x + card + 13, top + 35 + (i - (lines.length - 1) / 2) * 16, 13, text, 'signal', 'left', span),
      );
  }
  if (surface) y = height - 164;
  if (!tall && orbit) y = landscape(ui, state, x, y, w, height);
  const info = standing(state.theater, world.id);
  const name = orbit
    ? typeOf(state)
    : level === 2 && !tall && !small
      ? world.name.toUpperCase() + '   /   ' + typeOf(state).toUpperCase()
      : world.name.toUpperCase();
  const tint = orbit ? ice : gold;
  const span = surface ? w - 94 : w;
  const strong = small ? 12 : 15;
  const summary =
    level === 2 && !small && !tall
      ? state.sector.name +
        '   /   ' +
        (world.regions.length ? world.regions.length + ' regions' : allegiance(state, world))
      : allegiance(state, world);
  // A retiring caption is pinned in place. Only the live caption can
  // point at a moving world, using its current on-screen coordinates.
  if (level < 2 && !tall && focus && !previous) {
    const endX = left ? focus.x - 9 : focus.x + focus.w + 9;
    const startX = left ? x + w : x;
    const mid = focus.y + focus.h / 2;
    const joint = startX + (left ? 1 : -1) * min(21, w * 0.11);
    if ((endX - joint) * (left ? 1 : -1) > 26 && mid > 58 && mid < height - 60) {
      ui.line(startX, y + 4, joint, y + 4, gold + 'a5');
      ui.line(joint, y + 4, endX, mid, gold + '66');
      ui.circle(joint, y + 4, 2, gold);
    }
  }
  if (!orbit) {
    ui.gradient(
      x - 7,
      y - 10,
      w + 14,
      size + hit + 45,
      width < 650 && !tall ? '#030b15ef' : '#030b15d2',
      width < 650 && !tall ? '#030b1599' : '#030b1500',
    );
    ui.rect(x, y - 4, min(36, w * 0.21), 2, gold);
  }
  ui.text(name, x + 1, y + size * 0.64 + 1, size, shadow, 'display', 'left', span);
  ui.text(name, x, y + size * 0.64, size, tint, 'display', 'left', span);
  const known = (level !== 2 || small || tall) && info && info.regions.length;
  const line = y + size + 12;
  ui.text(summary, x + 1, line + 1, strong, shadow, 'signal', 'left', span);
  ui.text(summary, x, line, strong, text, 'signal', 'left', span);
  if (known) holdingsBar(ui, info, { x, y: line + 13, w: span, h: 4 });
  const full = level <= 1;
  const more = surface ? y : line + (known ? 19 : 10);
  const half = full ? min(110, w * 0.51) : min(99, w);
  if (full) key(ui, state, 'open-system', x, more, half, 'System', half < 75 ? '' : 'forward', ice, hit);
  const start = full ? x + half : surface ? x + w - 89 : x;
  key(
    ui,
    state,
    'details',
    start,
    more,
    full ? min(92, w - half) : min(89, w),
    'Intel',
    w - half < 72 && full ? '' : 'log',
    muted,
    hit,
  );
  return { x, y };
}

function siteLine(ui: Paint, state: ChartState, x: number, y: number, w: number) {
  const { site, world } = state;
  const count = world.regions.length;
  const place = world.regions[site];
  if (!place) return;
  const fight = fightAt(state.theater, place.id);
  const label = place.name + mission(state, place.id);
  const ink = fight ? gold : text;
  ui.gradient(x, y, w, 44, '#05152214', '#03121eed');
  for (const dir of [-1, 1]) {
    const id = 'site-' + ((site + dir + count) % count);
    key(ui, state, id, dir < 0 ? x : x + w - 44, y, 44, '', dir < 0 ? 'back' : 'forward', ink, 44);
  }
  ui.text(label, x + w / 2 + 1, y + 23, 15, shadow, 'signal', 'center', w - 88);
  ui.text(label, x + w / 2, y + 22, 15, ink, 'signal', 'center', w - 88);
}

function foot(ui: Paint, state: ChartState, width: number, height: number, pad: number) {
  const small = width < 660 || height < 400;
  const inset = width < 400 ? 2 : pad;
  const h = small ? 44 : 50;
  const y = height - h - (small ? 2 : pad * 0.63);
  const side = width < 390 ? 36 : small ? 42 : 48;
  const corner = width < 660 ? side * 2 : width > 900 ? 200 : 130;
  const w = min(width - 2 * (corner + inset + 2), clamp(width * 0.245, 218, 362));
  const x = (width - w) * 0.5;
  const top = state.level === 0;
  const back = top ? (state.union ? 'DECK' : 'BRIDGE') : 'BACK';
  key(ui, state, top ? 'bridge' : 'up', inset, y, corner - side, corner >= 130 ? back : '', 'back', text, h);
  if (state.at) key(ui, state, 'position', inset + corner - side, y, side, '', 'ship', ice, h);
  const right = width - inset;
  key(ui, state, 'zoom-in', right - side, y, side, '', 'plus', text, h);
  key(ui, state, 'zoom-out', right - side * 2, y, side, '', 'minus', text, h);
  if (corner >= 130) key(ui, state, 'center', right - side * 3, y, side, '', 'target', muted, h);
  if (state.level === 3) siteLine(ui, state, x, y - 45, w);
  const { id, title, blocked, back: goBack } = nextOrder(state);
  const hot = button(ui, state, id, x, y, w, h);
  const tint = blocked ? muted : id === 'warp' ? gold : ice;
  const mid = y + h * 0.5;
  const font = small ? 14 : 18;
  ui.gradient(x, y + 2, w, h - 4, hot ? '#234358ef' : '#071824ef', '#010912f7');
  ui.rect(x, y + 2, w, 1, tint + 'bb');
  ui.rect(x + w * 0.25, y + h - 3, w * 0.5, 2, tint);
  for (const end of [x, x + w - 2]) {
    ui.rect(end, y + 2, 2, 9, tint);
    ui.rect(end, y + h - 11, 2, 9, tint);
  }
  const label = title.toUpperCase();
  const offset = w >= 190 ? 24 : 0;
  const len = min(w - 18 - offset, ui.width(label, font, 'display'));
  const start = x + (w - len + offset) * 0.5;
  if (offset)
    ui.image(
      blocked ? 'icon-lock' : goBack ? 'icon-back' : id === 'warp' ? 'icon-ship' : 'icon-target',
      start - 18,
      mid,
      16,
      16,
      tint,
    );
  ui.text(label, start, mid, font, hot ? text : tint, 'display', 'left', len);
}

export type Annotation = {
  view: ChartState;
  focus: Bounds | undefined;
  position: { x: number; y: number } | undefined;
  heading: number;
  label: number;
};

export function projection(
  ui: ChartPaint,
  state: ChartState,
  width: number,
  height: number,
  focus?: Bounds,
  exposure = 1,
  progress = 1,
  outgoing?: Annotation,
) {
  if (state.cinematic || state.course) return { view: state, focus, position: undefined, heading: 0, label: 0 };
  const pad = round(clamp(min(width, height) * 0.032, 8, 37));
  const tall = height > width * 1.15;
  const table = state.level <= 1;
  ui.gradient(0, 0, width, min(126, height * 0.23), table ? '#01081391' : '#010813c6', '#01081300');
  const depth = tall ? 202 : min(158, height * 0.25);
  ui.gradient(0, height - depth, width, depth, '#02091300', table && !tall ? '#0209129b' : '#020912d9');
  // Keep the last annotation in its chosen screen location as the anchor
  // takes off. A receding field has no live controls or layout obstacles.
  const screen = { x: 0, y: 0, scale: 1, active: false };
  const fade = clamp((progress - 0.035) / 0.37, 0, 1);
  const remaining = 1 - fade * fade * (3 - 2 * fade);
  const previous =
    outgoing && remaining > 0
      ? { ...outgoing, heading: outgoing.heading * remaining, label: outgoing.label * remaining }
      : undefined;
  if (previous) {
    const old = previous.view;
    if (previous.heading > 0)
      ui.plane({ ...screen, opacity: previous.heading }, () => bearing(ui, old, width, height, pad));
    if (previous.label > 0)
      ui.plane({ ...screen, opacity: previous.label }, () =>
        readout(ui, old, width, height, pad, previous.focus, previous.position),
      );
  }
  const heading = outgoing ? clamp((progress - 0.31) / 0.32, 0, 1) : 1;
  if (heading >= 1) bearing(ui, state, width, height, pad);
  else if (heading > 0)
    ui.plane({ ...screen, opacity: heading, active: heading >= 0.6 }, () => bearing(ui, state, width, height, pad));
  const reveal = max(0, (exposure - 0.53) / 0.47);
  const label = () => readout(ui, state, width, height, pad, focus);
  const position =
    reveal >= 0.999
      ? label()
      : reveal > 0
        ? ui.plane({ ...screen, opacity: reveal, active: reveal >= 0.55 }, label)
        : undefined;
  foot(ui, state, width, height, pad);
  instruments(ui, state, width, height, pad);
  // Carry only the dominant annotation into a reversal. A half-faded
  // caption must never flash back to its fully settled brightness.
  if (previous && previous.heading > heading) return previous;
  return { view: { ...state, hover: '' }, focus, position, heading, label: reveal };
}
