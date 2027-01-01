// The directory and map key share the game's canvas and input regions.
// Only the body scrolls. A clipped row cannot mask a fixed tool.
import { CONTROL, MARKS, RUN_LIMIT, WATCH } from '../../../shared/war/fleet.ts';
import { COUNCIL_REFUGE } from '../../../shared/war/council.ts';
import { type Paint, type ChartState, allegiance } from './conquestTypes.ts';

import { columnLight, kit, metal, heading as section } from './conquestSurface.ts';
import { axisOver, clashColor, clashMark, emblem } from './conquestFronts.ts';
import { layout } from './conquestBars.ts';
import { drawReport } from './conquestLog.ts';
import { drawUnion } from './conquestUnion.ts';
import { type Clash, standing } from './conquestWar.ts';
import { holderColor } from './frontWords.ts';

const { gold, muted, text: pale, line: edge } = kit;
export function drawMenus(ui: Paint, state: ChartState, width: number, height: number): number {
  const { modal, world, data, hover } = state;
  if (!modal || modal === 'fleets' || modal === 'council' || (modal === 'war' && !state.theater)) return 0;
  if (modal === 'union' && !state.union) return 0;
  const { brief } = layout(width, height);
  const typing = modal === 'worlds' && state.searchKeys;
  const { h, y } = brief;
  // Spread a touch keyboard into the chart only if its keys would be too
  // small. Keep the top bar live and give the extra width its own targets.
  const w = typing ? Math.min(width, Math.max(brief.w, 480)) : brief.w;
  const x = width - w;
  const short = h < 470,
    narrow = w < 525;
  const pad = w < 300 ? 9 : narrow ? 14 : 22;
  const left = x + pad,
    right = x + w - pad,
    span = right - left;
  const head = short ? 46 : narrow ? 54 : 62;
  const keys = typing ? Math.min(184, Math.floor(h * 0.42), h - head - 49) : 0;
  const bottom = y + h - keys;
  const { factions, worlds } = data;
  const titles = { worlds: 'Planets', guide: 'Map key', war: 'War report', union: 'Union' };
  const close = 'dir-close';
  const size = short || w < 305 ? 12 : 14;
  function band(id: string, x: number, y: number, wide: number, high: number, chosen = false) {
    const hot = hover === id;
    const finish = chosen ? (id.startsWith('dir-world-') ? 'slot' : 'tab') : 'plate';
    metal(ui, x, y, wide, high, finish, hot);
    ui.hit(id, x, y, wide, high);
    return chosen || hot ? gold : pale;
  }
  function button(id: string, label: string, x: number, y: number, wide: number, high: number, chosen = false) {
    const tint = band(id, x, y, wide, high, chosen);
    ui.text(label, x + wide / 2, y + high / 2, size, tint, 'signal', 'center', wide - 7);
  }
  function heading(title: string, x: number, y: number, wide: number) {
    section(ui, title.toUpperCase(), x, y + 12, 19, wide);
    return y + 32;
  }
  function paragraph(line: string, x: number, y: number, wide: number, color: string = pale) {
    let row = '';
    for (const word of line.split(/\s+/)) {
      const next = row ? row + ' ' + word : word;
      if (row && ui.width(next, size) > wide) {
        ui.text(row, x, y + size / 2, size, color, 'signal', 'left', wide);
        y += size + 7;
        row = word;
      } else row = next;
    }
    ui.text(row, x, y + size / 2, size, color, 'signal', 'left', wide);
    return y + size + 7;
  }
  ui.hit('menu-panel', x, y, w, h);
  columnLight(ui, { x, y, w, h });
  ui.gradient(x, y, w, head, '#123244bd', '#10273a70');
  ui.rect(x, y + head - 1, w, 1, edge);
  const mid = y + head / 2;
  const title = titles[modal].toUpperCase();
  const font = short || narrow ? 21 : 28;
  const aside = right - 86;
  const mark = short || narrow ? 17 : 22;
  const start = left + mark + 11;
  const icon = { worlds: 'icon-field', guide: 'icon-log', war: 'icon-war', union: 'icon-team' }[modal];
  ui.image(icon, left + mark / 2, mid, mark, mark, gold);
  ui.text(title, start, mid, font, pale, 'display', 'left', aside - start - 8);
  const end = start + ui.width(title, font, 'display') + 12;
  const badge = data.sectors.indexOf(state.sector);
  if (badge >= 0 && end < x + w / 2 - 31) {
    const middle = x + w / 2;
    ui.rect(end, mid, middle - 20 - end, 1, kit.rail[1]);
    ui.image('crest' + badge, middle, mid, 22, 22, muted);
    ui.rect(middle + 20, mid, aside - 12 - middle - 20, 1, kit.rail[1]);
  }
  metal(ui, aside, mid - 16, 86, 32, 'plate', hover === close);
  ui.hit(close, aside, mid - 21, 86, 42);
  ui.text('CLOSE', aside + 10, mid, 12, pale, 'signal');
  ui.image('icon-close', right - 17, mid, 14, 14, hover === close ? gold : pale);
  let top = y + head;
  if (modal === 'worlds') {
    const filters = [{ id: 'all', name: 'All' }, ...data.sectors];
    const perRow = filters.length;
    const step = short ? 35 : 39;
    metal(ui, left, top + 6, span - 55, 34, 'socket');
    if (typing) ui.rect(left, top + 39, span - 55, 1, kit.ice);
    ui.image('icon-target', left + 16, top + 23, 14, 14, muted);
    ui.text(
      state.query || 'Search planets or regions',
      left + 32,
      top + 23,
      size,
      state.query ? pale : muted,
      'signal',
      'left',
      span - 109,
    );
    ui.hit('dir-find', left, top + 5, span - 51, 37);
    button('dir-clear', 'Clear', right - 51, top + 6, 51, 34);
    top += 45;
    if (typing) {
      const row = keys / 4;
      const unit = span / 10;
      const lines = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
      for (const [line, letters] of lines.entries()) {
        const start = left + (span - letters.length * unit) / 2;
        for (const [slot, letter] of [...letters].entries())
          button('dir-key-' + letter, letter, start + slot * unit, bottom + row * line, unit - 2, row - 3);
      }
      button('dir-key-Backspace', 'Delete', left, bottom + row * 3, unit * 2.6 - 2, row - 3);
      button('dir-key- ', 'Space', left + unit * 2.6, bottom + row * 3, unit * 4.8 - 2, row - 3);
      button('dir-key-Enter', 'Done', left + unit * 7.4, bottom + row * 3, unit * 2.6 - 2, row - 3, true);
    } else {
      filters.forEach(({ id: key, name: label }, index) => {
        const row = Math.floor(index / perRow);
        const slot = span / Math.min(perRow, filters.length - row * perRow);
        button(
          'dir-' + key,
          label,
          left + slot * (index % perRow),
          top + row * step,
          slot - 2,
          step - 3,
          (state.filter || 'all') === key,
        );
      });
      top += step * Math.ceil(filters.length / perRow) + 4;
    }
  }
  if (modal === 'war') {
    const { theater } = state,
      half = span / 2;
    const tabs = [
      ['all', `Fronts: ${theater!.war.fronts.length}`],
      ['log', 'War log'],
    ] as const;
    for (const [slot, [key, label]] of tabs.entries())
      button('dir-' + key, label, left + slot * half, top + 6, half - 2, 36, state.filter === key);
    top += 48;
  }
  ui.clip({ x, y: top, w, h: bottom - top });
  const gap = short ? 5 : pad;
  const first = top - Math.max(0, state.scroll) + gap;
  let cursor = first;
  if (modal === 'worlds') {
    const terms = state.query.toLowerCase().trim().split(/\s+/);
    let last = '';
    for (const item of worlds) {
      const system = data.systems.find((entry) => entry.id === item.system);
      const sector = data.sectors.find((entry) => entry.id === system?.sector);
      if (state.filter !== 'all' && state.filter !== sector?.id) continue;
      const search = [sector?.name, system?.name, item.name, ...item.regions.map((value) => value.name)]
        .join(' ')
        .toLowerCase();
      if (!terms.every((term) => search.includes(term))) continue;
      if (system && item.system !== last) {
        last = item.system;
        if (cursor + 26 > top && cursor < bottom)
          section(
            ui,
            ((sector?.name ?? '') + '  /  ' + system.name).toUpperCase(),
            left,
            cursor + 10,
            short ? 15 : 18,
            span,
          );
        cursor += 26;
      }
      if (cursor >= bottom || cursor + 43 <= top) {
        cursor += 49;
        continue;
      }
      const id = 'dir-world-' + item.id;
      const tint = band(id, left, cursor, span, 43, item.id === world.id);
      const centre = cursor + 21;
      const here = item.id === state.at?.id;
      ui.planet(item, left + 25, centre, item.ring ? 10 : 14, item.seed % 7, 0.22, state.time);
      const nameWidth = narrow ? span * 0.5 - 48 : span * 0.25;
      ui.text(item.name, left + 42, centre, size, tint, 'signal', 'left', nameWidth);
      if (here)
        ui.image('icon-ship', left + 51 + Math.min(ui.width(item.name, size), nameWidth), centre, 11, 11, kit.ice);
      if (!narrow) ui.text(system?.name ?? '', left + span * 0.45, centre, size, muted, 'signal', 'left', span * 0.23);
      const known = standing(state.theater, item.id);
      const tone = known?.holder ? holderColor(known.holder) : muted;
      ui.text(allegiance(state, item), right - 6, centre, size, tone, 'mono', 'right', span * (narrow ? 0.32 : 0.3));
      known?.fights
        .slice(0, span < 480 ? 1 : 3)
        .forEach((fight, slot) =>
          clashMark(
            ui,
            fight.clash,
            clashColor(fight),
            left + span * (narrow ? 0.58 : 0.38) - slot * 19,
            centre,
            7,
            null,
          ),
        );
      cursor += 49;
    }
    if (cursor === first) {
      cursor = paragraph('No planet or region matches.', left, cursor, span, pale) + 8;
      button('dir-clear', 'Show all planets', left, cursor, span, 42);
      cursor += 42;
    }
  }
  if (modal === 'war') cursor = drawReport(ui, state, first, { left, top, bottom, span, size });
  if (modal === 'union') cursor = drawUnion(ui, state, first, { bottom, left, span, size, heading, paragraph, button });
  if (modal === 'guide') {
    const told = !!state.theater;
    const say = (line: string, inset = 0) => paragraph(line, left + inset, cursor, span - inset);
    cursor = heading('Fronts', left, cursor, span);
    if (!told) cursor = say('No war report yet, so the map shows no fronts.') + 14;
    else {
      const marks: readonly [Clash, string, string][] = [
        ['contest', '#ff7461', 'Two factions fight over a region. Nobody else can.'],
        ['incursion', holderColor('Lattice'), 'The Lattice is taking a region. Any faction can stop it.'],
        [
          'reclaim',
          kit.ice,
          'Nobody holds the region, or the Lattice does. The faction that fights most there gets it.',
        ],
      ];
      cursor =
        say(
          'Hatching marks active fronts. The bright point on each attack line shows its progress. Ships travel along broken lines in their faction colors.',
        ) + 6;
      for (const [clash, color, words] of marks) {
        clashMark(ui, clash, color, left + 17, cursor + 17, 10, null);
        cursor = Math.max(cursor + 40, paragraph(words, left + 44, cursor + 10, span - 44) + 6);
      }
      axisOver(ui, left + 17, cursor + 38, 8, state.time);
      const words = 'The Axis attacks several regions of one planet at once. Any faction can fight it.';
      cursor = Math.max(cursor + 58, paragraph(words, left + 44, cursor + 22, span - 44)) + 14;
    }
    cursor =
      say(
        'Gold follows your destination. In a sector, matching arcs link planets to their system star. Pink corners mark a squad call, lilac corners your own.',
      ) + 12;
    cursor = heading('Control', left, cursor, span);
    cursor =
      say('A faction controls a planet with more than half of its regions, and dominates it with all of them.') + 2;
    cursor =
      say(
        told
          ? 'Touch the map heading to cycle through fronts, control and Lattice activity. Control shows each faction’s color. Their squads get what the planet gives.'
          : 'Striped planets and dashes mean there is no war report yet.',
      ) + 6;
    factions.forEach((team, index) => {
      metal(ui, left, cursor + 1, span, 38);
      ui.image('faction' + index, left + 19, cursor + 21, 32, 32);
      ui.text(team.name, left + 48, cursor + 21, size, team.color, 'signal', 'left', span - 48);
      cursor += 42;
    });
    if (told) {
      cursor = heading('War Council', left, cursor, span);
      cursor =
        say(
          'Vote for your faction’s next target. Then start a new mission on any active front for that faction. Play at least half of it, finish the main objective and extract, on foot or carried.',
        ) + 7;
      cursor =
        say(
          'You can change your target until your vote counts. Each account has one vote per UTC day for all its commanders. The target with the most votes is attacked next. Ties go to the first listed.',
        ) + 14;
      cursor =
        say(
          'If a defender already fights on too many fronts, the next target with votes is attacked instead. If no target can be attacked, the order lapses.',
        ) + 7;
      cursor = say('An order lasts 48 hours. A newer one goes first, and one older order can wait in reserve.') + 14;
      cursor =
        say(
          `A faction with ${COUNCIL_REFUGE} regions or fewer outside active attacks cannot be a target. Press F to open a launched front, or R for the reserve.`,
        ) + 7;
      cursor = heading('Faction fleets', left, cursor + 14, span);
      cursor =
        say(
          'Ship symbols mark fleets in orbit. Open Fleets, pick a faction and select Locate to see its target. Fleets move one jump an hour. War Council attacks come first.',
        ) + 7;
      cursor =
        say(
          `Once both fleets arrive, each side has ${WATCH} hours to earn up to ${MARKS} marks. Hold post C, win and extract to earn one. The side with more marks for each extraction wins.`,
        ) + 7;
      cursor =
        say(
          `Only the first ${RUN_LIMIT} extractions count. It is a draw if the sides are equal or one never extracts, and a draw blocks no flank.`,
        ) + 7;
      cursor =
        say(
          `The winner blocks the other side’s flank landing on that front for ${CONTROL} hours. A winning defender also keeps a full post there supplied while its route is cut. Damaged ships may leave for repairs.`,
        ) + 7;
      cursor = heading('Lattice', left, cursor + 14, span);
      emblem(ui, 'Lattice', left + 17, cursor + 15, 26);
      cursor = say('The Lattice takes a region if nobody defends it, then spreads to the land beside it.', 44) + 17;
    } else cursor += 14;
    if (!state.touched) cursor = heading('Controls', left, cursor, span);
    const keys: readonly (readonly [string, string])[] = [
      ['Q  E', 'Turn the map'],
      ['T', 'Change the view'],
      ['M', 'Planets'],
      ['I', 'Planet intel'],
      ['G', 'Whole galaxy'],
      ...(told ? [['F', 'War report'] as const, ['C', 'War Council'] as const, ['L', 'Faction fleets'] as const] : []),
      ...(state.union ? [['U', 'Union orders'] as const] : []),
      ['?', 'Map key'],
      ['Space', 'View current orbit'],
      ['H', 'Hide controls. Tap to restore.'],
      ...(state.signals?.canMark
        ? [['P', 'Ping squad at destination'] as const, ['J', 'Inspect squad ping'] as const]
        : []),
      ['Enter', 'Open'],
      ['Esc', 'Back'],
      ['B', state.union ? 'Deck' : 'Bridge'],
    ];
    for (const [key, does] of state.touched ? [] : keys) {
      ui.text(key, left, cursor + size / 2, size, gold, 'mono');
      cursor = say(does, 64);
    }
  }
  ui.clip(null);

  const full = cursor - first + gap * 2,
    visible = bottom - top,
    maximum = Math.max(0, full - visible);
  if (maximum > 0) {
    const thumb = Math.max(16, (visible * visible) / full);
    ui.rect(x + w - 5, top, 3, visible, edge);
    ui.rect(x + w - 5, top + (visible - thumb) * Math.min(1, Math.max(0, state.scroll / maximum)), 3, thumb, muted);
  }
  return maximum;
}
