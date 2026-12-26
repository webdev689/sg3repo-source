import {
  assaults,
  axisOver,
  clashColor,
  clashMark,
  emblem,
  holdingsBar,
  type Spot,
  warOver,
} from './conquestFronts.ts';
import { allegiance, type Bounds, type ChartState, mission, type Paint, type World, type XY } from './conquestTypes.ts';
import { groundBits, standing } from './conquestWar.ts';
import { holderColor } from './frontWords.ts';

const GOLD = '#ffd28a';
const HOVER = '#a8deff';
const TAU = 2 * Math.PI;
const { cos, sin, min, max, hypot, round } = Math;
type Vector = readonly [number, number, number];
type Angle = { lon: number; lat: number };

/** Longitude is wrapped at the far meridian. South is positive, as in the surface atlas. */
export function focusSite(world: World, site: number): Angle {
  const centre = world.regions[site];
  if (!centre) return { lon: 0, lat: 0.32 };
  // Offset the view a little to leave part of the neighboring territories in sight.
  const x = -0.43,
    y = -0.21,
    z = Math.sqrt(1 - x * x - y * y);
  const lon = centre.lon + Math.atan2(x, z * cos(centre.lat) - y * sin(centre.lat));
  const lat = Math.asin(y * cos(centre.lat) + z * sin(centre.lat));
  return { lon: Math.atan2(sin(lon), cos(lon)), lat: max(-1.36, min(1.36, lat)) };
}

function project(point: Angle, view: Angle): Vector {
  const delta = point.lon - view.lon,
    forward = cos(point.lat) * cos(delta),
    south = sin(point.lat);
  return [
    cos(point.lat) * sin(delta),
    south * cos(view.lat) - forward * sin(view.lat),
    south * sin(view.lat) + forward * cos(view.lat),
  ];
}

function dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vector, b: Vector): Vector {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function scale(vec: Vector, n: number): Vector {
  return [vec[0] * n, vec[1] * n, vec[2] * n];
}

// A region is the intersection of the near hemisphere and all great-circle half-spaces where
// its landing site is closer than another. Project the curved edges too, so a tap on the
// terrain between two markers selects the visible surface even near the limb.
function cellPolygon(site: Vector, points: Vector[], x: number, y: number, radius: number): XY[] {
  const planes: Vector[] = [[0, 0, 1]];
  for (const other of points)
    if (other !== site) planes.push([site[0] - other[0], site[1] - other[1], site[2] - other[2]]);
  const vertices: Vector[] = [];
  for (const [i, plane] of planes.entries())
    for (const next of planes.slice(i + 1)) {
      const axis = cross(plane, next),
        length = hypot(...axis);
      if (length < 1e-9) continue;
      for (const sign of [1, -1]) {
        const corner = scale(axis, sign / length);
        if (
          planes.every((edge) => dot(edge, corner) >= -1e-8) &&
          !vertices.some((vertex) => dot(vertex, corner) > 1 - 1e-10)
        )
          vertices.push(corner);
      }
    }
  if (vertices.length < 3) return [];
  // Sort around the centroid in its tangent plane. Screen coordinates can fold a curved edge.
  const centre = vertices.reduce<Vector>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]);
  const right = cross(centre, vertices[0]!);
  const down = cross(centre, right);
  const angle = (point: Vector) => Math.atan2(dot(point, down), dot(point, right));
  vertices.sort((a, b) => angle(a) - angle(b));
  const line: XY[] = [];
  for (const [i, from] of vertices.entries()) {
    const to = vertices[(i + 1) % vertices.length]!;
    const arc = Math.acos(min(1, max(-1, dot(from, to))));
    const steps = max(1, Math.ceil(arc * Math.sqrt(radius / 2)));
    const amount = radius / sin(arc);
    for (let j = 0; j < steps; j++) {
      const phase = (arc * j) / steps,
        a = sin(arc - phase) * amount,
        b = sin(phase) * amount;
      line.push([x + a * from[0] + b * to[0], y + a * from[1] + b * to[1]]);
    }
  }
  return line;
}

function bracket(paint: Paint, x: number, y: number, radius: number, ink: string): void {
  const arm = max(5, min(22, round(radius * 0.34)));
  const width = radius > 28 ? 2 : 1.5;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const edgeX = round(x + a * radius),
        edgeY = round(y + b * radius);
      for (const shade of [true, false]) {
        const color = shade ? '#040b15dd' : ink,
          line = width + (shade ? 2 : 0);
        paint.line(edgeX + (a * line) / 2, edgeY, edgeX - a * arm, edgeY, color, line);
        paint.line(edgeX, edgeY, edgeX, edgeY - b * arm, color, line);
      }
    }
}

/** A still from the chart for the Council. The report draws just the proposal's pin and
 *  has no orbit, projection to landing sites, mission selection or vessel controls. */
export function targetPortrait(paint: Paint, state: ChartState, world: World, site: number, box: Bounds) {
  const angle = focusSite(world, site),
    point = world.regions[site]!;
  const x = round(box.x + box.w / 2),
    y = round(box.y + box.h / 2);
  const radius = round(world.ring ? min(box.w * 0.25, box.h * 0.35) : min(box.w * 0.39, box.h * 0.44));
  paint.planet(world, x, y, radius, angle.lon, angle.lat, state.time, site + 1, groundBits(state.theater, world.id));
  const [across, down] = project(point, angle);
  const left = round(x + radius * across),
    mid = round(y + radius * down);
  const half = radius < 90 ? 10 : 16;
  bracket(paint, left, mid, half + 5, GOLD);
  paint.rect(left - half, mid - half, half * 2, half * 2, '#071320f2');
  emblem(paint, standing(state.theater, world.id)?.regions[site] ?? null, left, mid, half * 1.7);
  if (radius >= 115) {
    const size = min(18, round(radius * 0.108));
    const wide = min(box.w - 18, paint.width(point.name, size) + 20);
    const start = max(box.x + 9, min(box.x + box.w - wide - 9, left - wide / 2));
    paint.rect(start, mid + 29, wide, size + 12, GOLD);
    paint.text(point.name, start + wide / 2, mid + 35 + size / 2, size, '#201b18', 'signal', 'center', wide - 14);
  }
}

function orbitLine(paint: Paint, x: number, y: number, planetX: number, planetY: number, ratio: number): void {
  const tilt = -0.14,
    deltaX = planetX - x,
    deltaY = planetY - y;
  // Find the semi-major axis of the tilted ellipse passing through this actual planet.
  const radius = hypot(deltaX * cos(tilt) + deltaY * sin(tilt), (deltaY * cos(tilt) - deltaX * sin(tilt)) / ratio);
  const steps = 2 * Math.ceil(Math.PI * Math.sqrt(radius * 0.72));
  let lastX = x + radius * cos(tilt),
    lastY = y + radius * sin(tilt);
  for (let i = 1; i <= steps; i++) {
    const angle = (TAU * i) / steps,
      horizontal = radius * cos(angle),
      vertical = radius * ratio * sin(angle);
    const nextX = x + horizontal * cos(tilt) - vertical * sin(tilt),
      nextY = y + vertical * cos(tilt) + horizontal * sin(tilt);
    paint.line(lastX, lastY, nextX, nextY, i % 2 ? '#b0cdf74a' : '#bfdaf588', 1.3);
    lastX = nextX;
    lastY = nextY;
  }
}

function drawSystem(paint: Paint, state: ChartState, box: Bounds): void {
  const { x, y, w, h } = box;
  const compact = w < 520 || h < 390;
  const worlds = state.data.worlds.filter((world) => world.system === state.system.id);
  const points: XY[] =
    h < 291
      ? [
          [0.33, 0.59],
          [0.5, 0.323],
          [0.676, 0.589],
          [0.853, 0.354],
        ]
      : [
          [0.33, 0.61],
          [0.5, 0.31],
          [0.676, 0.66],
          [0.853, 0.372],
        ];
  const focus = points[worlds.findIndex((body) => body.id === state.world.id)] ?? [0.5, 0.5];
  const offset = Math.max(0, state.zoom - 1);
  const originX = x + w * (0.5 - (focus[0] - 0.5) * offset) + state.panX;
  const originY = y + h * (0.5 - (focus[1] - 0.5) * offset) + state.panY;
  const nodes = points.map(([a, b]): XY => [
    round(originX + (a - 0.5) * w * state.zoom),
    round(originY + (b - 0.5) * h * state.zoom),
  ]);
  const starX = nodes[0]![0] - 0.19 * w * state.zoom,
    starY = nodes[0]![1] - 0.178 * h * state.zoom;
  for (const [nodeX, nodeY] of nodes)
    orbitLine(paint, starX, starY, nodeX, nodeY, min(0.64, max(0.22, (h / w) * 0.76)));
  const size = min(w * 0.095, h * 0.154) * state.zoom;
  const palette = state.system.palette,
    halo = ['#fc6b14', '#3899e4', '#f73b17'][palette] ?? '#fc6b14';
  paint.glow(starX, starY, size * 4.5, halo + '63');
  paint.glow(starX, starY, size * 2.2, halo + 'b3');
  for (const width of [2, 6, 12]) paint.line(starX - size * 3.4, starY, starX + size * 3.4, starY, halo + '12', width);
  paint.sun(starX, starY, size, palette, state.time);
  const font = compact ? 12 : min(24, max(15, w * 0.021));
  const spots = worlds.slice(0, nodes.length).map((world, i): Spot => {
    const globe = round(min(w * 0.067, h * 0.096) * ([0.68, 1.08, 0.81, 0.94][i] ?? 1) * state.zoom);
    return { world, known: standing(state.theater, world.id), x: nodes[i]![0], y: nodes[i]![1], globe, mini: false };
  });
  // An attack from another system comes in from the nearest side of this one, under the planets and their names.
  const edge = ({ x: planetX, y: planetY }: Spot): XY =>
    planetX > x + w / 2 ? [x + w + 8, planetY - h * 0.12] : [planetX + w * 0.05, y - 8];
  if (state.theater) assaults(paint, state.time, spots, edge);
  for (const [i, { world, known, x: planetX, y: planetY, globe: radius }] of spots.entries()) {
    const id = 'planet-' + world.id,
      selected = world.id === state.world.id,
      hover = id === state.hover;
    const lon = world.kind === 'raum' ? 0.06 * sin(state.time * 0.21) : 0.088 * state.time + i * 0.37;
    paint.planet(world, planetX, planetY, radius, lon, 0.1, state.time);
    if (selected || hover)
      bracket(paint, planetX, planetY, radius + (compact ? 5 : 9) + sin(state.time * 1.7), selected ? GOLD : HOVER);
    // A front's mark has the right of its planet.
    const side = known?.fights.length ? -1 : 1;
    if (world.id === state.at?.id)
      paint.image('icon-ship', planetX + side * radius, planetY - radius, 15, 15, '#93e7ea');
    const label = world.name.toUpperCase();
    const captionW = min(w * 0.28, paint.width(label, font, 'display') + 14);
    const captionH = font + (compact ? 5 : 8);
    const top = planetY + radius + (compact ? 7 : 12);
    paint.rect(planetX - captionW / 2, top, captionW, captionH, selected ? '#1e160ce8' : '#04101ce8');
    paint.text(
      label,
      planetX,
      top + captionH / 2,
      font,
      selected ? '#ffe2af' : '#d5e7ef',
      'display',
      'center',
      captionW - 7,
    );
    if (selected) paint.rect(planetX - captionW / 2, top + captionH - 2, captionW, 2, GOLD);
    if (!compact) {
      const status = allegiance(state, world);
      const backing = max(paint.width(status, 12, 'mono') + 12, known ? 84 : 0);
      const tint = known?.holder ? holderColor(known.holder) : '#ceddec';
      paint.rect(planetX - backing / 2, top + captionH, backing, known ? 28 : 19, '#04101cdb');
      paint.text(status, planetX, top + captionH + 9, 12, tint, 'mono', 'center');
      if (known)
        holdingsBar(paint, known, { x: planetX - backing / 2 + 5, y: top + captionH + 19, w: backing - 10, h: 5 });
    } else if (known) holdingsBar(paint, known, { x: planetX - 24, y: top + captionH + 2, w: 48, h: 4 });
    const half = max(18, captionW / 2, radius + 4);
    paint.hit(
      id,
      planetX - half,
      planetY - max(radius + 5, 19),
      half * 2,
      top + captionH + (compact ? 0 : 19) - planetY + max(radius + 5, 19),
    );
  }
  if (state.theater) warOver(paint, { layer: 'terrain', time: state.time }, spots, w * 0.5);
}

const overlaps = (a: Bounds, b: Bounds) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function drawSurface(paint: Paint, state: ChartState, box: Bounds): void {
  const { w, h } = box;
  const x = round(box.x + w * 0.5),
    y = round(box.y + h * 0.488);
  const radius = round(
    min(w * (state.world.ring ? 0.272 : 0.365), h * 0.36, max(30, h * 0.5 - (h < 390 ? 44 : 57))) * state.zoom,
  );
  const compact = w < 520 || h < 390;
  const sites = state.world.regions;
  // The Axis hangs beside the planet, over its shoulder.
  if (standing(state.theater, state.world.id)?.axis) {
    const size = min(w * 0.045, h * 0.075);
    axisOver(paint, box.x + w * 0.88, box.y + (compact ? 44 : 64) + size * 5, size, state.time, false);
  }
  paint.planet(
    state.world,
    x,
    y,
    radius,
    state.lon,
    state.lat,
    state.time,
    state.borders && sites.length ? state.site + 1 : 0,
    groundBits(state.theater, state.world.id),
  );
  const known = standing(state.theater, state.world.id);
  if (!sites.length) {
    const [deltaX, deltaY, depth] = project({ lon: 0, lat: 0.487 }, state);
    if (depth > 0.075) {
      const cityX = x + radius * deltaX,
        cityY = y + radius * deltaY;
      bracket(paint, cityX, cityY, compact ? 10 : 18, GOLD);
      paint.rect(cityX - 45, cityY + 23, 90, 24, '#06121ee0');
      paint.text('SOL COURT', cityX, cityY + 35, 15, GOLD, 'display', 'center');
    }
    return;
  }
  const points = sites.map((site) => project(site, state));
  for (const [i, point] of points.entries()) {
    const edges = cellPolygon(point, points, x, y, radius);
    if (edges.length >= 3) paint.polygon('site-' + i, edges);
  }
  const pins = points
    .map(([deltaX, deltaY, depth], i) => ({
      i,
      depth,
      pointX: round(x + radius * deltaX),
      pointY: round(y + radius * deltaY),
    }))
    .filter((pin) => pin.depth > 0.075)
    .sort((a, b) => Number(a.i === state.site) - Number(b.i === state.site) || a.depth - b.depth);
  const half = compact ? 12 : 15;
  // The nearest names are placed first, the selected one before them all. One with no room is left to its number.
  const names: Bounds[] = [];
  for (const pin of pins.toReversed()) {
    const { pointX: markX, pointY: markY, i } = pin,
      id = 'site-' + i,
      selected = i === state.site,
      hover = id === state.hover;
    if (compact && !selected) continue;
    const size = compact ? 12 : 14;
    const name = sites[i]!.name + mission(state, sites[i]!.id);
    const width = round(paint.width(name, size)) + 16,
      high = compact ? 22 : 26;
    const top = markY - high / 2;
    const place = [
      { x: markX + 25, y: top },
      { x: markX - 25 - width, y: top },
      { x: round(markX - width / 2), y: markY + 25 },
      { x: round(markX - width / 2), y: markY - 25 - high },
    ]
      .map((corner): Bounds => ({ ...corner, w: width, h: high }))
      .find(
        (plate) =>
          plate.x > box.x + 4 &&
          plate.x + width < box.x + w - 4 &&
          plate.y > box.y + (compact ? 44 : 64) &&
          plate.y + high < box.y + h - (compact ? 44 : 64) &&
          !names.some((other) => overlaps(plate, other)) &&
          !pins.some(
            (other) =>
              other !== pin &&
              overlaps(plate, { x: other.pointX - half, y: other.pointY - half, w: half * 2, h: half * 2 }),
          ),
      );
    if (!place) continue;
    names.push(place);
    paint.rect(place.x, place.y, width, high, selected ? GOLD : hover ? HOVER : '#071320e0');
    const ink = selected || hover ? '#201b18' : '#d5e7ef';
    paint.text(name, place.x + width / 2, place.y + high / 2, size, ink, 'signal', 'center');
    paint.hit(id, place.x, place.y, width, high);
  }
  for (const { pointX: markX, pointY: markY, i } of pins) {
    const id = 'site-' + i,
      selected = i === state.site,
      hover = id === state.hover;
    const holder = known?.regions[i],
      fight = known?.fights.find(({ front }) => front.region === sites[i]!.id);
    const color = selected ? GOLD : hover ? HOVER : holder ? holderColor(holder) : '#91a6bc';
    if (selected) bracket(paint, markX, markY, compact ? 18 : 22, GOLD);
    paint.rect(markX - half, markY - half, half * 2, half * 2, color);
    paint.rect(markX - half + 2, markY - half + 2, half * 2 - 4, half * 2 - 4, '#071320f2');
    // Whose it is, or its number where nobody's or where no war is told.
    if (holder) emblem(paint, holder, markX, markY, half * 1.5);
    else
      paint.text(
        String(i + 1).padStart(2, '0'),
        markX,
        markY,
        compact ? 12 : 14,
        selected ? '#fff9d8' : color,
        'mono',
        'center',
      );
    if (fight)
      clashMark(paint, fight.clash, clashColor(fight), markX - half, markY - half - 2, compact ? 7 : 9, state.time);
    paint.hit(id, markX - 18, markY - 18, 36, 36);
  }
}

/** The worker owns the scene, sky, clip, clock and event queue. */
export function drawOrbit(paint: Paint, state: ChartState, box: Bounds): void {
  if (state.level === 2) drawSystem(paint, state, box);
  if (state.level === 3) drawSurface(paint, state, box);
}
