// The war report the map opens: every front there is, the player's own first, each a way to it, and what has happened.
import { planetOf } from '../../../shared/war/galaxy.ts';
import type { News } from '../../../shared/war/war.ts';
import { axisOver, emblem } from './conquestFronts.ts';
import { frontRow } from './conquestReport.ts';
import { kit, metal } from './conquestSurface.ts';
import type { ChartState, Paint } from './conquestTypes.ts';
import { fightsOf } from './conquestWar.ts';
import { holderColor, longAgo, newsWords, timeLeft } from './frontWords.ts';

/** The height of a front's row, by which the arrows scroll the list. */
export const reportRow = 56;
const LINE = 40;

interface Sheet {
  readonly left: number;
  readonly top: number;
  readonly bottom: number;
  readonly span: number;
  readonly size: number;
}

/** A region and its planet, or a planet alone, by name. */
export const named = ({ data }: Pick<ChartState, 'data'>, place: string, between = ', '): string => {
  const world = data.worlds.find(({ id }) => id === (place.includes('/') ? planetOf(place)?.id : place)),
    region = world?.regions.find(({ id }) => id === place);
  return region ? region.name + between + world!.name : (world?.name ?? '');
};

/** The Axis over its planet, and for how long, over the list of fronts. */
function warning(ui: Paint, state: ChartState, y: number, { left, span, size }: Sheet) {
  const { axis } = state.theater!.war;
  if (!axis) return 0;
  const high = 58,
    red = holderColor('Lattice');
  metal(ui, left, y, span, high - 8, 'socket');
  ui.gradient(left, y, span, high - 8, '#8c213566', '#2b0f1f66');
  ui.rect(left, y, 3, high - 8, red);
  axisOver(ui, left + 26, y + 39, 7, state.time);
  const clock = timeLeft(axis.until - state.theater!.hour) + ' left',
    wide = ui.width(clock, size - 1, 'mono');
  ui.text(
    `The Axis is over ${named(state, axis.planet)}`,
    left + 54,
    y + 17,
    size + 1,
    '#ffc3d6',
    'signal',
    'left',
    span - wide - 74,
  );
  ui.text(clock, left + span - 10, y + 17, size - 1, '#ffc3d6', 'mono', 'right');
  ui.text(
    'Any faction can fight it. Save its regions before time runs out.',
    left + 54,
    y + 35,
    size - 1,
    kit.muted,
    'signal',
    'left',
    span - 64,
  );
  return high;
}

function fronts(ui: Paint, state: ChartState, from: number, sheet: Sheet) {
  const { left, top, bottom, span, size } = sheet;
  let cursor = from + warning(ui, state, from, sheet);
  for (const [index, fight] of fightsOf(state.theater!).entries()) {
    if (cursor < bottom && cursor + reportRow > top) {
      const id = 'dir-front-' + fight.front.region;
      const place = { id, x: left, y: cursor, w: span, h: reportRow, size: size + 1, chosen: index === state.row };
      frontRow(ui, state, fight, named(state, fight.front.region), place);
    }
    cursor += reportRow;
  }
  return cursor;
}

function log(ui: Paint, state: ChartState, from: number, { left, top, bottom, span, size }: Sheet) {
  const { war, hour } = state.theater!;
  let cursor = from;
  const row = (news: News) => {
    const mid = cursor + LINE / 2,
      ago = longAgo(hour - news.at),
      wide = ui.width(ago, size - 1, 'mono');
    const over = news.what === 'arrived' || news.what === 'repelled';
    if (over)
      ui.image('icon-warning', left + 12, mid, 16, 16, news.what === 'arrived' ? holderColor('Lattice') : kit.ice);
    else emblem(ui, news.by, left + 12, mid, 19);
    const tint = news.what === 'arrived' ? '#ffc3d6' : kit.text;
    ui.text(
      newsWords(news, named(state, news.place, ' on ')),
      left + 30,
      mid,
      size,
      tint,
      'signal',
      'left',
      span - wide - 44,
    );
    ui.text(ago, left + span, mid, size - 1, kit.muted, 'mono', 'right');
    ui.rect(left, cursor + LINE - 1, span, 1, '#35495d80');
  };
  for (const news of war.news) {
    if (cursor < bottom && cursor + LINE > top) row(news);
    cursor += LINE;
  }
  if (!war.news.length) {
    ui.text('Nothing has changed hands yet.', left, cursor + 14, size, kit.muted);
    cursor += LINE;
  }
  return cursor;
}

/** Draws the report from `from` down, as far as the sheet shows it; answers where it ends. */
export const drawReport = (ui: Paint, state: ChartState, from: number, sheet: Sheet): number =>
  (state.filter === 'log' ? log : fronts)(ui, state, from, sheet);
