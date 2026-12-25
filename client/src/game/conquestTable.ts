// Draw and select territories using the same projected vertices.
import { camera, geometry, type Camera, type Fan, type Tile } from './conquestProjection.ts';
import { alpha, assaults, clashColor, covered, plateParts, type Spot, warOver } from './conquestFronts.ts';
import { beacon, callout, directory, nameBadge, systemLayout, systems, type Group } from './conquestSystems.ts';
import type { Bounds, ChartState, Paint, World, XY } from './conquestTypes.ts';
import { standing, type Standing } from './conquestWar.ts';
import { holderColor } from './frontWords.ts';

const { abs, atan2, ceil, cos, hypot, max, min, round, sin } = Math;
const DEG = Math.PI / 180;
const clamp = (value: number, low: number, high: number) => max(low, min(high, value));
function link(paint: Paint, a: XY, b: XY, color: string, width = 1) {
  paint.line(a[0], a[1], b[0], b[1], color, width);
}

function arc(
  paint: Paint,
  view: Camera,
  start: number,
  end: number,
  reach: number,
  height: number,
  color: string,
  width = 1,
) {
  const count = max(1, ceil((end - start) / (reach < 0.3 ? 6 : 3)));
  let last = view.project(start, reach, height);
  for (let i = 1; i <= count; i++) {
    const next = view.project(start + ((end - start) * i) / count, reach, height);
    link(paint, last, next, color, width);
    last = next;
  }
}

function bearings(paint: Paint, state: ChartState, view: Camera, fans: Fan[]) {
  const { project, radius, x, y, focused, spread } = view;
  const start = focused ? 270 - 62 * spread : 0,
    end = focused ? 270 + 62 * spread : 360;
  paint.glow(x, y, radius * 1.35, '#20789570');
  for (const reach of [1.04, 1.068, 1.285]) {
    arc(paint, view, start, end, reach, -0.032, reach === 1.04 ? '#99d7e061' : reach > 1.2 ? '#96cfe51e' : '#97cfe43c');
  }
  for (let i = 0; i < 360; i += 2) {
    if (i < start || i > end) continue;
    const bearing = (focused ? 0 : state.yaw) + i;
    const major = i % 30 === 0;
    const tick = major ? 1.098 : i % 10 === 0 ? 1.062 : 1.049;
    link(paint, project(bearing, 1.044, -0.032), project(bearing, tick, -0.032), major ? '#a4d6e696' : '#94ced772');
    if (i % 4 === 0) paint.circle(...project(bearing, 1.126, -0.032), 0.9, '#91c6db77');
    if (!focused && i % 120 === 30) {
      for (let j = 0; j < 34; j++) {
        const distance = 0.176 + j * 0.03;
        link(paint, project(bearing, distance, -0.035), project(bearing, distance + 0.01, -0.035), '#90ccdb7c');
      }
      for (let j = 0; j < 4; j++) {
        const distance = 0.855 + j * 0.031;
        link(paint, project(bearing - 1.2, distance, -0.035), project(bearing + 1.2, distance, -0.035), '#aac9dbac');
      }
    }
  }
  for (const fan of fans) {
    const active = state.sector.id === fan.id;
    for (const direction of [-1, 1]) {
      const bearing = view.axis(fan) + direction * 29;
      arc(paint, view, bearing - 12, bearing + 12, 1.045, -0.032, active ? '#eebd7fba' : '#91c5d486', 1.2);
      arc(paint, view, bearing - 5, bearing + 5, 1.051, -0.032, active ? '#ffe2a6ba' : '#91c5d486', 2);
    }
  }
}
function pigments(state: ChartState, band: number, active: boolean, selected: boolean, known: Standing | undefined) {
  const brightness = (active ? 1 : 0.75) * (1 - band * 0.11);
  let inner = alpha(active ? '#26778c' : '#205a78', brightness * 0.73);
  let outer = alpha(active ? '#0d3548' : '#09253a', brightness * 0.53);
  let trim = active ? '#9fdbe9' : '#72bfd5';
  let marker = active ? '#d7f3ff' : '#b8d7eb';
  const parts = known && plateParts(state.layer, known, min(1, brightness * 1.12));
  // The atlas supplies geography only. Hatch unreported layers in neutral ink.
  const hatch = state.layer !== 'terrain';
  if (parts) {
    const holder = state.layer === 'power' ? known.holder : parts[0]!.solid ? 'Lattice' : null;
    trim = marker = holder ? holderColor(holder) : '#8297a8';
  } else if (known?.fights.length && !selected) {
    // Land that is fought over takes the color of whoever came for it, and beats where that is the Axis.
    const color = known.axis ? '#ff3f6e' : clashColor(known.fights[0]!),
      heat = known.axis ? 0.78 + 0.16 * sin(state.time * 3) : 0.46;
    [inner, outer, trim] = [alpha(color, heat), alpha(color, heat * 0.42), color];
  } else if (hatch) {
    trim = marker = '#8297a8';
    inner = alpha('#3c536c', brightness * 0.58);
    outer = alpha('#192b3a', brightness * 0.41);
  } else if (selected) {
    inner = '#ffcb63f0';
    outer = '#a24b0eb4';
  }
  if (selected) trim = '#ffbd64';
  return { inner, outer, trim, marker, hatch, parts };
}

function plate(
  paint: Paint,
  state: ChartState,
  view: Camera,
  fan: Fan,
  tile: Tile,
  world: World,
  group: Group | undefined,
) {
  const id = 'cell-' + world.id;
  const selected = state.world.id === world.id;
  const mesh = geometry(view, fan, tile, selected ? state.lift : 0);
  const { center, perspective, bearing } = mesh;
  const known = standing(state.theater, world.id);
  const colors = pigments(state, tile.band, state.sector.id === fan.id, selected, known);
  const { radius, focused } = view;
  const mini = !focused && state.zoom < 1.4 && !selected;
  const labeled = !mini && (focused || radius >= 235);
  const size = round(
    clamp((focused ? 0.026 : 0.034) * radius * Math.sqrt(perspective), view.compact ? 10 : 11, focused ? 17 : 16),
  );
  let globe = clamp(
    round(radius * perspective * (focused ? 0.029 : 0.021) + (selected ? (focused || radius < 235 ? 4 : 7) : 0)),
    5,
    focused ? 29 : 22,
  );
  if (world.ring) globe *= 0.89;
  if (mini) globe = clamp(round(0.011 * radius), 2, 6);
  let [x, y] = center;
  if (!focused && selected && tile.band === 0 && radius >= 235) {
    x += cos(bearing * DEG) * radius * 0.021;
    y += sin(bearing * DEG) * radius * 0.031;
    globe = min(globe, max(4, radius * 0.031));
  }
  if (labeled) y -= globe * 0.9 + 1;
  const title = selected ? world.name.toUpperCase() : world.name;
  const textSize = selected ? size + 2 : size;
  const lead = labeled && group && radius >= 265 ? textSize : 0;
  const width = labeled
    ? paint.width(title, textSize, selected ? 'display' : 'signal') + lead + (selected ? 14 : 4)
    : 0;
  const caption = labeled ? globe + size * 0.61 + (selected ? 6 : 3) : 0;
  return {
    world,
    known,
    group,
    lead,
    id,
    mesh,
    colors,
    mini,
    labeled,
    selected,
    hovered: state.hover === id,
    globe,
    x,
    y,
    title,
    textSize,
    width,
    caption,
  };
}
type Plate = ReturnType<typeof plate>;

function walls(paint: Paint, cell: Plate) {
  const { top, base } = cell.mesh;
  const { selected } = cell;
  const rim = alpha(cell.colors.trim, selected ? 0.82 : 0.32);
  for (let i = 0; i < base.length; i++) {
    const j = (i + 1) % top.length;
    const a = top[i]!,
      b = top[j]!,
      lowerA = base[i]!,
      lowerB = base[j]!;
    if ((b[0] - a[0]) * (lowerA[1] - a[1]) <= (b[1] - a[1]) * (lowerA[0] - a[0])) continue;
    const high = selected ? '#d68228' : '#0b2434';
    const low = selected ? '#733809' : '#020c16';
    paint.triangle(a, b, lowerA, high, high, low);
    paint.triangle(b, lowerB, lowerA, high, low, low);
    if (selected || abs(lowerA[1] - a[1]) > 6) {
      link(paint, lowerA, lowerB, rim);
      if (selected || i % 2 === 0) link(paint, a, lowerA, selected ? '#f3ac598f' : '#80c8d72b');
    }
    paint.polygon(cell.id, [a, b, lowerB, lowerA]);
  }
}

function surface(paint: Paint, cell: Plate, seconds: number) {
  const { trim, hatch, parts } = cell.colors;
  const { top, rows } = cell.mesh;
  const { selected, hovered } = cell;
  const count = top.length;
  const first = rows[0]!.bearing,
    wide = rows.at(-1)!.bearing - first;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i]!.start) continue;
    const middle = ((rows[i]!.bearing + rows[i - 1]!.bearing) / 2 - first) / wide;
    const part = parts?.find(({ until }) => middle <= until);
    const { inner, outer } = part ?? cell.colors;
    const a = top[i - 1]!,
      b = top[i]!,
      lowerA = top[count - i]!,
      lowerB = top[count - i - 1]!;
    const material = (part ? part.solid : !hatch) ? 1 : 2;
    paint.triangle(a, b, lowerA, inner, inner, outer, material);
    paint.triangle(b, lowerB, lowerA, inner, outer, outer, material);
  }
  const stroke = selected ? '#ffdf97' : hovered ? '#e9f6ff' : alpha(trim, 0.57);
  const bloom = alpha(trim, selected ? 0.39 + 0.12 * sin(3.6 * seconds) : hovered ? 0.26 : 0.09);
  for (let i = 0; i < count; i++) {
    const a = top[i]!,
      b = top[(i + 1) % count]!;
    if (a[0] === b[0] && a[1] === b[1]) continue;
    if (selected || hovered) link(paint, a, b, bloom, selected ? 6 : 3);
    link(paint, a, b, stroke, selected ? 2 : hovered ? 1.45 : 1);
  }
  paint.polygon(cell.id, top);
}

function ring(paint: Paint, x: number, y: number, radius: number, color: string, turn?: number) {
  let previous: XY | undefined;
  for (let i = 0; i <= 32; i++) {
    const theta = ((turn ?? 0) + i * 11.25) * DEG;
    const point: XY = [x + radius * cos(theta), y + radius * sin(theta)];
    if (previous && (turn === undefined || i % 8 < 5)) link(paint, previous, point, color, 1.35);
    previous = point;
  }
}

// Prevent lifted planets in the front row from covering names on the row behind.
function separate(cells: Plate[], limit: number) {
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < cells.length; i++) {
      const rear = cells[i]!;
      if (!rear.labeled) continue;
      for (let j = i + 1; j < cells.length; j++) {
        const front = cells[j]!;
        if (!front.labeled || rear.y > front.y) continue;
        const gap = abs(rear.x - front.x);
        const bottom = rear.y + rear.caption + rear.textSize * 0.55 + 2;
        let required = 0;
        if (gap < rear.width / 2 + front.globe * (front.world.ring ? 1.62 : 1.1))
          required = bottom - (front.y - front.globe);
        if (gap < (rear.width + front.width) / 2)
          required = max(required, bottom - (front.y + front.caption - front.textSize * 0.55));
        const shift = clamp(required * 0.5, 0, limit / 4);
        rear.y -= shift;
        front.y += shift;
      }
    }
  }
}

// At phone heights the rear row can be less than one label above the next.
// Keep every globe clear of the bars. Drop only names already in the strip
// that would cover another planet or its label.
function fitNames(cells: Plate[], box: Bounds, keepInside: boolean) {
  const top = box.y + 44;
  const bottom = box.y + box.h - 44;
  const occupied = cells.map((cell) => {
    const half = cell.globe * (cell.world.ring ? 1.55 : 1);
    if (keepInside) cell.y = clamp(cell.y, top + cell.globe, bottom - cell.globe);
    return { x: cell.x, y: cell.y, half, height: cell.globe };
  });
  for (const cell of [...cells].sort((a, b) => Number(b.selected) - Number(a.selected))) {
    if (!cell.labeled) continue;
    const { x, width, textSize } = cell;
    const half = width / 2;
    const height = textSize / 2 + 1;
    const y = cell.y + cell.caption;
    const covers = occupied.some(
      (item) => abs(x - item.x) < half + item.half && abs(y - item.y) < height + item.height,
    );
    if (covers || y - height < top || y + height > bottom) cell.labeled = false;
    else occupied.push({ x, y, half, height });
  }
}

function marker(paint: Paint, state: ChartState, view: Camera, cell: Plate) {
  const { x, y, globe, world, colors, mini, selected } = cell;
  if (mini && !covered(state.layer, cell)) {
    const tint = colors.marker;
    const size = clamp(view.radius * 0.0025, 0.6, 1.5) * cell.mesh.perspective * (0.91 + 0.065 * cos(world.seed));
    paint.glow(x, y, 13 * size, alpha(tint, 0.44 + 0.07 * sin(world.seed + 2.4 * state.time)));
    const tip = size * 2.65;
    paint.triangle([x - tip, y], [x, y - tip], [x + tip, y], tint);
    paint.triangle([x - tip, y], [x, y + tip], [x + tip, y], tint);
    const ray = 4.65 * size;
    paint.line(x - ray, y, x + ray, y, tint + 'ab');
    paint.line(x, y - ray, x, y + ray, tint + 'ab');
    paint.circle(x, y, max(1, 1.5 * size), '#ffffff');
  } else if (!mini) {
    const size = globe * (world.ring ? 1.66 : 1.31);
    paint.glow(x, y, size * 2, selected ? '#ffb33fe6' : '#a4dfff30');
    if (selected) ring(paint, x, y, size, '#ffe39f', 10 * state.time);
    paint.planet(world, x, y, globe, (world.seed % 8) + 0.116 * state.time, 0.18, state.time);
  }
  if (state.at?.id === world.id) {
    if (mini) ring(paint, x, y, 9, '#7ceee5');
    paint.image('icon-ship', x + globe + 5, y - 2, 11, 11, '#93e7ea');
  }
  if (cell.labeled) {
    const { textSize, title, width, caption, group, lead } = cell;
    const baseline = y + caption;
    const face = selected ? 'display' : 'signal';
    if (selected) paint.rect(x - width / 2, baseline - textSize / 2 - 2, width, textSize + 4, '#130f0adb');
    else paint.text(title, x + lead / 2 + 1, baseline + 1, textSize, '#020811', face, 'center');
    if (group && lead) nameBadge(paint, group, x - width / 2 + lead * 0.45 + (selected ? 6 : 1), baseline, textSize);
    const tint = selected ? '#ffe8be' : group?.hot || !lead ? (group?.ink ?? '#d0edf7') : '#d0edf7';
    paint.text(title, x + lead / 2, baseline, textSize, tint, face, 'center');
    paint.hit(cell.id, x - width / 2, baseline - textSize / 2 - 1, width, textSize + 2);
  }
}

function route(paint: Paint, state: ChartState, view: Camera, from: XY, to: XY) {
  const across = to[0] - from[0],
    down = to[1] - from[1],
    length = hypot(across, down);
  if (length < 28 || view.radius < 110) return;
  const bend = min(length * 0.37, view.radius * 0.113) * view.tilt * (0.22 + (abs(across) / length) * 0.78);
  const point = (t: number): XY => [from[0] + across * t, from[1] + down * t - 4 * bend * t * (1 - t)];
  const count = clamp(round(length / 8), 6, 112);
  for (let i = 0; i < count; i++) {
    const a = point(i / count);
    link(paint, a, point((i + 1) / count), '#ffb94142', 3.4);
    link(paint, a, point((i + 0.55) / count), '#ffdd92', 1.4);
  }
  const phase = (state.time * 0.228) % 1,
    progress = 0.19 + phase * 0.76;
  const fade = clamp(phase * 5, 0, 1) * clamp((1 - phase) * 6, 0, 1);
  const [x, y] = point(progress);
  const angle = atan2(down - 4 * bend * (1 - 2 * progress), across);
  const width = clamp(view.radius * 0.064, 15, 32);
  const visible = view.radius > 230 && length > view.radius * 0.34;
  paint.glow(x, y, visible ? 13 : 7, alpha('#ffd56c', fade * 0.6));
  const tail = visible ? width * 0.49 : 0;
  paint.line(
    x - cos(angle) * tail,
    y - sin(angle) * tail,
    x - cos(angle) * (tail + 9),
    y - sin(angle) * (tail + 9),
    alpha('#adefff', fade),
    1.5,
  );
  if (visible) {
    const ahead = cos(angle) * width * 0.34,
      acrossTip = sin(angle) * width * 0.34;
    const ink = alpha('#ffe8b6', fade);
    for (const side of [-1, 1]) {
      paint.line(
        x + ahead,
        y + acrossTip,
        x - ahead * 0.65 - side * acrossTip * 0.65,
        y - acrossTip * 0.65 + side * ahead * 0.65,
        ink,
        2,
      );
    }
  } else paint.circle(x, y, 1.7, alpha('#ffffff', fade));
}

// Names are horizontal screen-space labels. Keep badges and their labels
// off all hit centers even when rotation brings a sector against a toolbar.
function captions(
  paint: Paint,
  state: ChartState,
  box: Bounds,
  view: Camera,
  cells: Plate[],
  hub: XY,
  hubSize: number,
  homeGroup: Group | undefined,
) {
  const pad = view.compact ? 44 : 56;
  const top = box.y + pad,
    bottom = box.y + box.h - pad;
  const obstacles: Bounds[] = cells.map((cell) => {
    // A mark of the war's is larger than a planet's point of light, and the Axis stands far over it.
    const mark = covered(state.layer, cell) ? 12 : 6;
    const half = max(cell.labeled ? cell.width / 2 : mark, cell.globe * (cell.world.ring ? 1.55 : 1));
    const above = max(cell.globe, cell.known?.axis ? view.radius * 0.19 : mark);
    return {
      x: cell.x - half,
      y: cell.y - above,
      w: half * 2,
      h: above + max(above, cell.caption + cell.textSize / 2),
    };
  });
  obstacles.push({ x: hub[0] - hubSize, y: hub[1] - hubSize, w: 2 * hubSize, h: 2 * hubSize });
  function clear(x: number, y: number, w: number, h: number) {
    if (x - w < box.x || x + w > box.x + box.w || y - h < top || y + h > bottom) return false;
    return !obstacles.some(
      (item) => x + w >= item.x && x - w <= item.x + item.w && y + h >= item.y && y - h <= item.y + item.h,
    );
  }
  function place(id: string, x: number, y: number, w: number, h: number) {
    paint.hit(id, x - w, y - h, w * 2, h * 2);
    obstacles.push({ x: x - w, y: y - h, w: w * 2, h: h * 2 });
  }
  const home = state.data.worlds.find((world) => world.id === state.map.hub);
  if (home && view.radius >= 235) {
    const size = clamp(box.w * 0.014, 11, 18),
      title = home.name.toUpperCase();
    const lead = homeGroup ? size : 0;
    const half = (paint.width(title, size) + lead) / 2 + 6;
    const y = hub[1] + hubSize + size * 0.72;
    if (clear(hub[0], y, half, size * 0.64)) {
      const active = state.world.id === home.id;
      paint.rect(hub[0] - half, y - size * 0.64, half * 2, size * 1.28, active ? '#352311' : '#03111ada');
      if (homeGroup) nameBadge(paint, homeGroup, hub[0] - half + lead * 0.45 + 5, y, size);
      paint.text(title, hub[0] + lead / 2, y, size, active ? '#ffcc80' : '#dfedf0', 'signal', 'center');
      place('cell-' + home.id, hub[0], y, half, size * 0.64);
    }
  }
  for (const [index, fan] of state.map.sectors.entries()) {
    const id = 'sector-' + fan.id;
    const tint = state.sector.id === fan.id || state.hover === id ? '#ffd78f' : '#badce9';
    const theta = view.axis(fan);
    const bearing = theta + (index === 0 ? 14 * clamp((abs(sin(theta * DEG)) - 0.64) / 0.32, 0, 1) : 0);
    const crest = clamp(view.radius * 0.082, 22, 40);
    const [x, y] = view.project(bearing, 1.142, 0.007);
    const limit = (x: number, y: number): XY => [
      clamp(x, box.x + crest * 0.5 + 3, box.x + box.w - crest * 0.5 - 3),
      clamp(y, top + crest * 0.5, bottom - crest * 0.5),
    ];
    let [left, line] = limit(x, y);
    if (!clear(left, line, crest / 2, crest / 2)) {
      // Search in increasing screen distance; prefer the radial direction.
      seek: for (let distance = 4; distance < max(100, 4 * crest); distance += 5) {
        for (let i = 0; i < 24; i++) {
          const angle = (bearing + 15 * (i % 2 === 0 ? i / 2 : -(i + 1) / 2)) * DEG;
          const candidate = limit(left + distance * cos(angle), line + distance * sin(angle));
          if (clear(...candidate, crest / 2, crest / 2)) {
            [left, line] = candidate;
            break seek;
          }
        }
      }
    }
    link(paint, view.project(bearing, 1.015, -0.04), [left, line], tint + '8a');
    paint.glow(left, line, crest, '#010810eb');
    paint.image('crest' + index, left, line, crest * 0.82, crest * 0.82, tint);
    place(id, left, line, crest / 2, crest / 2);
    const name = state.data.sectors.find((sector) => sector.id === fan.id)?.name.toUpperCase();
    if (!name || view.radius < 110) continue;
    const size = clamp(box.w * 0.019, 12, 22);
    const width = paint.width(name, size, 'display') / 2 + 3;
    const height = size * 0.6;
    const beside = (width + crest / 2 + 4) * (left < box.x + box.w / 2 ? -1 : 1);
    const above = height + crest / 2 + 3;
    const middle = clamp(left, box.x + width + 3, box.x + box.w - width - 3);
    const choices: XY[] = [
      [middle, line - above],
      [left + beside, line],
      [left - beside, line],
      [middle, line + above],
    ];
    const target = choices.find((point) => clear(...point, width, height));
    if (!target) continue;
    paint.text(name, target[0] + 1, target[1] + 1, size, '#01060c', 'display', 'center');
    paint.text(name, ...target, size, tint, 'display', 'center');
    place(id, ...target, width, height);
  }
  const hot = cells.find((cell) => cell.hovered) ?? cells.find((cell) => cell.known?.axis);
  if (hot) callout(paint, hot, hot.group, box, clear, obstacles);
  for (const cell of cells) {
    if (cell !== hot) callout(paint, cell, cell.group, box, clear, obstacles);
  }
}

function pedestal(paint: Paint, state: ChartState, view: Camera, hub: XY, size: number) {
  const { project } = view;
  paint.glow(...hub, size * 2.25, '#088dec78');
  for (let i = 0; i < 48; i++) {
    paint.triangle([view.x, view.y], project(i * 7.5, 0.179, 0.065), project((i + 1) * 7.5, 0.179, 0.065), '#061c2d');
  }
  for (let i = 0; i < 5; i++)
    arc(paint, view, 0, 360, 0.17, 0.066 - i * 0.022, i === 0 ? '#b9f0ffce' : '#82cee646', i === 0 ? 1.3 : 1);
  arc(paint, view, 0, 360, 0.138, 0.07, '#82e9ff91', 1.6);
  paint.glow(...hub, size * 1.39, '#66e6ffae');
  const active = state.world.id === state.map.hub;
  for (let i = 0; i < 3; i++) {
    const theta = state.time * 15 + i * 120;
    arc(paint, view, theta, theta + 53, 0.177, 0.072, active ? '#ffd17b' : '#a4eaff', active ? 2.9 : 1.7);
  }
}

/** Draws the three-front overview or one sector. Stage coordinates include both toolbars. */
export function drawTable(paint: Paint, state: ChartState, stage: Bounds): void {
  if (stage.w <= 0 || stage.h <= 0) return;
  const groups = systems(state);
  const placement = systemLayout(state, stage);
  directory(paint, state, groups, placement);
  if (placement.mode === 'catalog') return;
  const box = placement.map;
  paint.clip(placement.mode === 'strip' ? { ...box, h: placement.key.y - box.y } : box);
  const view = camera(state, box);
  const fans = state.map.sectors.filter((fan) => !view.focused || fan.id === state.sector.id);
  const worlds = new Map(state.data.worlds.map((world) => [world.id, world]));
  const cells: Plate[] = [];
  for (const fan of fans) {
    for (const tile of fan.territories) {
      const world = worlds.get(tile.worldId);
      if (world) cells.push(plate(paint, state, view, fan, tile, world, groups.get(world.system)));
    }
  }
  cells.sort((a, b) => a.mesh.depth - b.mesh.depth);
  if (view.focused || state.zoom >= 1.4) separate(cells, max(21, view.radius * 0.032));
  if (view.focused && view.compact) fitNames(cells, box, state.zoom <= 1 && !state.panY);
  bearings(paint, state, view, fans);
  const selected = cells.find((cell) => cell.selected);
  for (const cell of cells) if (!cell.selected) walls(paint, cell);
  for (const cell of cells) if (!cell.selected) surface(paint, cell, state.time);
  if (selected) {
    paint.glow(...selected.mesh.center, view.radius * 0.22, '#010712a0');
    walls(paint, selected);
    surface(paint, selected, state.time);
  }
  const hub = view.project(0, 0, view.radius < 200 ? 0.054 : 0.084);
  const size = round(clamp(view.radius * 0.121, 6, 88));
  const home = worlds.get(state.map.hub);
  if (!view.focused && home) {
    pedestal(paint, state, view, hub, size);
    const position = (world: World): XY | undefined => {
      const cell = cells.find((item) => item.world.id === world.id);
      return cell ? [cell.x, cell.y] : world.id === home.id ? hub : undefined;
    };
    const start = state.at ? position(state.at) : undefined,
      end = position(state.world);
    if (start && end) route(paint, state, view, start, end);
  }
  // In a sector, what comes from the next one comes in from that side.
  const aside = ({ y }: Spot, source: string): XY | undefined => {
    const fan = state.map.sectors.find(({ territories }) => territories.some(({ worldId }) => worldId === source));
    if (!fan || !view.focused) return undefined;
    const turn = sin((fan.centerDegrees - fans[0]!.centerDegrees) * DEG);
    return [turn > 0 ? box.x + box.w + 8 : box.x - 8, y - 24];
  };
  if (state.theater) assaults(paint, state.time, cells, aside);
  for (const cell of cells) {
    beacon(paint, cell.group, covered(state.layer, cell) ? { ...cell, mini: false } : cell, view.radius);
    marker(paint, state, view, cell);
  }
  if (state.theater) warOver(paint, state, cells, view.radius);
  if (!view.focused && home) {
    paint.planet(home, ...hub, size, sin(state.time * 0.15) * 0.38, 0.44, state.time);
    const group = groups.get(home.system);
    if (group?.hot) ring(paint, ...hub, size * 1.05, group.ink);
    paint.hit('cell-' + home.id, hub[0] - size, hub[1] - size, 2 * size, 2 * size);
    captions(paint, state, box, view, cells, hub, size, group);
  }
  // A label or elevated face must never steal an adjacent beacon's center.
  for (const cell of cells) {
    let reach = clamp(cell.globe, clamp(view.radius * 0.055, 5, 8), 22);
    if (!cell.mini || view.radius < 115)
      for (const other of cells) {
        if (cell !== other) reach = min(reach, max(abs(cell.x - other.x), abs(cell.y - other.y)) - 1);
      }
    paint.hit(cell.id, cell.x - reach, cell.y - reach, 2 * reach, 2 * reach);
  }
  paint.clip(stage);
}
