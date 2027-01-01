// Logical-pixel HUD. The controls and their hit regions use the same measured bounds,
// including the cropped rows in a scrolled briefing. Scene geometry lives in the chart.
import { planetKinds } from '../platform/warWords.ts';
import { groundSite, mission, passage, refusal, survey } from './conquestTypes.ts';
import type { Bounds, ChartState, Paint, World } from './conquestTypes.ts';

import { drawSupply, supplyCard } from './conquestSupply.ts';
import { heading, kit, metal, columnLight } from './conquestSurface.ts';
import { halo } from './conquestLight.ts';
import { holdingsBar } from './conquestFronts.ts';
import { frontsPanel, givesPanel, reportHeights } from './conquestReport.ts';
import { standing } from './conquestWar.ts';
import { holderColor } from './frontWords.ts';
import { planetWords } from './planetWords.ts';
import { GOLD, MUTED, TEXT, WHITE, clamp, layout, button, chartAction } from './conquestBars.ts';
export { layout };

/** All ordinary navigation uses the whole view. Only an instrument the
 * player opened can reserve a column. Leave room below a tall phone for the selection. */
export function plot(state: ChartState, width: number, height: number): Bounds {
  if (state.modal || state.details)
    return layout(width, height, state.modal === 'fleets' || state.modal === 'council').stage;
  if (height > width * 1.15) {
    const top = Math.min(74, height * 0.105);
    const foot = state.level === 3 ? 144 : 157;
    return { x: 0, y: top, w: width, h: Math.max(100, height - top - foot) };
  }
  return { x: 0, y: 0, w: width, h: height };
}

const LINE = kit.line;
const ALERT = '#ff998a';
const round = Math.round;

function wrap(paint: Paint, text: string, size: number, width: number, face: 'signal' | 'mono' = 'signal') {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (line && paint.width(next, size, face) > width) {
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
  const pad = tight ? 10 : small ? 14 : round(clamp(width * 0.016, 16, 28));
  const spread = box.w >= 650;
  const column = spread ? round((box.w - pad * 3) / 2) : box.w - pad * 2;
  const table = state.level <= 1,
    orbit = state.level === 3;
  const sites = state.world.regions.length;
  const text = tight ? 11 : small && !spread ? 12 : round(clamp(width * 0.0115, 14, 18));
  const gap = tight ? 6 : small ? 9 : round(clamp(height * 0.018, 11, 22));
  const hintSize = table && box.h >= 400 ? text + 1 : text;
  const told = !!standing(state.theater, state.world.id);
  const note = table && state.layer !== 'terrain' && !state.theater ? 'No war report yet' : '';
  const hint = wrap(paint, note, hintSize, column - 25, 'mono');
  const buttonHeight = small ? 44 : round(clamp(height * 0.066, 46, 59));
  // A planet of gas has nowhere to land, so there is no site to go through.
  const picker = orbit && groundSite(state) ? (small ? 44 : 52) : 0;
  const tip = picker || hint.length * round(hintSize * 1.39);
  const footerHeight = (spread ? Math.max(buttonHeight, tip) : buttonHeight + (tip ? tip + gap : 0)) + pad + gap;
  const body = Math.max(1, box.h - footerHeight);
  const worldRow = tight ? 44 : small ? 50 : 58;
  const strength =
    spread && !tight
      ? 132
      : tight
        ? 75
        : small
          ? 94
          : table
            ? round(clamp(box.h * 0.234, 132, 194))
            : round(clamp(box.h * 0.204, 116, 164));
  const { fronts: fights, gives } = reportHeights(state, { tight, small, text, gap, body });
  const post = supplyCard(state, tight, small);
  const fronts = fights + (post?.height ?? 0);
  const resistance = tight ? 27 : small ? 33 : 48;
  const brief = wrap(paint, planetWords[state.world.id] ?? '', text, column - 18);
  const title = tight ? 42 : small && !spread ? 47 : 80;
  const story = brief.length * round(text * 1.5) + gap * 2;
  // Over ground the Lattice has a row of its own only where the war is told, and there is room under the front.
  const row = !orbit || (told && title + fronts + gives + strength + resistance <= body);
  const report = fronts + gives + (row ? resistance : 0);
  // With a war to tell of, the planet's own words are said only where they fit above it.
  const room = body - (spread ? 0 : strength + report);
  const withBrief =
    sites > 0 &&
    (orbit
      ? title + story <= room
      : table && (told ? (tight ? 72 : small ? 86 : 136) + story <= room : body >= 225 || spread));
  const storyHeight = withBrief ? story : 0;
  const reportHeight = !small && !table && !orbit && sites && !told ? 92 : 0;
  const available = room - storyHeight;
  const hero = orbit
    ? title
    : table
      ? round(
          clamp(
            spread ? Math.min(body - storyHeight, 192) : Math.min(available, height * (small ? 0.33 : 0.36)),
            tight ? 72 : small ? 86 : 136,
            220,
          ),
        )
      : round(
          clamp(
            spread
              ? Math.min(body - worldRow, 180)
              : Math.min(body - worldRow - strength - report - reportHeight, height * 0.24),
            tight ? 68 : small || told ? 97 : 140,
            150,
          ),
        );
  const sanctuary = !sites ? (tight ? 125 : small ? 146 : 194) : 0;
  const head = hero + storyHeight + (state.level === 2 ? worldRow : 0);
  const details = sites ? strength + report + reportHeight : sanctuary;
  const total = spread ? Math.max(head, details) : head + details;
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
    row,
    fronts,
    post,
    gives,
    brief,
    withBrief,
    picker,
    hero,
    reportHeight,
    head,
    details,
    total,
  };
}
type Metrics = ReturnType<typeof measure>;

const kindOf = ({ kind }: World) => planetKinds[kind as keyof typeof planetKinds];

function worldHero(paint: Paint, state: ChartState, metrics: Metrics, view: Bounds, top: number) {
  const { box, pad, hero, column, table, tight, small, text, brief, withBrief, orbit, gap } = metrics;
  const x = box.x + pad;
  const y = top + gap;
  const h = hero - gap;
  const { world, system, sector } = state;
  const detail = tight ? 10 : small ? 11 : 13;
  const name = world.name.toUpperCase();
  const kind = kindOf(world).toUpperCase();
  const status = survey(world).toUpperCase();
  if (orbit) {
    const limit = column - Math.min(column * 0.38, paint.width(status, detail, 'mono')) - 10;
    paint.text(kind + ' / ' + system.name.toUpperCase(), x, y + h * 0.13, detail, GOLD, 'mono', 'left', limit);
    paint.text(name, x, y + h * 0.68, Math.min(42, h * 0.78), WHITE, 'display', 'left', limit);
    paint.text(status, x + column, y + h * 0.64, detail, MUTED, 'mono', 'right', column * 0.38);
  } else if (top + hero > view.y && y < view.y + view.h) {
    const cropTop = Math.max(y, view.y);
    paint.clip({ x, y: cropTop, w: column, h: Math.min(y + h, view.y + view.h) - cropTop });
    const center = x + Math.round(column * 0.795);
    const mid = y + Math.round(h * 0.5);
    const radius = round(Math.min(column * (world.ring ? 0.103 : 0.154), h * (world.ring ? 0.28 : 0.36)));
    if (table) {
      paint.glow(center, mid, radius * 1.8, '#52dfffa0');
      halo(paint, center, mid, radius * 1.17, radius * 1.17, '#86d7e970');
      paint.planet(
        world,
        center,
        mid,
        radius,
        world.kind === 'raum' ? 0.22 * Math.sin(0.15 * state.time) : state.time * 0.053 + 0.25,
        0.18,
        state.time,
      );
    }
    paint.clip(view);
    const span = table ? column * 0.59 : column;
    const title = round(clamp(Math.min(column * 0.15, h * 0.39), 23, 58));
    const topLine = round(mid - title * 0.58 - detail * 0.76);
    const location = (h >= 124 ? sector.name.toUpperCase() + '  /  ' : '') + system.name.toUpperCase() + ' SYSTEM';
    paint.text(location, x, topLine, detail, kit.ice, 'mono', 'left', span);
    paint.text(name, x, mid + 2, title, '#050d16', 'display', 'left', span);
    paint.text(name, x, mid, title, WHITE, 'display', 'left', span);
    paint.text(kind + '  /  ' + status, x, mid + title * 0.58 + detail * 0.68, detail, MUTED, 'mono', 'left', span);
    paint.rect(x, y + h - 2, column, 1, '#95e8f54f');
  }
  if (withBrief) {
    const pitch = round(text * 1.5);
    const start = top + hero;

    brief.forEach((line, index) =>
      paint.text(line, x, start + gap * 0.76 + (index + 0.5) * pitch, text, TEXT, 'signal', 'left', column - 18),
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
    const hot = button(paint, state, 'world-' + body.id, x, top, w, worldRow);
    const here = body === state.world;
    if (hot || here) paint.gradient(x, top, w, worldRow, '#265d7600', '#3c7e9750');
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
      'signal',
      'center',
      w - 2,
    );
    paint.rect(x, top + worldRow - 2, w, here ? 2 : 1, here ? GOLD : '#405963');
  });
}

function regions(paint: Paint, state: ChartState, metrics: Metrics, x: number, y: number) {
  const { column, strength, sites, text, tight, small } = metrics;
  const size = tight ? 14 : small ? 16 : 21;
  const right = x + column;
  const known = standing(state.theater, state.world.id);
  const { holder = null } = known ?? {};
  const most = Math.floor(sites / 2) + 1;
  const note = holder ? `${holder}, ${known!.shares[0]![1]} of ${sites}` : most + ' of ' + sites + ' to control';
  const digits = tight ? 10 : small ? 11 : 12;
  const cap = Math.min(paint.width(note, digits, 'mono'), column * 0.43);
  const top = y + Math.round(strength * 0.16);
  heading(paint, known ? known.state.toUpperCase() : 'REGIONS', x, top, size, column - cap - 9);
  paint.text(note, right, top, digits, holder ? holderColor(holder) : MUTED, 'mono', 'right', cap);
  const strip = y + round(strength * 0.295);
  const barHeight = tight ? 5 : small ? 7 : 9;
  const span = (column + 4) / sites;
  paint.rect(x - 1, strip - 2, column + 2, barHeight + 4, kit.hard);
  if (known) holdingsBar(paint, known, { x, y: strip, w: column, h: barHeight });
  else
    state.world.regions.forEach((_site, index) => {
      const left = round(x + index * span),
        width = round(x + (index + 1) * span) - 4 - left;
      paint.gradient(left, strip, width, barHeight, '#293c4d', '#41566a');
      paint.rect(left, strip, width, 1, '#647d90');
    });
  const icon = tight ? 15 : small ? 18 : 25;
  const gap = tight ? 3 : small ? 4 : 6;
  const slot = (column - gap) / 2;
  const first = strip + barHeight + gap + 1;
  const high = Math.floor((y + strength - first) / 2) - gap;
  state.data.factions.forEach((team, index) => {
    const left = x + (slot + gap) * (index % 2);
    const row = first + Math.floor(index / 2) * (high + gap);
    const mid = round(row + high / 2);
    paint.rect(left, row, slot, high, '#8fbfdf0f');
    const pad = tight ? 4 : small ? 5 : 9;
    paint.image('faction' + index, left + pad + icon / 2, mid, icon, icon);
    paint.text(team.short, left + pad + icon + 5, mid, text, TEXT, 'signal', 'left', slot - pad - icon - 28);

    const held = known && (known.shares.find(([one]) => one === team.short)?.[1] ?? 0);
    paint.text(held === undefined ? '—' : String(held), left + slot - 12, mid, text, team.color, 'mono', 'center');
  });
}
/** What the Lattice has of the planet, or is doing there, and whether that is anything. */
function lattice(state: ChartState): [said: string, active: boolean] {
  const known = standing(state.theater, state.world.id);
  if (!known) return ['No report', false];
  const lost = known.regions.filter((holder) => holder === 'Lattice').length;
  if (known.axis) return ['The Axis is here', true];
  if (lost) return [`Holds ${lost} of ${known.regions.length}`, true];
  return known.fights.some(({ clash }) => clash === 'incursion') ? ['Attacking', true] : ['None here', false];
}
function resistance(paint: Paint, state: ChartState, metrics: Metrics, x: number, y: number) {
  const { text, resistance, column } = metrics;
  const top = y + 4;
  const mid = round(top + (resistance - 6) / 2);
  const [said, active] = lattice(state);
  const width = column - 46 - paint.width(said, text, 'mono');
  paint.rect(x, top, column, resistance - 6, '#0717277f');
  paint.image('icon-hazard', x + 15, mid, 15, 15, ALERT);
  paint.text('Lattice', x + 29, mid, text, ALERT, 'signal', 'left', width);
  paint.text(said, x + column - 8, mid, text, active ? ALERT : MUTED, 'mono', 'right');
}
function reportSystem(paint: Paint, state: ChartState, metrics: Metrics, x: number, y: number) {
  const { column } = metrics;
  const worlds = state.data.worlds.filter((body) => body.system === state.system.id);
  heading(paint, state.system.name.toUpperCase(), x, y + 20, 18, column - 82);
  paint.text(worlds.length + ' planets', x + column, y + 20, 12, TEXT, 'mono', 'right');
  wrap(paint, worlds.map(kindOf).join(', '), 13, column).forEach((line, index) =>
    paint.text(line, x, y + 45 + index * 17, 13, TEXT),
  );
}

/** The site picked on the globe, and the ones either side of it, which may be round the far side. */
function sitePicker(paint: Paint, state: ChartState, metrics: Metrics, x: number, y: number) {
  const { column, tight, picker, sites, text } = metrics;
  const region = state.world.regions[state.site]!;
  for (const dir of [-1, 1]) {
    const left = dir < 0 ? x : x + column - picker;
    const hot = button(paint, state, 'site-' + ((state.site + dir + sites) % sites), left, y, picker, picker);
    metal(paint, left, y, picker, picker, 'plate', hot);
    const icon = dir < 0 ? 'icon-back' : 'icon-forward';
    paint.image(icon, left + picker / 2, y + picker / 2, 16, 16, hot ? GOLD : TEXT);
  }
  const width = column - picker * 2 - 8;
  const left = x + picker + 4;
  metal(paint, left, y, width, picker, 'slot');
  const mid = left + width / 2;
  const count = `SITE ${state.site + 1} OF ${sites}` + mission(state, region.id);
  const size = tight ? 10 : 12;
  paint.text(count, mid, round(y + picker * 0.29), size, MUTED, 'mono', 'center', width - 12);
  paint.text(region.name, mid, round(y + picker * 0.68), Math.min(text, 16), GOLD, 'signal', 'center', width - 12);
}
function anchorage(paint: Paint, state: ChartState, metrics: Metrics, x: number, top: number) {
  const { text, column, tight } = metrics;
  const icon = tight ? 22 : 32;
  paint.rect(x, top, column, 1, LINE);
  state.data.factions.forEach((_team, index) =>
    paint.image('faction' + index, x + icon / 2 + index * (icon + 12), top + icon, icon, icon),
  );
  const y = top + 2 * icon + 5;
  heading(paint, 'SOL COURT', x, y, tight ? 17 : 21, column);
  const lines = wrap(paint, 'The city all four factions share. No fighting reaches it.', text, column);
  lines.forEach((line, index) => paint.text(line, x, y + 25 + index * text * 1.35, text, TEXT));
}

/** The selected destination, its authority check and its action must agree on both views. */
export function nextOrder(state: ChartState) {
  const orbit = state.level === 3;
  const back = orbit && !groundSite(state);
  const refused = orbit ? refusal(state) : undefined;
  const id = back ? 'return' : refused ? 'no-landing' : orbit ? 'land' : passage(state);
  const title = refused
    ? refused
    : back
      ? 'Back'
      : orbit
        ? groundSite(state)!.at === state.landing?.at
          ? 'Change mission'
          : state.guest
            ? 'View mission'
            : 'Plan mission'
        : id === 'inspect'
          ? groundSite(state)
            ? 'View landing sites'
            : 'View ' + state.world.name
          : id === 'warp'
            ? 'Warp to ' + state.world.name
            : state.union
              ? 'Only Union officers warp'
              : 'Only your leader warps';
  const blocked = !!refused || id === 'held';
  return { id, title, blocked, back };
}

function footer(paint: Paint, state: ChartState, metrics: Metrics) {
  const { box, hint, spread, table, tight, small, pad, column, buttonHeight, hintSize, gap } = metrics;
  const left = box.x + pad,
    top = box.y + metrics.body;
  const x = spread ? left + column + pad : left;
  const y = box.y + box.h - pad - buttonHeight;
  const pitch = round(hintSize * 1.39);
  const baseline = spread ? top + gap + (metrics.footerHeight - pad - gap - hint.length * pitch) / 2 : top + gap;
  if (metrics.picker) sitePicker(paint, state, metrics, left, spread ? y + buttonHeight - metrics.picker : top + gap);
  if (hint.length) {
    paint.image('icon-warning', left + 8, baseline + (hint.length * pitch) / 2, 16, 16, GOLD);
    hint.forEach((line, index) =>
      paint.text(line, left + 25, baseline + (index + 0.5) * pitch, hintSize, TEXT, 'mono', 'left', column - 25),
    );
  }
  const { id, title, blocked, back } = nextOrder(state);
  const alternate = table ? round(column * 0.34) : 0;
  if (table) {
    const w = alternate - 5;
    const hot = button(paint, state, 'open-system', x, y, w, buttonHeight);
    paint.rect(x, y, w, buttonHeight, hot ? '#22607997' : '#0b2535c2');
    paint.rect(x, y, w, 1, hot ? kit.ice : kit.line);
    paint.text(
      'System',
      x + w / 2,
      y + buttonHeight / 2,
      tight ? 12 : small ? 13 : 15,
      hot ? GOLD : TEXT,
      'signal',
      'center',
      w - 10,
    );
  }
  const hot = button(paint, state, id, x + alternate, y, column - alternate, buttonHeight);
  const size = tight ? 13 : small ? 14 : round(clamp(column * 0.047, 15, 20));
  const icon = blocked ? 'icon-lock' : back ? 'icon-back' : id === 'warp' ? 'icon-ship' : 'icon-target';
  chartAction(paint, { x: x + alternate, y, w: column - alternate, h: buttonHeight }, title, icon, size, hot, blocked);
}

/** The optional Intel instrument retains the complete report and fixed order even on a short screen. */
export function drawHud(paint: Paint, state: ChartState, width: number, height: number) {
  const metrics = measure(paint, state, width, height);
  const { box, body, pad, column, spread, head, strength, sites, total, reportHeight } = metrics;
  const { row, fronts, gives } = metrics;
  paint.hit('menu-panel', box.x, box.y, box.w, box.h);
  columnLight(paint, box);
  const limit = Math.max(0, total - body);
  const offset = round(clamp(state.scroll, 0, limit));
  const view = { ...box, h: body };
  const top = box.y - offset;
  const left = box.x + pad,
    right = spread ? left + column + pad : left;
  const detail = spread ? top : top + head;
  paint.clip(view);
  worldHero(paint, state, metrics, view, top);
  if (state.level === 2) worldTabs(paint, state, metrics, top + metrics.hero);
  if (sites) {
    // What is fought over comes first: it is what there is to do.
    frontsPanel(paint, state, metrics, { x: right, y: detail });
    const held = detail + fronts;
    if (metrics.post) drawSupply(paint, metrics.post, right, held - metrics.post.height, column);
    regions(paint, state, metrics, right, held);
    if (row) resistance(paint, state, metrics, right, held + strength);
    if (gives) givesPanel(paint, state, metrics, { x: right, y: detail + metrics.details - reportHeight - gives });
    if (reportHeight) reportSystem(paint, state, metrics, right, top + Math.max(body, total) - reportHeight);
  } else anchorage(paint, state, metrics, right, detail);
  paint.clip(null);
  footer(paint, state, metrics);
  if (limit) {
    const height = (body * body) / total;
    paint.rect(box.x + box.w - 5, box.y + ((body - height) * offset) / limit, 3, height, '#54778d');
  }
  // Keep one line in view between pages. On a phone the fixed controls can leave only 120 pixels.
  return { limit, page: Math.max(1, body - metrics.text * 2) };
}
