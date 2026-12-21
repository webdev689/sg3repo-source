// The directory and map key share the game's canvas and input regions.
// Only the body scrolls. A clipped row cannot mask a fixed tool.
import { type Paint, type ChartState, survey } from './conquestTypes.ts';

const gold = '#ffcf87',
  ink = '#09141e',
  muted = '#98b4c3',
  pale = '#e0edf0',
  edge = '#2b4351';
export function drawMenus(ui: Paint, state: ChartState, width: number, height: number): number {
  const { modal, world, data, hover } = state;
  if (!modal) return 0;
  const short = height < 470,
    narrow = width < 600;
  const maxima = { worlds: [790, 740], guide: [620, 630] } as const;
  const [maxWidth, maxHeight] = maxima[modal];
  const w = Math.min(maxWidth, width - (narrow ? 12 : 36)),
    h = Math.min(maxHeight, height - (short ? 10 : 32));
  const x = Math.round((width - w) / 2),
    y = Math.round((height - h) / 2),
    pad = narrow ? 12 : 22;
  const left = x + pad,
    right = x + w - pad,
    span = right - left;
  const head = short ? 44 : narrow ? 57 : 74;
  const typing = modal === 'worlds' && state.searchKeys;
  const keys = typing ? Math.min(184, Math.floor(h * 0.4)) : 0;
  const bottom = y + h - keys;
  const { factions, worlds } = data;
  const titles = { worlds: 'World index', guide: 'Map key' };
  const close = 'dir-close';
  const size = narrow || short ? 12 : 14;
  function band(id: string, x: number, y: number, wide: number, high: number, chosen = false) {
    const selected = chosen || hover === id;
    ui.rect(x, y, wide, high, chosen ? '#3b3022' : selected ? '#203745' : '#112330');
    ui.rect(x, y + high - 1, wide, 1, selected ? gold : edge);
    if (chosen) ui.rect(x, y, 2, high, gold);
    ui.hit(id, x, y, wide, high);
    return selected ? gold : pale;
  }
  function button(id: string, label: string, x: number, y: number, wide: number, high: number, chosen = false) {
    const tint = band(id, x, y, wide, high, chosen);
    ui.text(label, x + wide / 2, y + high / 2, size, tint, 'mono', 'center', wide - 7);
  }
  function heading(title: string, note: string, x: number, y: number, wide: number) {
    ui.text(title.toUpperCase(), x, y + 12, 19, pale, 'display', 'left', wide * 0.58);
    ui.text(note, x + wide, y + 12, 11, muted, 'mono', 'right', wide * 0.41);
    return y + 32;
  }
  function paragraph(line: string, x: number, y: number, wide: number, color = muted) {
    let row = '';
    for (const word of line.split(/\s+/)) {
      const next = row ? row + ' ' + word : word;
      if (row && ui.width(next, size) > wide) {
        ui.text(row, x, y + size / 2, size, color, 'mono', 'left', wide);
        y += size + 7;
        row = word;
      } else row = next;
    }
    ui.text(row, x, y + size / 2, size, color, 'mono', 'left', wide);
    return y + size + 7;
  }
  ui.rect(0, 0, width, height, '#01060ccd');
  ui.hit(close, 0, 0, width, height);
  ui.rect(x - 1, y - 1, w + 2, h + 2, '#385664');
  ui.hit('menu-panel', x, y, w, h);
  ui.rect(x, y, w, h, ink);
  ui.gradient(x, y, w, head, '#152938', '#0e1d28');
  ui.rect(x, y + head - 1, w, 1, edge);
  const mid = y + head / 2;
  ui.text(titles[modal].toUpperCase(), left, mid, short ? 21 : 27, pale, 'display', 'left', span - 48);
  ui.hit(close, right - 41, mid - 21, 44, 42);
  ui.image('icon-close', right - 18, mid, 15, 15, hover === close ? gold : pale);

  let top = y + head;
  if (modal === 'worlds') {
    const filters = [{ id: 'all', name: 'All' }, ...data.sectors];
    const perRow = filters.length;
    const step = short ? 35 : 39;
    ui.rect(left, top + 6, span, 34, '#040e16');
    ui.image('icon-target', left + 16, top + 23, 14, 14, muted);
    ui.text(
      state.query || 'Search worlds or regions',
      left + 32,
      top + 23,
      size,
      state.query ? pale : muted,
      'mono',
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
  ui.clip({ x, y: top, w, h: bottom - top });
  const first = top - Math.max(0, state.scroll) + pad;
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
          ui.text(
            ((sector?.name ?? '') + '   /   ' + system.name).toUpperCase(),
            left,
            cursor + 9,
            12,
            muted,
            'mono',
            'left',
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
      ui.text(item.name, left + 50, centre, size, tint, 'mono', 'left', span * 0.25);
      if (here)
        ui.image('icon-ship', left + 63 + Math.min(ui.width(item.name, size), span * 0.25), centre, 11, 11, '#81d7d4');
      if (!narrow) ui.text(system?.name ?? '', left + span * 0.45, centre, size, muted, 'mono', 'left', span * 0.23);
      ui.text(survey(item), right - 14, centre, size, muted, 'mono', 'right', span * 0.3);
      cursor += 49;
    }
    if (cursor === first) {
      cursor = paragraph('No worlds match those filters.', left, cursor, span, pale) + 8;
      button('dir-clear', 'Show all worlds', left, cursor, span, 42);
      cursor += 42;
    }
  }
  if (modal === 'guide') {
    cursor = heading('Fronts', 'Andromeda', left, cursor, span);
    cursor =
      paragraph(
        'Select a territory to read its briefing. Select it again to enter the system. The ship marker shows your current orbit.',
        left,
        cursor,
        span,
      ) + 18;
    cursor = heading('Control', 'Region majority', left, cursor, span);
    cursor =
      paragraph(
        'A faction needs more than half of all regions to hold a world. Hatched plates and dashes mean there is no current report.',
        left,
        cursor,
        span,
      ) + 6;
    factions.forEach((team, index) => {
      ui.image('faction' + index, left + 19, cursor + 21, 32, 32);
      ui.text(team.name, left + 48, cursor + 21, size, team.color, 'mono', 'left', span - 48);
      cursor += 42;
    });
    cursor = heading('Lattice', 'Hostile activity', left, cursor + 14, span);
    cursor =
      paragraph(
        'A faction can hold a region under attack. Without a Lattice report, its threat level is unknown.',
        left,
        cursor,
        span,
      ) + 17;
    cursor = heading('Navigation', 'Map controls', left, cursor, span);
    cursor = paragraph(
      'Drag to turn or pan after zooming. Use Q and E to rotate, T to change view, M to find worlds and Enter to inspect. Escape goes back a level. B returns to the bridge.',
      left,
      cursor,
      span,
    );
  }
  ui.clip(null);
  const full = cursor - first + pad * 2,
    visible = bottom - top,
    maximum = Math.max(0, full - visible);
  if (maximum > 0) {
    const thumb = Math.max(16, (visible * visible) / full);
    ui.rect(x + w - 5, top, 3, visible, edge);
    ui.rect(x + w - 5, top + (visible - thumb) * Math.min(1, Math.max(0, state.scroll / maximum)), 3, thumb, muted);
  }
  return maximum;
}
