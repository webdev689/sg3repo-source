import { flotillas, transferWave } from './conquestActivity.ts';
import { drawSignals, siteSignal } from './conquestSignal.ts';
import { halo, meridian } from './conquestLight.ts';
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
import { siteLabel, sitePreview, surfaceReport } from './conquestSurvey.ts';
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

function orbitLine(
  paint: Paint,
  x: number,
  y: number,
  planetX: number,
  planetY: number,
  field: Bounds,
  reveal: number,
  selected: boolean,
): void {
  // Solve in the same normalised coordinates as the body positions.
  // A fixed pixel tilt would bring neighbouring orbits together on wide screens.
  const slope = field.h > field.w * 1.16 ? 0.09 : 0.19;
  const ratio = field.h > field.w * 1.16 ? 0.41 : 0.81;
  const east = (planetX - x) / field.w,
    south = ((planetY - y) / field.h + east * slope) / ratio;
  const radius = hypot(east, south);
  const start = Math.atan2(south, east);
  const steps = Math.ceil(Math.PI * Math.sqrt(radius * max(field.w, field.h * ratio) * 0.72));
  // Trace out from the planet in both directions, retracting to the same
  // point if the commander interrupts the approach.
  const limit = steps * reveal;
  for (const direction of [-1, 1]) {
    let lastX = planetX,
      lastY = planetY;
    for (let i = 1; i <= Math.ceil(limit); i++) {
      const angle = start + (direction * Math.PI * min(i, limit)) / steps;
      const across = radius * cos(angle);
      const nextX = x + across * field.w;
      const nextY = y + (radius * ratio * sin(angle) - across * slope) * field.h;
      const tint = selected ? (i % 2 ? '#ffce705a' : '#ffda99bc') : i % 2 ? '#bad9f122' : '#d7ebff70';
      paint.line(lastX, lastY, nextX, nextY, tint, selected ? 1.52 : 1.1);
      lastX = nextX;
      lastY = nextY;
    }
  }
}

function systemLayout(state: ChartState, box: Bounds) {
  const { x, y, w, h } = box;
  const worlds = state.data.worlds.filter((world) => world.system === state.system.id);
  // The systems have at most four bodies. Use the whole field, leaving the
  // title, course and free-standing readout out of their orbital tracks.
  const points: XY[] =
    h > w * 1.16
      ? [
          [0.26, 0.28],
          [0.64, 0.237],
          [0.364, 0.665],
          [0.764, 0.722],
        ]
      : [
          [0.306, 0.5],
          [0.526, 0.281],
          [0.65, 0.53],
          [0.86, 0.334],
        ];
  const focus = points[worlds.findIndex((body) => body.id === state.zoomTarget)] ??
    points[worlds.findIndex((body) => body.id === state.world.id)] ?? [0.5, 0.5];
  const offset = Math.max(0, state.zoom - 1);
  const originX = x + w * (0.5 - (focus[0] - 0.5) * offset) + state.panX;
  const originY = y + h * (0.5 - (focus[1] - 0.5) * offset) + state.panY;
  const bodies = worlds.slice(0, points.length).map((world, i) => {
    const [a, b] = points[i]!;
    return {
      world,
      x: round(originX + (a - 0.5) * w * state.zoom),
      y: round(originY + (b - 0.5) * h * state.zoom),
      globe: round(min(w * 0.067, h * 0.096) * ([0.68, 1.08, 0.81, 0.94][i] ?? 1) * state.zoom),
    };
  });
  const starX = originX - (h > w * 1.16 ? 0.395 : 0.36) * w * state.zoom,
    starY = originY - (h > w * 1.16 ? 0.11 : 0.125) * h * state.zoom;
  return { starX, starY, bodies };
}

function bounds(x: number, y: number, radius: number): Bounds {
  return { x: x - radius, y: y - radius, w: radius * 2, h: radius * 2 };
}

function surfaceLayout(state: ChartState, box: Bounds) {
  const { w, h } = box;
  const x = round(box.x + w * (w > h * 1.32 ? 0.541 : 0.5)),
    y = round(box.y + h * (w > h * 1.32 ? 0.461 : 0.488));
  const radius = round(
    min(w * (state.world.ring ? 0.272 : 0.393), h * 0.385, max(30, h * 0.5 - (h < 390 ? 56 : 70))) * state.zoom,
  );
  return { x, y, radius };
}

/** The disc the camera follows, before clipping. A ring or reticle never changes its size. */
export function orbitAnchor(state: ChartState, box: Bounds, world: World): Bounds | undefined {
  if (state.level === 2) {
    const body = systemLayout(state, box).bodies.find((item) => item.world.id === world.id);
    if (body) return bounds(body.x, body.y, body.globe);
  } else if (state.level === 3 && state.world.id === world.id) {
    const { x, y, radius } = surfaceLayout(state, box);
    return bounds(x, y, radius);
  }
  return undefined;
}

function drawSystem(paint: Paint, state: ChartState, box: Bounds) {
  const { x, y, w, h } = box;
  const compact = w < 640 || h < 460;
  const { starX, starY, bodies } = systemLayout(state, box);
  const reveal = paint.reveal?.() ?? 1;
  if (!state.cinematic)
    for (const body of bodies) orbitLine(paint, starX, starY, body.x, body.y, box, reveal, body.world === state.world);
  const size = min(w * 0.095, h * 0.154) * state.zoom;
  const palette = state.system.palette,
    light = ['#fc6b14', '#3899e4', '#f73b17'][palette] ?? '#fc6b14';
  paint.glow(starX, starY, size * 4.5, light + '63');
  paint.glow(starX, starY, size * 2.2, light + 'b3');
  for (const width of [2, 6, 12]) paint.line(starX - size * 3.4, starY, starX + size * 3.4, starY, light + '12', width);
  paint.sun(starX, starY, size, palette, state.time);
  if (!state.cinematic) paint.reserve?.(bounds(starX, starY, size));
  const font = compact ? 13 : min(22, max(15, w * 0.016));
  let anchor: Bounds | undefined;
  let ship: Bounds | undefined;
  const spots = bodies.map((body): Spot => ({
    ...body,
    globe: paint.disc?.(body.world, body.globe) ?? body.globe,
    known: standing(state.theater, body.world.id),
    mini: false,
  }));
  // An attack from another system comes in from the nearest side of this one, under the planets and their names.
  const edge = ({ x: planetX, y: planetY }: Spot): XY =>
    planetX > x + w / 2 ? [x + w + 8, planetY - h * 0.12] : [planetX + w * 0.05, y - 8];
  if (state.theater && !state.cinematic) {
    assaults(paint, state.time, spots, edge);
    flotillas(paint, state, spots, edge, []);
  }
  for (const [i, { world, known, x: planetX, y: planetY, globe: radius }] of spots.entries()) {
    const id = 'planet-' + world.id,
      selected = world.id === state.world.id,
      hover = id === state.hover;
    const lon = world.kind === 'raum' ? 0.06 * sin(state.time * 0.21) : 0.088 * state.time + i * 0.37;
    transferWave(paint, state, spots[i]!);
    paint.planet(world, planetX, planetY, radius, lon, 0.1, state.time);
    drawSignals(paint, state, world, planetX, planetY, radius);
    if (selected) anchor = bounds(planetX, planetY, radius);
    if (state.cinematic) continue;
    const rim = radius * (world.ring ? 1.14 : 1) + (compact ? 6 : 10);
    if (selected || hover) {
      const offsetAngle = state.time * 0.075;
      for (let tick = 0; tick < 3; tick++) {
        const angle = offsetAngle + (tick * TAU) / 3;
        halo(paint, planetX, planetY, rim, rim, selected ? GOLD : HOVER, angle, angle + 1.65, selected ? 2.4 : 1.2);
      }
      halo(paint, planetX, planetY, rim + 5, rim + 5, selected ? '#ffd28961' : '#bfebff72');
    }
    // A front's mark has the right of its planet.
    const side = known?.fights.length ? -1 : 1;
    if (world.id === state.at?.id) {
      const berth = max(radius, (rim + 15) * Math.SQRT1_2);
      const left = planetX + side * berth,
        top = planetY - berth;
      ship = bounds(left, top, 7.5);
      paint.reserve?.(ship);
      paint.image('icon-ship', left, top, 15, 15, '#93e7ea');
    }
    const label = world.name.toUpperCase();
    const captionW = min(w * 0.28, paint.width(label, font, 'display') + 14);
    const captionH = font + (compact ? 5 : 8);
    // Reserve the reticle on every world. The caption stays still when the cursor passes over it.
    const top = planetY + round(rim) + 6;
    // The next orbit sometimes runs behind the caption. Dampen it locally
    // without cutting gaps into a moving trajectory.
    const shade = max(20, captionW * 0.45);
    for (const side of [-1, 1]) paint.glow(planetX + side * shade * 0.43, top + captionH * 0.69, shade, '#020812ec');
    paint.text(label, planetX + 1, top + captionH / 2 + 1, font, '#030b12', 'display', 'center', captionW - 7);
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

    let span = max(captionW, known ? 48 : 0);
    if (!compact) {
      const status = allegiance(state, world);
      const backing = max(paint.width(status, 12, 'mono') + 12, known ? 84 : 0);
      span = max(span, backing);
      const tint = known?.holder ? holderColor(known.holder) : '#ceddec';
      paint.text(status, planetX, top + captionH + 10, 12, '#02040d', 'mono', 'center');
      paint.text(status, planetX, top + captionH + 9, 12, tint, 'mono', 'center');
      if (known)
        holdingsBar(paint, known, { x: planetX - backing / 2 + 5, y: top + captionH + 19, w: backing - 10, h: 5 });
    } else if (known) holdingsBar(paint, known, { x: planetX - 24, y: top + captionH + 2, w: 48, h: 4 });
    const half = max(19, round(rim) + 4);
    paint.hit(id, planetX - half, planetY - half, 2 * half, 2 * half);
    if (world.ring) paint.hit(id, planetX - radius * 1.82, planetY - radius, radius * 3.64, radius * 2);
    const rows = compact ? (known ? 6 : 0) : known ? 24 : 17;
    paint.hit(id, planetX - span / 2, top - 2, span, captionH + rows + 4);
  }
  if (state.theater && !state.cinematic) {
    const marks = spots.map((spot) => ({ ...spot, globe: spot.globe + (compact ? 7 : 8) }));
    warOver(paint, { layer: 'terrain', time: state.time }, marks, w * 0.5);
  }
  if (ship) paint.hit('position', ship.x, ship.y, ship.w, ship.h);
  return anchor;
}

function drawSurface(paint: Paint, state: ChartState, box: Bounds) {
  const { w, h } = box;
  const { x, y, radius } = surfaceLayout(state, box);
  const compact = w < 520 || h < 390;
  const sites = state.world.regions;
  const anchor = bounds(x, y, radius);
  const reveal = paint.reveal?.() ?? 1;
  const known = standing(state.theater, state.world.id);
  if (!state.cinematic) meridian(paint, x, y, radius, state.time);
  // The Axis hangs beside the planet, over its shoulder.
  if (!state.cinematic && known?.axis) {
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
    !state.cinematic && state.borders && sites.length ? state.site + 1 : 0,
    surfaceReport(state),
    true,
  );
  if (state.cinematic || reveal <= 0.04) return anchor;
  drawSignals(paint, state, state.world, x, y, radius);
  if (!sites.length) {
    const [deltaX, deltaY, depth] = project({ lon: 0, lat: 0.487 }, state);
    if (depth > 0.075) {
      const cityX = x + radius * deltaX,
        cityY = y + radius * deltaY;
      bracket(paint, cityX, cityY, compact ? 10 : 18, GOLD);
      paint.rect(cityX - 45, cityY + 23, 90, 24, '#06121ee0');
      paint.text('SOL COURT', cityX, cityY + 35, 15, GOLD, 'display', 'center');
    }
    return anchor;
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
  const half = (compact ? 12 : 15) * (0.52 + 0.48 * reveal);
  // The HUD is painted last. Keep names out of its landscape readout and the lower site picker.
  const landscape = box.y === 0 && !state.details && !state.modal;
  const left = box.x + (landscape ? min(w * 0.29 + 18, 362) : 5);
  const right = box.x + w - 5;
  const horizon = !landscape && box.y > 0 && w >= 350 && anchor.y > 205 && !state.details && !state.modal;
  const above = horizon ? max(185, box.y + 45) : box.y + (compact ? 45 : 65);
  const below = box.y + h - (compact ? 45 : 65);
  const obstacles = pins.map(({ pointX, pointY, i }) => {
    const badge = known?.fights.some(({ front }) => front.region === sites[i]!.id);
    const pad = i === state.site ? half + 8 : 20;
    const reach = badge ? half + 13 : pad;
    return { x: pointX - reach, y: pointY - reach, w: reach + pad, h: reach + pad };
  });
  if (known?.axis) {
    const size = min(w * 0.045, h * 0.075);
    obstacles.push(bounds(box.x + w * 0.88, box.y + (compact ? 44 : 64) + size * 5, size * 1.3));
  }
  if (landscape) {
    const picker = min(w, max(224, min(w * 0.245 + 6, 368)));
    const height = w < 660 || h < 400 ? 89 : 113;
    obstacles.push({ x: box.x + (w - picker) / 2, y: box.y + h - height, w: picker, h: height });
  }
  // Place the selected name first. Keep each label clear of other pins' full touch boxes and war marks.
  const available = { x: left, y: above, w: right - left, h: below - above };
  for (const pin of pins.toReversed()) {
    const { pointX: markX, pointY: markY, i } = pin,
      id = 'site-' + i,
      selected = i === state.site,
      hover = id === state.hover;
    if (compact && !selected && !hover) continue;
    if (markX < box.x || markX >= box.x + w || markY < box.y || markY >= box.y + h) continue;
    const name = sites[i]!.name + mission(state, sites[i]!.id);
    const detail = selected && !state.modal && !state.details ? sitePreview(state) : [];
    const place = siteLabel(paint, name, detail, markX, markY, available, obstacles, selected, hover, compact);
    if (place) paint.hit(id, place.x, place.y, place.w, place.h);
  }
  for (const { pointX: markX, pointY: markY, i } of pins) {
    const id = 'site-' + i,
      selected = i === state.site,
      hover = id === state.hover;
    const holder = known?.regions[i],
      fight = known?.fights.find(({ front }) => front.region === sites[i]!.id);
    const color = selected ? GOLD : hover ? HOVER : holder ? holderColor(holder) : '#91a6bc';
    if (selected) {
      for (let slot = 0; slot < 3; slot++) {
        const turn = state.time * 0.14 + (slot * TAU) / 3;
        halo(paint, markX, markY, half + 5, half + 5, GOLD, turn, turn + 1.59, 2);
      }
    }
    for (let slot = 0; slot < 6; slot++) {
      const angle = (slot * TAU) / 6;
      const rim = (offset: number): XY => [markX + sin(angle + offset) * half, markY + cos(angle + offset) * half];
      paint.triangle([markX, markY], rim(0), rim(TAU / 6), '#071320f2');
      paint.line(...rim(0), ...rim(TAU / 6), color, 1.6);
    }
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
    siteSignal(paint, state, sites[i]!.id, markX, markY);
    paint.hit(id, markX - 18, markY - 18, 36, 36);
  }
  return anchor;
}

/** The worker owns the scene, sky, clip, clock and event queue. */
export function drawOrbit(paint: Paint, state: ChartState, box: Bounds) {
  return state.level === 2 ? drawSystem(paint, state, box) : drawSurface(paint, state, box);
}
