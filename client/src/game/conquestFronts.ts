// The war's marks on the galaxy map: a front by its kind, the line an attack comes along, the Axis over its planet, and
// whose a region is. Each kind has a shape of its own and each holder an emblem, so no mark is told by its color alone.
import { type Fleets, onStation } from '../../../shared/war/fleet.ts';
import type { Holder } from '../../../shared/war/galaxy.ts';
import { FACTIONS } from '../../../shared/war/war.ts';
import { fleetIcon } from './chartHulls.ts';
import type { Bounds, ChartState, Paint, World, XY } from './conquestTypes.ts';
import type { Clash, Fight, Standing } from './conquestWar.ts';
import { holderColor } from './frontWords.ts';

const { PI, cos, hypot, max, min, round, sin } = Math;
const clamp = (value: number, low: number, high: number) => max(low, min(high, value));
export const alpha = (color: string, opacity: number) =>
  color.slice(0, 7) +
  round(clamp(opacity, 0, 1) * 255)
    .toString(16)
    .padStart(2, '0');
/** All four factions may fight there. */
const ANYONE = '#79ead6';
const NEUTRAL = '#8297a8';
const HOLLOW = '#5b7085';
const DEEP = '#070d18';

/** Whose attack it is, by color. */
export const clashColor = ({ front }: Fight): string =>
  front.attacker === null ? ANYONE : holderColor(front.attacker);

/** Whose it is: a faction's emblem, the Lattice's claw, or an empty square for nobody's. */
export function emblem(paint: Paint, holder: Holder, x: number, y: number, size: number) {
  if (holder === 'Lattice') paint.image('icon-hazard', x, y, size, size, holderColor(holder));
  else if (holder) paint.image('faction' + FACTIONS.indexOf(holder), x, y, size, size);
  else {
    const half = size * 0.27;
    for (const [a, b, i, j] of [
      [-1, -1, 1, -1],
      [1, -1, 1, 1],
      [1, 1, -1, 1],
      [-1, 1, -1, -1],
    ] as const)
      paint.line(x + a * half, y + b * half, x + i * half, y + j * half, NEUTRAL, 1.3);
  }
}

/** The outline of each kind of front: a diamond where factions fight, a wedge where the Lattice comes down on a region,
 *  a hexagon where one is taken back. */
const outlines: Readonly<Record<Clash, readonly XY[]>> = {
  contest: [0, 1, 2, 3].map((i): XY => [sin((i * PI) / 2), -cos((i * PI) / 2)]),
  incursion: [
    [-1.06, -0.72],
    [1.06, -0.72],
    [0, 1.12],
  ],
  axis: [
    [-1.06, -0.72],
    [1.06, -0.72],
    [0, 1.12],
  ],
  reclaim: [0, 1, 2, 3, 4, 5].map((i): XY => [sin((i * PI) / 3) * 0.98, -cos((i * PI) / 3) * 0.98]),
};
function outline(paint: Paint, clash: Clash, x: number, y: number, size: number, color: string, width: number) {
  const points = outlines[clash];
  points.forEach(([a, b], i) => {
    const [h, k] = points[(i + 1) % points.length]!;
    paint.line(x + a * size, y + b * size, x + h * size, y + k * size, color, width);
  });
}

/** A front's mark, which beats while it is fought over. Nothing beats on a map key. */
export function clashMark(
  paint: Paint,
  clash: Clash,
  color: string,
  x: number,
  y: number,
  size: number,
  time: number | null,
) {
  if (time !== null) {
    const phase = (time * 0.72 + x * 0.013) % 1;
    paint.glow(x, y, size * 2.9, alpha(color, 0.4 + 0.16 * sin(time * 4.5)));
    outline(paint, clash, x, y, size * (1.05 + phase * 1.15), alpha(color, 0.8 * (1 - phase) ** 1.6), 1.5);
  }
  const points = outlines[clash];
  points.forEach(([a, b], i) => {
    const [h, k] = points[(i + 1) % points.length]!;
    paint.triangle([x, y], [x + a * size, y + b * size], [x + h * size, y + k * size], DEEP);
  });
  outline(paint, clash, x, y, size, color, size > 9 ? 1.9 : 1.5);
  if (clash === 'reclaim') paint.image('icon-forward', x, y, size * 1.05, size * 1.05, color, -PI / 2);
  else if (clash === 'contest') paint.image('icon-war', x, y, size * 1.05, size * 1.05, color);
  else paint.image('icon-hazard', x, y - size * 0.18, size * 0.98, size * 0.98, color);
}

/** Part of a flat ring seen at a slant. */
function loop(
  paint: Paint,
  [x, y]: XY,
  radius: number,
  slant: number,
  from: number,
  span: number,
  color: string,
  width = 1,
) {
  const steps = max(3, round((span / (2 * PI)) * 36));
  for (let i = 0; i < steps; i++) {
    const [a, b] = [from + (span * i) / steps, from + (span * (i + 1)) / steps];
    paint.line(
      x + radius * cos(a),
      y + radius * slant * sin(a),
      x + radius * cos(b),
      y + radius * slant * sin(b),
      color,
      width,
    );
  }
}

/** The Axis over the planet at `x`, `y`: a needle of crystal hung over it on a light, broken rings about it, and what
 *  it sends down going out over the ground, where there is any under it. */
export function axisOver(paint: Paint, x: number, y: number, size: number, time: number, ground = true) {
  const red = holderColor('Lattice');
  paint.glow(x, y, size * 5.2, alpha(red, 0.34 + 0.12 * sin(time * 2.4)));
  for (let i = 0; ground && i < 3; i++) {
    const phase = (time * 0.3 + i / 3) % 1;
    loop(paint, [x, y], size * (0.9 + phase * 3.3), 0.46, 0, 2 * PI, alpha(red, 0.85 * (1 - phase) ** 1.5), 2);
  }
  const light = y - size * 2.35,
    crown = light - size * 2.05,
    root = y - size * 0.75,
    broad = size * 0.56;
  // What comes down from it.
  if (ground)
    paint.triangle([x, light], [x - size * 0.95, y], [x + size * 0.95, y], '#ffe2a6b0', alpha(red, 0), alpha(red, 0));
  paint.glow(x, light, size * 2.7, '#ff5a3a85');
  for (const [radius, turn, tilt] of [
    [1.28, 0.55, 0.32],
    [1.72, -0.38, 0.24],
  ] as const)
    for (let i = 0; i < 3; i++)
      loop(paint, [x, light], size * radius, tilt, time * turn + (i * 2 * PI) / 3, 1.45, '#ffb58ed0', 1.4);
  // Blades folded round the light, then the needle itself, lit down one side.
  for (const side of [-1, 1]) {
    const tip: XY = [x + side * size * 0.92, light - size * 0.78];
    paint.triangle(tip, [x + side * broad * 0.5, light + size * 0.12], [x, light - size * 0.5], '#8c2135', '#2b0f1f');
    paint.line(tip[0], tip[1], x + side * broad * 0.5, light + size * 0.12, '#ff7b93', 1);
  }
  paint.triangle([x, crown], [x - broad, light], [x, root], '#651a2d', '#8c2135', '#1d0a17');
  paint.triangle([x, crown], [x + broad, light], [x, root], '#1d0a17', '#431526', '#12070f');
  paint.line(x, crown, x - broad, light, '#ff9db0', 1.2);
  paint.line(x - broad, light, x, root, '#ff5f9a', 1.2);
  paint.line(x, crown, x, root, '#ffe2a6', 1.1);
  paint.glow(x, light, size * (0.95 + 0.14 * sin(time * 5)), '#ffe9bdf0');
  paint.circle(x, light, max(1.2, size * 0.17), '#fff6e0');
}

/** An attack on its way from one planet to another: chevrons for a faction's, a crawl of spores for the Lattice's. */
export function assault(
  paint: Paint,
  from: XY,
  to: XY,
  attacker: Holder,
  time: number,
  gap: number,
  obstacles?: Bounds[],
  pressure = 0,
) {
  const across = to[0] - from[0],
    down = to[1] - from[1],
    length = hypot(across, down);
  if (length < gap * 2.2) return;
  const color = attacker === null ? ANYONE : holderColor(attacker);
  const bend = min(length * 0.16, 30),
    ends = 1 - gap / length,
    starts = (gap * 0.6) / length;
  const point = (t: number): XY => [
    from[0] + across * t - (down / length) * 4 * bend * t * (1 - t) * 0.3,
    from[1] + down * t - 4 * bend * t * (1 - t),
  ];
  const steps = clamp(round(length / 9), 6, 48);
  for (let i = 0; i < steps; i++) {
    const [a, b] = [0, 1].map((next) => point(starts + ((ends - starts) * (i + next)) / steps)) as [XY, XY];
    // Reserve the entire path. Animated chevrons must not move labels as they pass.
    obstacles?.push({
      x: min(a[0], b[0]) - 3,
      y: min(a[1], b[1]) - 3,
      w: Math.abs(a[0] - b[0]) + 6,
      h: Math.abs(a[1] - b[1]) + 6,
    });
    paint.line(...a, ...b, alpha(DEEP, 0.75), 5);
    const strength = clamp(pressure * steps - i, 0, 1);
    paint.line(...a, ...b, alpha(color, 0.26 + strength * 0.51), 1.5 + strength * 0.8);
  }
  if (pressure > 0) {
    const [tipX, tipY] = point(starts + (ends - starts) * clamp(pressure, 0, 1));
    paint.glow(tipX, tipY, 7 + sin(time * 2) * 1.5, alpha(color, 0.83));
    paint.circle(tipX, tipY, 1.65, '#efffff');
  }
  const marks = max(2, round(length / 19));
  for (let i = 0; i < marks; i++) {
    const t = starts + ((ends - starts) * ((i + time * 0.8) % marks)) / marks,
      fade = clamp((t - starts) * 9, 0, 1);
    const [x, y] = point(t),
      [aheadX, aheadY] = point(min(1, t + 0.02));
    if (attacker === 'Lattice') {
      const sway = 2.2 * sin(time * 3 + i * 2.1);
      paint.circle(x - (down / length) * sway, y + (across / length) * sway, 2.1, alpha(color, fade));
      continue;
    }
    const step = hypot(aheadX - x, aheadY - y) || 1,
      [a, b] = [((aheadX - x) / step) * 4.4, ((aheadY - y) / step) * 4.4];
    for (const side of [-1, 1])
      paint.line(x + a, y + b, x - a * 0.4 - side * b, y - b * 0.4 + side * a, alpha(color, fade), 1.9);
  }
}

/** A planet's regions, one block each in whoever's colors has it, with a notch where more than half begins. */
export function holdingsBar(
  paint: Paint,
  { regions, shares }: Standing,
  { x, y, w, h }: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
) {
  const cells = shares.flatMap(([holder, count]) => Array.from({ length: count }, () => holder)),
    gap = w > 120 ? 4 : 2,
    span = (w + gap) / cells.length;
  cells.forEach((holder, i) => {
    const left = round(x + i * span),
      wide = round(x + (i + 1) * span) - gap - left;
    if (holder === null) {
      paint.gradient(left, y, wide, h, '#17232f', '#1d2c3a');
      paint.rect(left, y + h - 1, wide, 1, HOLLOW);
      return;
    }
    const color = holderColor(holder);
    paint.gradient(left, y, wide, h, color, alpha(color, 0.62));
    paint.rect(left, y, wide, 1, '#ffffff66');
    // The Lattice's are barred across.
    if (holder === 'Lattice')
      for (let bar = 2; bar < wide - 1; bar += 4) paint.rect(left + bar, y, 1.5, h, '#2b0814c0');
  });
  const most = Math.floor(regions.length / 2) + 1,
    notch = round(x + most * span - gap / 2);
  paint.rect(notch - 1, y - 2, 2, h + 4, '#f5f4e9');
}

/** A stretch of a planet's plate, up to `until` of the way across, in the colors of whoever holds that much of it. */
export interface Part {
  readonly until: number;
  readonly inner: string;
  readonly outer: string;
  readonly solid: boolean;
}
/** How a planet's plate is split on a layer: Control by who holds how much of it, solid where that is control, and
 *  Lattice by how much the Lattice has. Undefined on the layer of fronts, which leaves the land its own color. */
export function plateParts(layer: ChartState['layer'], known: Standing, light: number): readonly Part[] | undefined {
  if (layer === 'terrain') return undefined;
  const all = known.regions.length,
    lost = known.regions.filter((holder) => holder === 'Lattice').length;
  const shares: readonly (readonly [Holder, number])[] =
    layer === 'power'
      ? known.shares
      : [
          ['Lattice', lost],
          [null, all - lost],
        ];
  let past = 0;
  return shares
    .filter(([, count]) => count)
    .map(([holder, count]) => {
      const color = holder === null ? '#2c4156' : holderColor(holder),
        solid = holder !== null && (layer === 'lattice' || holder === known.holder);
      const [inner, outer] = holder === null ? [0.5, 0.36] : solid ? [0.72, 0.4] : [0.4, 0.2];
      past += count;
      return { until: past / all, inner: alpha(color, inner * light), outer: alpha(color, outer * light), solid };
    });
}

/** A planet where the galaxy or a sector has drawn it. */
export interface Spot {
  readonly world: World;
  readonly known: Standing | undefined;
  readonly x: number;
  readonly y: number;
  readonly globe: number;
  /** Only a point of light, with no globe drawn. */
  readonly mini: boolean;
}
/** Whose emblem a planet wears on a layer, undefined for none. */
export function crest(layer: ChartState['layer'], known: Standing | undefined): Holder | undefined {
  if (!known || layer === 'terrain') return undefined;
  if (layer === 'power') return known.holder ?? undefined;
  return known.regions.includes('Lattice') ? 'Lattice' : undefined;
}
/** The planet's own point of light gives way to a mark of the war's. */
export const covered = (layer: ChartState['layer'], { mini, known }: Spot): boolean =>
  mini && (crest(layer, known) !== undefined || !!known?.fights.length);

function crestOn(paint: Paint, layer: ChartState['layer'], spot: Spot, reach: number) {
  const holder = crest(layer, spot.known);
  if (holder === undefined) return;
  const { mini, globe, known, world } = spot,
    size = mini ? clamp(reach * 0.062, 11, 19) : clamp(globe * 0.95, 13, 20);
  const [x, y] = mini
    ? [spot.x, spot.y]
    : [spot.x - globe * (world.ring ? 1.75 : 1) - size * 0.85, spot.y - globe * 0.2];
  const color = holderColor(holder);
  paint.circle(x, y, size * 0.74, alpha(DEEP, 0.92));
  loop(paint, [x, y], size * 0.76, 1, 0, 2 * PI, alpha(color, 0.75), 1.2);
  // One that is wholly theirs is ringed twice, with a spur at each corner.
  const whole = layer === 'power' ? known!.state === 'Dominated' : known!.shares.length === 1;
  if (whole) {
    loop(paint, [x, y], size * 0.99, 1, 0, 2 * PI, color, 1.5);
    for (let i = 0; i < 4; i++) {
      const [a, b] = [sin((i * PI) / 2 + PI / 4), cos((i * PI) / 2 + PI / 4)];
      paint.line(x + a * size, y + b * size, x + a * size * 1.36, y + b * size * 1.36, color, 2);
    }
  }
  emblem(paint, holder, x, y, size);
}

/** The war over a map of planets: whose each is, each attack on its way, each front, and last the Axis over them all.
 *  An attack from a planet out of sight comes in from `edge`. */
export function assaults(
  paint: Paint,
  time: number,
  spots: readonly Spot[],
  edge?: (spot: Spot, source: string) => XY | undefined,
  obstacles?: Bounds[],
) {
  for (const spot of spots)
    for (const { front, source } of spot.known?.fights ?? []) {
      if (!source) continue;
      const other = spots.find(({ world }) => world.id === source),
        from: XY | undefined = other ? [other.x, other.y] : edge?.(spot, source);
      if (from)
        assault(
          paint,
          from,
          [spot.x, spot.y],
          front.attacker,
          time,
          spot.mini ? 13 : spot.globe * 1.5 + 5,
          obstacles,
          front.bar,
        );
    }
}
const stationed = (fleets: Fleets, world: string) => FACTIONS.filter((faction) => onStation(fleets[faction], world));

/** A ship in transit has left the last world reached. Only fleets on station mark the planet. */
export function localFleet({ theater, world }: ChartState) {
  if (!theater?.war.fleets) return;
  const forces = stationed(theater.war.fleets, world.id);
  const faction = forces.find((who) => who === theater.pledge) ?? forces[0];
  return faction ? { id: 'fleet-here-' + world.id + '-' + faction, faction, forces } : undefined;
}

type Plot = { box: Bounds; obstacles: Bounds[] };

// A fleet sits near the world it belongs to. Try the full set of crests
// first, then a ship alone if the overview is too crowded for the names.
// The Fleets instrument always lists every force and its location.
function squadron(paint: Paint, fleets: Fleets, { x, y, globe, mini, world }: Spot, plot?: Plot) {
  const forces = stationed(fleets, world.id).flatMap((who) => {
    const icon = fleetIcon(fleets[who]);
    return icon ? [{ who, icon }] : [];
  });
  if (!forces.length) return;
  const size = mini ? 11 : 15;
  const span = (mini ? 0 : globe) + size;
  for (const count of [forces.length, 0]) {
    const w = (count + 1.4) * size,
      h = size * 1.36;
    for (const [across, down] of fleetOffsets) {
      const left = x + across * span - (across < 0 ? count * size : 0);
      const top = y + down * span;
      const a = left - size * 0.7,
        b = top - h / 2;
      if (plot) {
        const { box, obstacles } = plot;
        if (a < box.x || a + w > box.x + box.w || b < box.y + 40 || b + h > box.y + box.h - 40) continue;
        if (
          obstacles.some(
            (item) => a < item.x + item.w + 2 && a + w + 2 > item.x && b < item.y + item.h + 2 && b + h + 2 > item.y,
          )
        )
          continue;
        obstacles.push({ x: a, y: b, w, h });
      }
      paint.line(
        x + across * span * 0.48,
        y + down * span * 0.48,
        left + (across < 0 ? count * size : 0),
        top,
        '#c9dbea99',
        1.5,
      );
      paint.rect(a, b, w, h, DEEP + 'e0');
      const icon = forces.length === 1 ? forces[0]!.icon : 'icon-ship';
      paint.image(icon, left, top, size, size, '#e4e7e8');
      if (count) forces.forEach(({ who }, i) => emblem(paint, who, left + (i + 1) * size, top, size));
      return;
    }
  }
}
const fleetOffsets: readonly XY[] = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
  [-2, 0],
  [2, 0],
  [-1, -2],
  [1, -2],
  [-1, 2],
  [1, 2],
];

/** Whose each planet is, the fronts it has, and the Axis over its own. */
export function warOver(
  paint: Paint,
  { layer, time, theater }: Pick<ChartState, 'layer' | 'time' | 'theater'>,
  spots: readonly Spot[],
  reach: number,
  plot?: Plot,
) {
  for (const spot of spots) crestOn(paint, layer, spot, reach);
  for (const spot of spots) {
    const { x, y, globe, mini, known } = spot,
      marks = (known?.fights ?? []).filter(({ clash }) => clash !== 'axis'),
      size = clamp(reach * 0.03, 6.5, mini ? 10 : 13);
    const beside = !mini || known?.axis || crest(layer, known) !== undefined;
    marks.forEach((fight, i) => {
      const left = beside ? x + (mini ? size * 1.5 : globe + size * 0.75) + i * size * 2.2 : x + i * size * 2.2;
      const top = beside ? y - (mini ? size * 1.25 : globe * 0.85) : y;
      plot?.obstacles.push({ x: left - size, y: top - size, w: 2 * size, h: 2 * size });
      clashMark(paint, fight.clash, clashColor(fight), left, top, size, time);
    });
  }
  if (theater?.war.fleets) for (const spot of spots) squadron(paint, theater.war.fleets, spot, plot);
  for (const { known, x, y, globe, mini } of spots)
    if (known?.axis) axisOver(paint, x, y, mini ? clamp(reach * 0.043, 6, 15) : min(globe * 0.95, reach * 0.07), time);
}
