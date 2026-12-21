// Logical-pixel HUD. The controls and their hit regions use the same measured bounds,
// including the cropped rows in a scrolled briefing. Scene geometry lives in the chart.
import { survey, type Paint, type Bounds, type ChartState } from './conquestTypes.ts';

import { GOLD, MUTED, TEXT, WHITE, clamp, layout, mast, toolbar, button } from './conquestBars.ts';
export { layout };

const INK = '#08131c';
const LINE = '#273a46';
const ALERT = '#ff998a';
const round = Math.round;

function wrap(paint: Paint, text: string, size: number, width: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (line && paint.width(next, size) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function measure(paint: Paint, state: ChartState, width: number, height: number) {
  const box = layout(width, height).brief;
  const tight = box.h < 325 || box.w < 300;
  const small = box.h < 530;
  const pad = tight ? 10 : small ? 14 : round(clamp(width * (state.level <= 1 ? 0.0205 : 0.016), 18, 34));
  const spread = box.w >= 650;
  const column = spread ? round((box.w - pad * 3) / 2) : box.w - pad * 2;
  const table = state.level <= 1,
    orbit = state.level === 3;
  const sites = state.world.regions.length;
  const text = tight ? 11 : small && !spread ? 12 : round(clamp(width * 0.01, 13, 16));
  const gap = tight ? 6 : small ? 9 : round(clamp(height * 0.018, 11, 22));
  const hintSize = table && box.h >= 400 ? text + 1 : text;
  const note =
    table && state.layer !== 'terrain'
      ? (state.layer === 'power' ? 'Control' : 'Lattice') + ' data unavailable'
      : orbit
        ? (state.world.regions[state.site]?.name ?? '')
        : '';
  const hint = wrap(paint, note, hintSize, column - 25);
  const buttonHeight = tight ? 38 : small ? 44 : round(clamp(height * 0.066, 46, 59));
  const tip = hint.length * round(hintSize * 1.39);
  const footerHeight =
    (spread ? Math.max(buttonHeight, tip) : buttonHeight + (hint.length ? tip + gap : 0)) + pad + gap;
  const body = Math.max(1, box.h - footerHeight);
  const worldRow = tight ? 48 : small ? 55 : 74;
  const strength =
    spread && !tight
      ? 132
      : tight
        ? 75
        : small
          ? 94
          : table
            ? round(clamp(box.h * 0.186, 118, 170))
            : round(clamp(box.h * 0.164, 110, 140));
  const resistance = tight ? 27 : small ? 33 : 48;
  const brief = wrap(paint, state.world.brief, text, column);
  const withBrief = table && sites > 0 && (body >= 300 || spread);
  const storyHeight = withBrief ? brief.length * round(text * 1.5) + gap * 2 : 0;
  const siteHeight = tight ? 34 : small ? 37 : 46;
  const title = tight ? 42 : small && !spread ? 52 : 80;
  const rowHeader = tight ? 24 : small ? 28 : 39;
  const list = sites ? rowHeader + siteHeight * sites + 4 : 0;
  const reportHeight = !small && !table && !orbit && sites ? 92 : 0;
  const available = body - strength - resistance - storyHeight;
  const hero = orbit
    ? title
    : table
      ? round(
          clamp(
            spread ? Math.min(body - storyHeight, 192) : Math.min(available, height * (small ? 0.128 : 0.31)),
            tight ? 55 : small ? 78 : 146,
            390,
          ),
        )
      : round(
          clamp(
            spread
              ? Math.min(body - worldRow, 180)
              : Math.min(body - worldRow - strength - resistance - reportHeight, height * 0.24),
            tight ? 68 : small ? 97 : 140,
            290,
          ),
        );
  const sanctuary = !sites ? (tight ? 125 : small ? 146 : 194) : 0;
  const head = hero + storyHeight + (state.level === 2 ? worldRow : 0);
  const details = sites ? strength + (orbit ? list : resistance + reportHeight) : sanctuary;
  const total = spread
    ? Math.max(head + (orbit && sites ? strength : 0), details - (orbit && sites ? strength : 0))
    : head + details;
  return {
    box,
    pad,
    column,
    tight,
    small,
    spread,
    table,
    orbit,
    sites,
    text,
    gap,
    hintSize,
    hint,
    buttonHeight,
    footerHeight,
    body,
    worldRow,
    strength,
    resistance,
    brief,
    withBrief,
    siteHeight,
    rowHeader,
    hero,
    reportHeight,
    head,
    total,
  };
}
type Metrics = ReturnType<typeof measure>;

/** Wheel and touch clamping share the painted rows' measurements. */
export function briefScrollMax(paint: Paint, state: ChartState, width: number, height: number): number {
  const { total, body } = measure(paint, state, width, height);
  return Math.max(0, total - body);
}

function worldHero(paint: Paint, state: ChartState, metrics: Metrics, view: Bounds, top: number) {
  const { box, pad, hero, column, table, tight, small, spread, text, brief, withBrief, orbit, gap } = metrics;
  const x = box.x + pad,
    end = x + column,
    foot = top + hero;
  const extent = column + 2 * pad;
  const title = round(
    tight
      ? 24
      : small && !spread
        ? clamp(column * 0.096, 26, 39)
        : table
          ? clamp(column * 0.167, 38, 70)
          : clamp(column * 0.12, 33, 54),
  );
  const status = survey(state.world);
  const detail = tight ? 10 : small ? 11 : 13;
  const statusWidth = paint.width(status, detail) + 15;
  const label = (left: number, y: number) => {
    paint.triangle([left, y], [left + 4, y - 4], [left + 4, y + 4], GOLD);
    paint.triangle([left + 4, y - 4], [left + 4, y + 4], [left + 8, y], GOLD);
    paint.text(status, left + 15, y, detail, TEXT);
  };
  if (!orbit && foot > view.y) {
    const crop = {
      x: box.x,
      y: Math.max(view.y, top),
      w: spread ? extent - pad / 2 : extent,
      h: Math.min(view.y + view.h, foot) - Math.max(view.y, top),
    };
    if (crop.h > 0) {
      paint.clip(crop);
      paint.rect(box.x, top, extent, hero, '#050d16');
      const radius = round(
        table
          ? Math.min(extent * (state.world.ring ? 0.37 : 0.49), hero * (state.world.ring ? 0.62 : 0.74))
          : Math.min(extent * (state.world.ring ? 0.158 : 0.202), hero * 0.43),
      );
      const centre = round(box.x + extent * (table ? 0.776 : state.world.ring ? 0.802 : 0.774));
      const equator = round(top + hero * (table ? 0.77 : 0.49));
      paint.glow(centre, equator, radius * 1.65, '#517e9f99');
      paint.planet(
        state.world,
        centre,
        equator,
        radius,
        state.world.kind === 'raum' ? 0.22 * Math.sin(0.15 * state.time) : state.time * (table ? 0.053 : 0.12) + 0.25,
        0.18,
        state.time,
      );
      if (table) {
        paint.gradient(box.x, top + hero * 0.2, extent, hero * 0.8, '#07111a00', '#0a1721ff');
      } else paint.rect(box.x, foot - 1, extent, 1, LINE);
      paint.clip(view);
    }
  }
  if (table) {
    const baseline = foot - title * 0.58 - (small ? 4 : 7);
    const metaY = baseline - title * 0.68 - (small ? 4 : 7);
    const meta = tight ? 9 : small ? 10 : 12;
    const sector = state.sector.name.toUpperCase();
    const after = x + paint.width(sector, meta) + 9;
    paint.text(sector, x, metaY, meta, '#b3cfda');
    paint.rect(after, metaY, 20, 1, '#a3bec9');
    paint.text(state.system.name.toUpperCase(), after + 29, metaY, meta, '#b3cfda');
    paint.text(state.world.name.toUpperCase(), x, baseline, title, WHITE, 'display', 'left', column - statusWidth - 10);
    label(end - statusWidth, baseline + (small ? 6 : 1));
    if (withBrief)
      brief.forEach((line, index) =>
        paint.text(line, x, foot + gap + (index + 0.5) * round(text * 1.5), text, '#b5c8cd'),
      );
  } else if (orbit) {
    const names: Record<string, string> = {
      frost: 'Ice',
      cinder: 'Volcanic',
      spore: 'Fungal',
      gas: 'Gas giant',
      raum: 'Home',
    };
    paint.text(
      ((names[state.world.kind] ?? state.world.kind) + ' / ' + state.system.name).toUpperCase(),
      x,
      top + hero * 0.27,
      detail,
      MUTED,
      'signal',
    );
    paint.text(
      state.world.name.toUpperCase(),
      x,
      top + hero * 0.67,
      title,
      WHITE,
      'display',
      'left',
      column - statusWidth - 8,
    );
    label(end - statusWidth, top + hero * 0.58);
  } else {
    const width = column * 0.55;
    const story = wrap(paint, state.world.brief, text, width);
    const visible = hero * 0.34 + title * 0.5 + 39 + (story.length - 0.5) * text * 1.45 < hero - 5;
    const middle = top + hero * (visible ? 0.34 : 0.47);
    paint.text(
      state.system.name.toUpperCase() + ' SYSTEM',
      x,
      middle - title * 0.5 - (tight ? 2 : 7),
      detail,
      MUTED,
      'signal',
      'left',
      width,
    );
    paint.text(state.world.name.toUpperCase(), x, middle, title, WHITE, 'display', 'left', width);
    label(x, middle + title * 0.5 + (tight ? 5 : 12));
    if (visible)
      story.forEach((line, index) =>
        paint.text(line, x, middle + title * 0.5 + 39 + index * text * 1.45, text, '#b5c8cd'),
      );
  }
}

function worldTabs(paint: Paint, state: ChartState, metrics: Metrics, top: number) {
  const { box, pad, column, worldRow, small, tight } = metrics;
  const worlds = state.data.worlds.filter((body) => body.system === state.system.id);
  const slot = (column + 5) / worlds.length;
  worlds.forEach((body, index) => {
    const x = box.x + pad + slot * index,
      w = slot - 5,
      mid = round(x + w / 2);
    button(paint, state, 'world-' + body.id, x, top, w, worldRow);
    const here = body === state.world;
    if (here) paint.gradient(x, top, w, worldRow, '#ffc46b00', '#ffc46b18');
    paint.planet(
      body,
      mid,
      round(top + worldRow * 0.38),
      round(worldRow * (body.ring ? 0.16 : 0.19)),
      0.11 * state.time + index * 0.34,
      0.18,
      state.time,
    );
    paint.text(
      body.name,
      mid,
      top + worldRow * 0.78,
      tight ? 10 : small ? 11 : 12,
      here ? GOLD : TEXT,
      'mono',
      'center',
      w - 2,
    );
    paint.rect(x, top + worldRow - 2, w, here ? 2 : 1, here ? GOLD : '#405963');
  });
}

function regions(paint: Paint, state: ChartState, metrics: Metrics, x: number, y: number) {
  const { column, strength, sites, text, tight, small, pad } = metrics;
  const heading = tight ? 10 : small ? 11 : 13;
  const right = x + column;
  paint.rect(x, y, column, 1, LINE);
  paint.text('REGION CONTROL', x, y + strength * 0.19, heading, TEXT, 'signal', 'left', column * 0.56);
  paint.text(
    Math.floor(sites / 2) + 1 + ' of ' + sites + ' to hold',
    right,
    y + strength * 0.19,
    Math.min(heading, 12),
    MUTED,
    'mono',
    'right',
    column * 0.43,
  );
  const strip = y + round(strength * 0.34),
    barHeight = tight ? 5 : small ? 6 : 8;
  const span = (column + 4) / sites;
  state.world.regions.forEach((_site, index) => {
    const left = round(x + index * span),
      size = round(x + (index + 1) * span) - 4 - left;
    paint.rect(left, strip, size, barHeight, metrics.orbit && state.site === index ? GOLD : '#37505f');
  });
  const icon = tight ? 15 : small ? 18 : 23;
  const slot = (column + pad) / 2;
  state.data.factions.forEach((team, index) => {
    const left = round(x + slot * (index % 2)),
      mid = round(y + strength * (index < 2 ? 0.59 : 0.82));
    paint.image('faction' + index, left + icon / 2, mid, icon, icon);
    paint.text(team.short, left + icon + 6, mid, text, TEXT, 'mono', 'left', slot - pad - icon - 18);
    paint.text('—', left + slot - pad, mid, text, team.color, 'mono', 'right');
  });
}
function resistance(paint: Paint, metrics: Metrics, x: number, y: number) {
  const { text, resistance, column } = metrics;
  paint.rect(x, y, column, 1, LINE);
  paint.image('icon-hazard', x + 7, y + resistance * 0.55, 15, 15, ALERT);
  const space = column - 32 - paint.width('Unavailable', text);
  const label = paint.width('Lattice activity', text) <= space ? 'Lattice activity' : 'Lattice';
  paint.text(label, x + 23, y + resistance * 0.55, text, ALERT, 'mono', 'left', space);
  paint.text('Unavailable', x + column, y + resistance * 0.55, text, TEXT, 'mono', 'right');
}
function reportSystem(paint: Paint, state: ChartState, metrics: Metrics, x: number, y: number) {
  const { column } = metrics;
  const worlds = state.data.worlds.filter((body) => body.system === state.system.id);
  paint.rect(x, y, column, 1, LINE);
  paint.text(state.system.name.toUpperCase(), x, y + 20, 13, MUTED, 'signal');
  paint.text(worlds.length + ' worlds', x + column, y + 20, 12, TEXT, 'mono', 'right');
  wrap(paint, state.system.brief, 13, column).forEach((line, index) =>
    paint.text(line, x, y + 45 + index * 17, 13, TEXT),
  );
}

function landing(paint: Paint, state: ChartState, metrics: Metrics, x: number, y: number) {
  const { column, rowHeader, siteHeight, text, tight } = metrics;
  const size = Math.min(text, 13),
    right = x + column;
  paint.text('LANDING SITE', x, y + rowHeader / 2, size, TEXT, 'signal');
  paint.text('CONTROL UNAVAILABLE', right, y + rowHeader / 2, size, MUTED, 'mono', 'right', column * 0.5);
  state.world.regions.forEach((region, index) => {
    const top = y + rowHeader + siteHeight * index;
    const mid = round(top + siteHeight / 2);
    const selected = index === state.site;
    const label = '—';
    const limit = right - 9 - paint.width(label, size);
    paint.rect(x, top + 2, column, siteHeight - 4, selected ? '#a67b46' : '#233844');
    paint.rect(x + 1, top + 3, column - 2, siteHeight - 6, selected ? '#291f13' : '#0b1b27');
    if (selected) paint.rect(x, top + 2, 3, siteHeight - 4, GOLD);
    button(paint, state, 'site-' + index, x, top, column, siteHeight);
    if (!tight) paint.text(String(index + 1).padStart(2, '0'), x + 8, mid, size - 1, MUTED);
    const name = x + (tight ? 7 : 30),
      width = limit - name - (tight ? 20 : 43);
    paint.text(region.name, name, mid, size, selected ? GOLD : TEXT, 'mono', 'left', width);
    paint.text(label, right - 8, mid, size, MUTED, 'mono', 'right');
  });
}
function anchorage(paint: Paint, state: ChartState, metrics: Metrics, x: number, top: number) {
  const { text, column, tight } = metrics;
  const icon = tight ? 22 : 32;
  paint.rect(x, top, column, 1, LINE);
  state.data.factions.forEach((_team, index) =>
    paint.image('faction' + index, x + icon / 2 + index * (icon + 12), top + icon, icon, icon),
  );
  const y = top + 2 * icon + 5;
  paint.text('SHARED ANCHORAGE', x, y, tight ? 17 : 21, WHITE, 'display', 'left', column);
  const lines = wrap(paint, 'All four factions can dock here. The safe city is protected from conquest.', text, column);
  lines.forEach((line, index) => paint.text(line, x, y + 25 + index * text * 1.35, text, TEXT));
}

function footer(paint: Paint, state: ChartState, metrics: Metrics) {
  const { box, hint, spread, table, tight, small, pad, column, buttonHeight, hintSize, gap, orbit } = metrics;
  const left = box.x + pad,
    top = box.y + metrics.body;
  const x = spread ? left + column + pad : left;
  const y = box.y + box.h - pad - buttonHeight;
  const pitch = round(hintSize * 1.39);
  const baseline = spread ? top + gap + (metrics.footerHeight - pad - gap - hint.length * pitch) / 2 : top + gap;
  if (hint.length) {
    paint.image(orbit ? 'icon-target' : 'icon-warning', left + 8, baseline + (hint.length * pitch) / 2, 16, 16, GOLD);
    hint.forEach((line, index) =>
      paint.text(
        line,
        left + 25,
        baseline + (index + 0.5) * pitch,
        hintSize,
        orbit ? GOLD : TEXT,
        'mono',
        'left',
        column - 25,
      ),
    );
  }
  const id = table ? 'open-system' : orbit ? 'return' : 'inspect';
  const title = table ? 'Explore ' + state.system.name : orbit ? 'Return to chart' : 'Inspect ' + state.world.name;
  const angle = 9,
    end = x + column,
    base = y + buttonHeight;
  const color = button(paint, state, id, x, y, column, buttonHeight) ? '#ffdc9a' : '#f6c57d';
  paint.rect(x, y, column - angle, buttonHeight, color);
  paint.rect(end - angle, y, angle, buttonHeight - angle, color);
  paint.triangle([end - angle, base], [end - angle, base - angle], [end, base - angle], color);
  const tint = '#1b1919',
    mid = round(y + buttonHeight / 2);
  const size = tight ? 16 : small ? 18 : round(clamp(column * 0.055, 18, 25));
  const action = title.toUpperCase();
  const width = Math.min(column - 49, paint.width(action, size, 'display'));
  const contentX = table ? x + (tight ? 11 : 21) : x + (column - width) / 2 + (orbit ? -14 : 14);
  paint.text(action, contentX, mid, size, tint, 'display', 'left', column - 49);
  if (!orbit && !table) paint.image('icon-target', contentX - 22, mid, 14, 14, tint);
  else paint.image('icon-' + (orbit ? 'back' : 'forward'), table ? end - 24 : contentX + width + 19, mid, 14, 14, tint);
}

export function drawHud(paint: Paint, state: ChartState, width: number, height: number): void {
  const { stage } = layout(width, height);
  const metrics = measure(paint, state, width, height);
  const { box, body, pad, column, spread, orbit, head, strength, sites, total, reportHeight } = metrics;
  mast(paint, state, width, stage.y);
  toolbar(paint, state, stage);
  paint.gradient(box.x, box.y, box.w, box.h, '#0b1923', INK);
  const limit = Math.max(0, total - body);
  const offset = round(clamp(state.modal ? 0 : state.scroll, 0, limit));
  const view = { ...box, h: body };
  const top = box.y - offset;
  const left = box.x + pad,
    right = spread ? left + column + pad : left;
  const detail = spread ? top : top + head;
  paint.clip(view);
  worldHero(paint, state, metrics, view, top);
  if (state.level === 2) worldTabs(paint, state, metrics, top + metrics.hero);
  if (sites) {
    regions(paint, state, metrics, orbit ? left : right, orbit ? top + metrics.hero : detail);
    if (orbit) landing(paint, state, metrics, right, detail + (spread ? 0 : strength));
    else resistance(paint, metrics, right, detail + strength);
    if (reportHeight) reportSystem(paint, state, metrics, right, top + Math.max(body, total) - reportHeight);
  } else anchorage(paint, state, metrics, right, detail);
  paint.clip(null);
  footer(paint, state, metrics);
  if (limit) {
    const height = (body * body) / total;
    paint.rect(box.x + box.w - 5, box.y + ((body - height) * offset) / limit, 3, height, '#54778d');
  }
  if (box.x) paint.rect(box.x, box.y, 1, box.h, '#344650');
  else paint.rect(box.x, box.y, box.w, 1, '#344650');
}
