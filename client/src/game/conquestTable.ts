// Draw and select territories using the same projected vertices.
import { camera, geometry, type Camera, type Fan } from './conquestProjection.ts';
import { alpha, assaults, covered, plateParts, type Spot, warOver } from './conquestFronts.ts';
import { captions, clear, systemOrbits } from './conquestSystems.ts';
import type { Bounds, ChartState, Paint, World, XY } from './conquestTypes.ts';
import { drawSignals } from './conquestSignal.ts';
import { flotillas, transferWave, weave } from './conquestActivity.ts';
import { standing } from './conquestWar.ts';

const { abs, ceil, cos, hypot, max, min, round, sin } = Math;
const DEG = Math.PI / 180;
const clamp = (value: number, low: number, high: number) => max(low, min(high, value));
function link(paint: Paint, a: XY, b: XY, color: string, width = 1) {
  paint.line(a[0], a[1], b[0], b[1], color, width);
}

// Keep the dotted flight path clear of the two globes. Choose the less
// crowded side of the chord, including when the two worlds lie north/south.
function route(
  paint: Paint,
  state: ChartState,
  view: Camera,
  from: Body,
  to: Body,
  cells: Body[],
  obstacles: Bounds[],
) {
  const across = to.x - from.x;
  const down = to.y - from.y;
  const length = hypot(across, down);
  const clearance = (body: Body) =>
    max(body.mini ? 12 : 5, body.globe * (body.world.ring ? 1.7 : body.selected ? 1.33 : 1.1) + 4);
  const room = length - clearance(from) - clearance(to);
  if (room < 9) return;
  const east = across / length,
    south = down / length;
  const rise = min(room * 0.17, view.radius * 0.085);
  let bend = rise;
  let best = Infinity;
  for (const lift of [rise, -rise]) {
    let cost = 0;
    for (const body of cells) {
      if (body === from || body === to) continue;
      const x = body.x - from.x,
        y = body.y - from.y;
      const t = (x * east + y * south) / length;
      if (t <= 0 || t >= 1) continue;
      const separation = abs(y * east - x * south - 4 * lift * t * (1 - t));
      cost += max(0, clearance(body) + 2 - separation);
    }
    if (cost < best) {
      bend = lift;
      best = cost;
    }
    if (!cost) break;
  }
  const point = (progress: number): XY => {
    const t = (clearance(from) + room * progress) / length;
    const height = 4 * bend * t * (1 - t);
    return [from.x + across * t - south * height, from.y + down * t + east * height];
  };
  const count = clamp(round(room / 8), 2, 112);
  for (let i = 0; i < count; i++) {
    const a = point(i / count),
      b = point((i + 1) / count);
    link(paint, a, b, '#140c08af', 3);
    link(paint, a, point((i + 0.63) / count), '#ffdd92', 1.35);
    obstacles.push({
      x: min(a[0], b[0]) - 3,
      y: min(a[1], b[1]) - 3,
      w: abs(a[0] - b[0]) + 6,
      h: abs(a[1] - b[1]) + 6,
    });
  }
  const phase = (state.time * 0.228) % 1;
  const progress = 0.17 + phase * 0.66;
  const fade = clamp(phase * 5, 0, 1) * clamp((1 - phase) * 6, 0, 1);
  const [x, y] = point(progress);
  paint.glow(x, y, min(12, room * 0.3), alpha('#ffd56c', fade * 0.74));
  if (room < 36) {
    paint.circle(x, y, 1.8, alpha('#fff6dd', fade));
    return;
  }
  const [aheadX, aheadY] = point(progress + 0.01);
  const factor = min(6, room * 0.1) / hypot(aheadX - x, aheadY - y);
  const tipX = (aheadX - x) * factor,
    tipY = (aheadY - y) * factor;
  for (const side of [-1, 1]) {
    paint.line(
      x + tipX,
      y + tipY,
      x - tipX * 0.6 - side * tipY,
      y - tipY * 0.6 + side * tipX,
      alpha('#ffe7aa', fade),
      2,
    );
  }
}

function arc(paint: Paint, view: Camera, start: number, end: number, reach: number, color: string, width = 1) {
  const count = max(1, ceil((end - start) / (reach < 0.3 ? 6 : 2.5)));
  let last = view.project(start, reach);
  for (let i = 1; i <= count; i++) {
    const next = view.project(start + ((end - start) * i) / count, reach);
    link(paint, last, next, color, width);
    last = next;
  }
}

// The rings continue past the field of view when approaching a sector.
// Keep a single fine bearing between neighbouring sectors. There is no
// surface underneath the plot, so the sky is visible between every line.
function bearings(paint: Paint, state: ChartState, view: Camera, fans: Fan[]) {
  const { project, focused, radius } = view;
  const start = focused ? -200 : 0;
  const end = focused ? 20 : 360;
  // Keep the compass outside the territory field. Interior lines come
  // entirely from the campaign boundaries below, including the stepped rim.
  const ring = 1.042;
  arc(paint, view, start, end, ring, '#c2e8ff69', 1.1);
  arc(paint, view, start, end, 1.19, '#c5e8ff23');
  for (const fan of fans) {
    const bearing = view.angle(fan, -60);
    for (const angle of focused ? [bearing, view.angle(fan, 60)] : [bearing]) {
      link(paint, project(angle, 0.157), project(angle, ring), '#b4ddf84f');
      link(paint, project(angle, ring), project(angle, 1.19), '#ceeeff48');
      const point = project(angle, ring);
      paint.glow(...point, 9, '#95dbff66');
      paint.circle(...point, 2.2, '#dbf7ff');
    }
    if (!focused && state.hover === 'sector-' + fan.id) arc(paint, view, bearing, bearing + 120, ring, '#ffe1a0', 2.1);
  }
  for (let i = start; i < end; i += radius < 180 ? 4 : 2) {
    const angle = i + (focused ? 0 : state.yaw);
    const major = i % 30 === 0;
    const tick = major ? 1.081 : i % 10 === 0 ? 1.068 : 1.057;
    link(paint, project(angle, 1.048), project(angle, tick), major ? '#d8f6ffbc' : '#bfe7f879');
    if (major) arc(paint, view, angle - 3, angle + 3, 1.19, '#c1e8ff4d', 1.3);
  }
}

// A narrow fan can leave less room on the sides than along the radius.
// Measure the actual projected edge after tilt, zoom and sector expansion.
function clearance(x: number, y: number, border: readonly XY[]) {
  let squared = Infinity;
  let [left, top] = border[border.length - 1]!;
  for (const [right, bottom] of border) {
    const across = right - left,
      down = bottom - top;
    const length = across * across + down * down;
    if (length > 0) {
      const t = clamp(((x - left) * across + (y - top) * down) / length, 0, 1);
      squared = min(squared, (x - left - t * across) ** 2 + (y - top - t * down) ** 2);
    }
    left = right;
    top = bottom;
  }
  return Math.sqrt(squared);
}

function locate(state: ChartState, view: Camera, world: World, [x, y]: XY, border?: readonly XY[]) {
  const id = 'cell-' + world.id;
  const selected = state.world.id === world.id;
  const hovered = state.hover === id;
  const home = world.id === state.map.hub;
  const known = standing(state.theater, world.id);
  const mini = !view.focused && state.zoom < 1.4 && !selected && !home;
  const depth = state.framing?.depth ?? Number(view.focused);
  const galaxySize = state.zoom < 1.4 && !selected && !home ? 0.014 : 0.026;
  const size = galaxySize + (0.029 - galaxySize) * depth;
  const variation = 1 + 0.15 * cos(world.seed);
  const normal = home ? 0.103 : size * variation;
  const scale = selected ? (home ? 0.117 : view.focused ? 0.062 : 0.051) : normal;
  const ideal = round(
    clamp(scale * view.radius * (world.ring ? 0.83 : 1), mini ? 2 : 5, home ? 86 : view.focused ? 74 : 42),
  );
  const room = border && selected ? clearance(x, y, border) : Infinity;
  const globe = min(ideal, max(1, (room - 3.5) / (world.ring ? 1.82 : 1)));
  return { id, world, known, mini, globe, selected, hovered, home, x, y, room };
}
type Body = ReturnType<typeof locate>;

function globeBounds({ x, y, globe }: Body): Bounds {
  return { x: x - globe, y: y - globe, w: 2 * globe, h: 2 * globe };
}

/** Unclipped endpoint of the camera flight, including an off-screen origin. */
export function tableAnchor(state: ChartState, stage: Bounds, world: World): Bounds | undefined {
  if (stage.w <= 0 || stage.h <= 0 || state.level > 1) return;
  const view = camera(state, stage);
  if (world.id === state.map.hub)
    return view.focused ? undefined : globeBounds(locate(state, view, world, [view.x, view.y]));
  for (const fan of state.map.sectors) {
    if (view.focused && fan.id !== state.sector.id) continue;
    const tile = fan.territories.find((entry) => entry.worldId === world.id);
    if (tile) {
      const { center, border } = geometry(view, fan, tile);
      return globeBounds(locate(state, view, world, center, border));
    }
  }
  return undefined;
}

type Border = { a: XY; b: XY; priority: number };
function territory(
  paint: Paint,
  state: ChartState,
  mesh: ReturnType<typeof geometry>,
  body: Body,
  borders: Map<string, Border>,
) {
  const { selected, hovered, known } = body;
  const { rows, top, border, edges } = mesh;
  paint.polygon(body.id, border);
  const front = known?.axis || known?.fights.length;
  const priority = selected ? 3 : hovered ? 2 : front ? 1 : 0;
  for (let i = 0; i < edges.length; i++) {
    const key = edges[i]!;
    const previous = borders.get(key);
    if (!previous || previous.priority < priority)
      borders.set(key, { a: border[i]!, b: border[(i + 1) % border.length]!, priority });
  }
  const overlay = state.layer !== 'terrain';
  if (!overlay && !front && !hovered && !selected) return;

  const parts = known && plateParts(state.layer, known, 0.73);
  const alert =
    known?.axis || known?.fights.some((fight) => fight.front.attacker === 'Lattice') ? '#fc65a3' : '#ff9584';
  const color = overlay ? '#8ca2b7' : selected ? '#ffbe4c' : front ? alert : '#e1f6ff';
  const opacity = overlay ? 0.14 : selected ? 0.34 : front ? 0.16 : 0.12;
  const fill = { inner: alpha(color, opacity), outer: alpha(color, opacity * 0.36) };
  const count = top.length;
  const first = rows[0]!.bearing;
  const wide = rows.at(-1)!.bearing - first;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i]!.start) continue;
    const middle = ((rows[i]!.bearing + rows[i - 1]!.bearing) / 2 - first) / wide;
    const part = parts?.find(({ until }) => middle <= until);
    const { inner, outer } = part ?? fill;
    const a = top[i - 1]!,
      b = top[i]!,
      lowerA = top[count - i]!,
      lowerB = top[count - i - 1]!;
    const material = (part ? part.solid : !overlay) ? 1 : 2;
    paint.triangle(a, b, lowerA, inner, inner, outer, material);
    paint.triangle(b, lowerB, lowerA, inner, outer, outer, material);
  }
  if (front && !overlay) weave(paint, border, alert, state.time, body.mini ? 10 : 14, selected ? 0.21 : 0.27);
}

// Shared sides receive a single stroke, regardless of tile order.
// The selected territory owns its perimeter even beside another front.
function outlines(paint: Paint, borders: Map<string, Border>, focused: boolean) {
  for (const { a, b, priority } of borders.values()) {
    if (priority === 3) link(paint, a, b, '#ffb6422c', 4);
    const tint =
      priority === 3
        ? '#ffda8a'
        : priority === 2
          ? '#ebfbffcb'
          : priority === 1
            ? '#f3979796'
            : focused
              ? '#c0dff076'
              : '#bcdef16b';
    link(paint, a, b, tint, priority === 3 ? 1.6 : priority === 2 ? 1.3 : 1);
  }
}

function reticle(paint: Paint, body: Body, time: number) {
  const { x, y, world, globe, room } = body;
  const size = min(globe * (world.ring ? 1.88 : 1.25) + 1, room - 1.8);
  if (size < globe + 0.8) return;
  const radius = min(room - 1.5, size + 3);
  const point = (angle: number, reach: number): XY => [x + reach * cos(angle * DEG), y + reach * sin(angle * DEG)];
  for (let i = 0; i < 4; i++) {
    const angle = i * 90 + time * 6;
    for (let j = 0; j < 12; j++) {
      const step = angle + 5 * j;
      link(paint, point(step, size), point(step + 5, size), '#ffe19b', 1.65);
      if (j < 5 && radius - size >= 2) link(paint, point(step, radius), point(step + 5, radius), '#ffce6c9b');
    }
  }
}

function marker(paint: Paint, state: ChartState, body: Body) {
  const { x, y, globe, world, mini, selected, hovered, home } = body;
  const hot = hovered || state.hover === 'system-' + world.system;
  if (state.cinematic || !covered(state.layer, body)) {
    if (mini) paint.glow(x, y, max(9, globe * 3.8), '#010915ed');
    const halo = state.cinematic
      ? '#93c9f765'
      : selected
        ? '#ffbc57ca'
        : hot
          ? '#ccfaffbd'
          : home
            ? '#91dfffcb'
            : '#9ddcff62';
    paint.glow(x, y, globe * (mini ? 3.5 : 2.5), halo);
    if (home) {
      paint.glow(x, y, globe * 4.1, '#77dafc42');
      paint.glow(x, y, globe * 1.57, '#b7effff5');
    }
    if (mini && globe < 4) {
      const ray = globe * (1.88 + 0.28 * sin(world.seed + state.time * 1.4));
      paint.line(x - ray, y, x + ray, y, '#a2e8ff97');
      paint.line(x, y - ray * 0.77, x, y + ray * 0.77, '#ade6ff96');
      paint.circle(x, y, globe * 0.78, '#0d213b');
      paint.circle(x, y, globe * 0.6, '#edfcff');
    } else {
      paint.planet(
        world,
        x,
        y,
        globe,
        home ? sin(state.time * 0.15) * 0.38 : (world.seed % 8) + 0.083 * state.time,
        home ? 0.44 : 0.18,
        state.time,
      );
    }
    if (selected && !state.cinematic) reticle(paint, body, state.time);
  }
}

// The berth belongs to the current world, regardless of which one the
// player is inspecting. Give its ship a clear, selectable place in orbit.
function ship(paint: Paint, body: Body, box: Bounds, obstacles: Bounds[]) {
  const { x, y, globe, mini, world } = body;
  const size = clamp(globe * 0.6, 13, 21);
  const radius = max(globe * (world.ring ? 1.76 : 1.4), mini ? 13 : 8) + size * 0.73;
  for (const bearing of [18, 162, -162, -18, 90, -90, 50, 130, -130, -50]) {
    const left = x + radius * cos(bearing * DEG);
    const top = y + radius * sin(bearing * DEG);
    const mark = { x: left - size / 2, y: top - size / 2, w: size, h: size };
    if (!clear({ box, obstacles }, mark)) continue;
    paint.glow(left, top, size * 1.2, '#031325d9');
    paint.image('icon-ship', left, top, size, size, '#94f5ff');
    paint.reserve?.(mark);
    obstacles.push(mark);
    return mark;
  }
  return undefined;
}

function footprint(state: ChartState, view: Camera, body: Body): Bounds {
  const { x, y, globe, selected, known, world } = body;
  const mark = covered(state.layer, body) ? 12 : 6;
  const half = max(mark, globe * (selected ? 1.33 : 1.05));
  const span = world.ring ? half * 1.48 : half;
  const above = known?.axis ? max(half, min(68, view.radius * 0.19)) : half;
  return { x: x - span, y: y - above, w: 2 * span, h: above + half };
}

/** The selected globe stays in stage coordinates so its readout can follow it. */
export function drawTable(paint: Paint, state: ChartState, stage: Bounds, glass = false): Bounds | undefined {
  if (stage.w <= 0 || stage.h <= 0) return;
  const view = camera(state, stage, glass);
  const move = state.framing;
  const fans = state.map.sectors.filter((fan) => !view.focused || fan.id === (move?.sector ?? state.sector.id));
  // Only the chart ornaments fade. The traversed fan remains fully lit.
  const exposure = move ? clamp((Math.abs(move.depth - 0.5) - 0.06) * 3.6, 0, 1) : 1;
  const quiet = (draw: () => void) => {
    if (!move || !paint.plane || exposure >= 1 || (paint.reveal?.() ?? 1) < 1) draw();
    else if (exposure > 0) paint.plane({ x: 0, y: 0, scale: 1, opacity: exposure, active: false }, draw);
  };
  const neighbours = new Set<Body>();
  const worlds = new Map(state.data.worlds.map((world) => [world.id, world]));
  const cells: Body[] = [];
  function visible(world: World, point: XY, border?: readonly XY[]) {
    const body = locate(state, view, world, point, border);
    const tracked = paint.disc?.(world, 0);
    if (tracked) {
      body.globe = tracked;
      body.mini = false;
    }
    return body;
  }
  if (!state.cinematic) quiet(() => bearings(paint, state, view, fans));
  for (const fan of fans) {
    const side = move && move.sector !== fan.id;
    const draw = () => {
      const borders = new Map<string, Border>();
      for (const tile of fan.territories) {
        const world = worlds.get(tile.worldId);
        if (!world) continue;
        const mesh = geometry(view, fan, tile);
        const body = visible(world, mesh.center, mesh.border);
        if (side) neighbours.add(body);
        cells.push(body);
        if (!state.cinematic) territory(paint, state, mesh, body, borders);
      }
      outlines(paint, borders, view.focused);
    };
    if (side) quiet(draw);
    else draw();
  }
  const home = worlds.get(state.map.hub);
  if (!view.focused && home) {
    const central = visible(home, [view.x, view.y]);
    cells.push(central);
    if (move) neighbours.add(central);
  }
  const drawBody = (body: Body) => {
    if (neighbours.has(body)) quiet(() => marker(paint, state, body));
    else marker(paint, state, body);
  };
  const selected = cells.find((body) => body.selected);
  if (state.cinematic) {
    for (const body of cells) drawBody(body);
    return selected && globeBounds(selected);
  }
  const start = cells.find((body) => body.world.id === state.at?.id);
  const plot = { box: stage, obstacles: cells.map((body) => footprint(state, view, body)) };
  quiet(() => {
    if (view.focused && !glass) systemOrbits(paint, state, cells);
    if (start && selected && start !== selected) route(paint, state, view, start, selected, cells, plot.obstacles);

    // A fleet attacking from another sector enters from its side of the chart.
    const aside = ({ y }: Spot, source: string): XY | undefined => {
      const fan = state.map.sectors.find(({ territories }) => territories.some(({ worldId }) => worldId === source));
      if (!fan || !view.focused) return undefined;
      const turn = sin((fan.centerDegrees - fans[0]!.centerDegrees) * DEG);
      return [turn > 0 ? stage.x + stage.w + 8 : stage.x - 8, y - 24];
    };
    if (state.theater) assaults(paint, state.time, cells, aside, plot.obstacles);
    if (state.theater && !glass) flotillas(paint, state, cells, aside, plot.obstacles);
  });
  for (const body of cells) {
    if (!glass) transferWave(paint, state, body);
    drawBody(body);
    if (!glass) drawSignals(paint, state, body.world, body.x, body.y, body.globe);
  }
  // A portrait sector can have a large radius but very little horizontal
  // space between planets. Limit the heraldry to the available width.
  const reach = min(view.radius, stage.w * (view.focused ? 0.84 : 0.65));
  let berth: Bounds | undefined;
  quiet(() => {
    if (state.theater) warOver(paint, state, cells, reach, plot);
    if (start) berth = ship(paint, start, view.field, plot.obstacles);
    if (!glass) captions(paint, state, view, { box: view.field, obstacles: plot.obstacles }, cells);
  });
  // Labels, routes and combat marks never displace a planet's own center.
  for (const body of cells) {
    const reach = max(body.globe, clamp(view.radius * 0.07, 7, 11));
    paint.hit(body.id, body.x - reach, body.y - reach, 2 * reach, 2 * reach);
  }
  // The only shortcut inside a territory is the visible ship itself.
  quiet(() => {
    if (berth) paint.hit('position', berth.x, berth.y, berth.w, berth.h);
  });
  if (!selected) return;
  const { x, y } = selected;
  if (x < stage.x || x > stage.x + stage.w || y < stage.y || y > stage.y + stage.h) return;
  return globeBounds(selected);
}
