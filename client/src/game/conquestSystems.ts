// Sky labels share a collision list with the front marks and the fleets.
// In the galaxy only the sector names follow the curve of the chart.
import { halo } from './conquestLight.ts';
import type { Bounds, ChartState, Paint, XY } from './conquestTypes.ts';
import type { Camera, Fan } from './conquestProjection.ts';
import { holdingsBar, type Spot } from './conquestFronts.ts';

const { abs, atan2, cos, hypot, max, min, round, sin } = Math;
const DEG = Math.PI / 180;
const clamp = (value: number, low: number, high: number) => max(low, min(high, value));

interface Plot {
  box: Bounds;
  obstacles: Bounds[];
}
export function clear({ box, obstacles }: Plot, { x, y, w, h }: Bounds) {
  if (x < box.x || x + w > box.x + box.w || y < box.y || y + h > box.y + box.h) return false;
  return !obstacles.some((mark) => x < mark.x + mark.w && x + w > mark.x && y < mark.y + mark.h && y + h > mark.y);
}

function sectorName(paint: Paint, state: ChartState, view: Camera, plot: Plot, fan: Fan) {
  const name = state.data.sectors.find((item) => item.id === fan.id)?.name.toUpperCase();
  if (!name) return;
  const id = 'sector-' + fan.id;
  const tint = state.hover === id ? '#ffe0a2' : state.sector.id === fan.id ? '#f4fbff' : '#d8f1ff';
  const size = clamp(view.radius * 0.053, view.radius < 150 ? 11 : 13, 29);
  const track = size * clamp((view.radius - 90) / 500, 0.07, 0.24);
  const letters = [...name].map((char) => ({ char, width: paint.width(char, size, 'display') + track }));
  const span = letters.reduce((sum, glyph) => sum + glyph.width, 0);
  const bearing = view.axis(fan);
  // Nudge names on the sides toward the nearest pole for easier reading.
  const shift = sin(bearing * DEG) * cos(bearing * DEG) > 0 ? 1 : -1;
  const lean = shift * max(0, 0.9 - abs(sin(bearing * DEG))) * 25;
  for (const delta of [
    lean,
    0,
    16 * shift,
    -16 * shift,
    28 * shift,
    -28 * shift,
    37 * shift,
    -37 * shift,
    44 * shift,
    -44 * shift,
  ]) {
    const angle = (bearing + delta) * DEG;
    const direction = sin(angle) > 0 ? -1 : 1;
    for (const reach of [1.113, 1.057, 0.959, 0.805]) {
      // Scale the advance by the tangent length of the projected ellipse.
      const rate = direction / (view.radius * reach * hypot(sin(angle), view.flat * cos(angle)));
      if (abs(rate) * span > 1.87) continue;
      let offset = -span / 2;
      const glyphs = letters.map(({ char, width }) => {
        const theta = angle + (offset + width / 2) * rate;
        const [x, y] = view.project(theta / DEG, reach);
        const rotation = atan2(direction * view.flat * cos(theta), -direction * sin(theta));
        offset += width;
        const bounds = { x: x - size * 0.5, y: y - size * 0.5, w: size, h: size };
        return { char, x, y, rotation, bounds };
      });
      if (!glyphs.every(({ bounds }) => clear(plot, bounds))) continue;
      for (const { char, x, y, rotation, bounds } of glyphs) {
        paint.text(char, x + 1, y + 1, size, '#020812d0', 'display', 'center', undefined, rotation);
        paint.text(char, x, y, size, tint, 'display', 'center', undefined, rotation);
        const extent = max(size * 0.76, 14);
        paint.hit(id, x - extent, y - extent, extent * 2, extent * 2);
        plot.obstacles.push(bounds);
      }
      return;
    }
  }
}

// Each system keeps one signature on the sector chart. These short orbit
// arcs never describe political boundaries or a destination for a jump.
function family(state: ChartState, id: string) {
  const slot = state.data.systems.filter((star) => star.sector === state.sector.id).findIndex((star) => star.id === id);
  return { ink: ['#72e5d7', '#c2abff', '#8ecaff'][slot % 3] ?? '#b7d1ee', marks: (slot % 3) + 1 };
}
export function systemOrbits(paint: Paint, state: ChartState, spots: readonly Spot[]) {
  for (const { x, y, world, globe } of spots) {
    const { ink, marks } = family(state, world.system);
    const hot = state.hover === 'system-' + world.system;
    const active = hot || world.system === state.world.system;
    const reach = globe * (world.ring ? 1.91 : 1.55) + 5;
    const turn = -Math.PI * 0.5 + (marks - 2) * 0.35;
    halo(
      paint,
      x,
      y,
      reach,
      reach * 0.84,
      ink + (hot ? 'f8' : active ? '8a' : '59'),
      turn - 1.32,
      turn + 1.32,
      hot ? 1.8 : 1,
    );
    for (let i = 0; i < marks; i++) {
      const t = turn + ((i - (marks - 1) * 0.5) * 4) / reach;
      paint.circle(x + reach * cos(t), y + reach * 0.84 * sin(t), hot ? 2 : 1.45, ink + (active ? 'ff' : 'ce'));
    }
  }
}

// The systems in a sector cross radial bands. Anchor each star among its
// own members, moving it just far enough to clear planets and reports.
function systemNames(paint: Paint, state: ChartState, view: Camera, plot: Plot, spots: readonly Spot[]) {
  const size = round(clamp(view.radius * 0.021, plot.box.h < 270 ? 12 : 14, 22));
  for (const star of state.data.systems) {
    if (star.sector !== state.sector.id) continue;
    const members = spots.filter(({ world }) => world.system === star.id);
    if (!members.length) continue;
    const centerX = members.reduce((sum, item) => sum + item.x, 0) / members.length;
    const centerY = members.reduce((sum, item) => sum + item.y, 0) / members.length;
    const id = 'system-' + star.id;
    const title = star.name.toUpperCase();
    const width = paint.width(title, size, 'display') + 2.25 * size;
    const height = max(26, size * 1.8);
    const hot = id === state.hover;
    const { ink, marks } = family(state, star.id);
    const tint = hot ? '#ffffff' : ink;
    seek: for (let shell = 0; shell < 14; shell++) {
      const count = shell === 0 ? 1 : 16;
      for (let i = 0; i < count; i++) {
        const theta = ((360 * i) / count - 90) * DEG;
        const x = centerX + size * shell * cos(theta);
        const y = centerY + size * shell * sin(theta);
        const mark = { x: x - width * 0.5, y: y - height * 0.5, w: width, h: height };
        if (!clear(plot, mark)) continue;
        const starX = mark.x + size;
        paint.glow(x + size * 0.65, y, width * 0.54, '#010912c7');
        paint.glow(starX, y, size * 1.7, ink + (hot ? 'dc' : '8a'));
        for (let j = 0; j < marks; j++) paint.circle(starX + (j - (marks - 1) * 0.5) * 4, y - size * 0.61, 1.3, ink);
        paint.line(starX - size * 0.63, y, starX + size * 0.63, y, tint);
        paint.line(starX, y - size * 0.48, starX, y + size * 0.48, tint);
        paint.circle(starX, y, size * 0.15, '#ffffff');
        paint.text(title, x + size * 0.65 + 1, y + 1, size, '#010712', 'display', 'center');
        paint.text(title, x + size * 0.65, y, size, tint, 'display', 'center');
        paint.hit(id, mark.x, mark.y, mark.w, mark.h);
        plot.obstacles.push(mark);
        break seek;
      }
    }
  }
}

function worldName(paint: Paint, state: ChartState, view: Camera, plot: Plot, spot: Spot) {
  const { world, x, y, globe, known } = spot;
  const id = 'cell-' + world.id;
  const selected = world.id === state.world.id;
  const hot = state.hover === id || state.hover === 'system-' + world.system;
  const home = world.id === state.map.hub;
  if (!view.focused && !selected && !hot && !home && !known?.fights.length && !known?.axis && state.zoom < 1.6) return;
  const small = plot.box.h < 270;
  const size = round(clamp(view.radius * (view.focused ? 0.018 : 0.031), small ? 11 : 12, 16)) + (selected ? 2 : 0);
  const title = known?.axis ? 'The Axis · ' + world.name : home ? world.name.toUpperCase() : world.name;
  const tint = selected ? '#ffe4a5' : hot ? '#edffff' : known?.axis ? '#ffb6cb' : '#e2eff7';
  const important = selected || hot || known?.fights.length;
  const canBar =
    view.focused && known && known.regions.length > 0 && (!small || selected || hot || known.fights.length);
  // A name takes priority over a duplicate control meter.
  for (const bar of canBar && important ? [true, false] : [canBar]) {
    const width = max(bar ? size * 3.25 : 0, paint.width(title, size)) + 8;
    const height = size * 1.35 + (bar ? 7 : 0);
    const ring = selected ? globe * (world.ring ? 1.63 : 1.25) + 4 : globe * 1.08;
    // Leave a line of air past the bright outer arc of the selected territory.
    const gap = selected && view.focused && !small ? size : 3;
    const rise = max(ring, spot.mini ? 12 : 0) + height / 2 + gap;
    const side = globe * (world.ring ? 1.8 : 1.4) + width / 2 + 5;
    const choices: XY[] = [
      [0, rise],
      [0, -rise],
      [side, 0],
      [-side, 0],
    ];
    if (important) {
      for (const sign of [1, -1])
        for (const direction of [-1, 1]) {
          choices.push([side * 0.7 * direction, rise * sign], [side * direction, sign * rise * 0.52]);
          if (selected) choices.push([side * 0.32 * direction, sign * (rise + size * 0.65)]);
        }
    }
    for (const [across, down] of choices) {
      const left = x + across - width / 2;
      const top = y + down - height / 2;
      const mark = { x: left, y: top, w: width, h: height };
      if (!clear(plot, mark)) continue;
      if (important && Math.abs(across) > 0 && Math.abs(down) > 0) {
        const length = hypot(across, down);
        const start = min(0.85, (ring + 1) / length);
        const end = 1 - min((width * 0.47) / Math.abs(across), (height * 0.55) / Math.abs(down));
        if (end > start)
          paint.line(x + across * start, y + down * start, x + across * end, y + down * end, tint + '90');
      }
      const line = top + size * 0.68;
      // A soft ink shadow isolates the letters from luminous dust lanes and
      // from the territory outlines while preserving the unboxed sky.
      paint.glow(x + across, line, width * 0.58, '#010713ca');
      paint.text(title, x + across + 1, line + 1, size, '#010712', 'signal', 'center');
      paint.text(title, x + across, line, size, tint, 'signal', 'center');
      if (bar && known) holdingsBar(paint, known, { x: left + 4, y: top + height - 5, w: width - 8, h: 3 });
      paint.hit(id, left, top, width, height);
      plot.obstacles.push(mark);
      return;
    }
  }
}

export function captions(paint: Paint, state: ChartState, view: Camera, plot: Plot, spots: readonly Spot[]) {
  const primary = spots.find((spot) => spot.world.id === state.world.id);
  if (view.focused) {
    if (primary) worldName(paint, state, view, plot, primary);
    systemNames(paint, state, view, plot, spots);
  } else {
    // No header runs across the field. Keep the arc clear of the isolated
    // heading and tools in its two corners while rotating the galaxy.
    const { w, h, y } = plot.box;
    if (y < 40 && h > 300) {
      const left = clamp(w * 0.24, 180, 316);
      const right = w < 595 ? 148 : w < 930 ? 205 : 290;
      plot.obstacles.push(
        { x: 0, y: 0, w: left, h: clamp(w * 0.072, 58, 110) },
        { x: w - right, y: 0, w: right, h: 58 },
      );
    }
    for (const fan of state.map.sectors) sectorName(paint, state, view, plot, fan);
  }
  const priority = (spot: Spot) =>
    spot.world.id === state.world.id ? 3 : state.hover === 'cell-' + spot.world.id ? 2 : spot.known?.axis ? 1 : 0;
  for (const spot of [...spots].sort((a, b) => priority(b) - priority(a)))
    if (!view.focused || spot !== primary) worldName(paint, state, view, plot, spot);
}
