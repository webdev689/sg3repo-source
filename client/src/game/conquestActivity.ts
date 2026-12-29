// Report-driven activity. No ownership, attack or fleet is inferred from art or a local timer.
import { FACTIONS } from '../../../shared/war/war.ts';
import { holderColor } from './frontWords.ts';
import { alpha, type Spot } from './conquestFronts.ts';
import { standing, type Theater } from './conquestWar.ts';
import { halo } from './conquestLight.ts';
import type { Bounds, ChartState, Paint, XY } from './conquestTypes.ts';
import type { Atmosphere } from './conquestFlight.ts';
import { PLANETS } from '../../../shared/war/galaxy.ts';

const { sin, cos, min, max, PI, hypot } = Math;
const clamp = (value: number) => max(0, min(1, value));
export interface Transfer {
  world: string;
  ink: string;
  time: number;
}

/** Compare successive reports only. A reconnect or an older snapshot isn't a conquest. */
export function transfers(
  before: Theater | null | undefined,
  after: Theater | null,
  time: number,
  pending: readonly Transfer[] = [],
): Transfer[] {
  if (!before || !after || after.war.hour < before.war.hour) return [];
  const live = pending.filter((pulse) => time >= pulse.time && time - pulse.time < 2);
  if (before.war.held === after.war.held) return live;
  for (const id of PLANETS.keys()) {
    const a = standing(before, id),
      b = standing(after, id);
    if (!a || !b) continue;
    const index = b.regions.findIndex((holder, i) => a.regions[i] !== holder);
    if (index < 0) continue;
    const ink = holderColor(a.holder !== b.holder ? b.holder : b.regions[index]!);
    const prior = live.findIndex((pulse) => pulse.world === id);
    if (prior !== -1) live.splice(prior, 1);
    live.push({ world: id, ink, time });
  }
  return live;
}
export function transferWave(paint: Paint, state: ChartState, spot: Spot) {
  if (state.steady || state.cinematic) return;
  const event = state.changes?.find((pulse) => pulse.world === spot.world.id);
  if (!event) return;
  const t = (state.time - event.time) / 2;
  if (t < 0 || t >= 1) return;
  const base = max(8, spot.globe * (spot.world.ring ? 1.82 : 1.2)),
    reach = base + min(31, base * 0.8 + 13) * (1 - (1 - t) ** 3);
  const strength = (1 - t) ** 2;
  paint.glow(spot.x, spot.y, reach * 1.6, alpha(event.ink, 0.62 * strength));
  halo(paint, spot.x, spot.y, reach, reach, alpha(event.ink, 0.97 * strength), 0, PI * 2, 1.8);
}

// A half-open scan of x+y cuts every concave step against the very same
// projected perimeter used for picking. A soft phase passes through the weave.
export function weave(paint: Paint, border: readonly XY[], ink: string, time: number, spacing: number, weight: number) {
  let low = Infinity,
    high = -Infinity;
  for (const [x, y] of border) {
    low = min(low, x + y);
    high = max(high, x + y);
  }
  const cuts: number[] = [];
  for (let line = Math.ceil(low / spacing) * spacing; line < high; line += spacing) {
    cuts.length = 0;
    let [oldX, oldY] = border[border.length - 1]!;
    for (const [x, y] of border) {
      const start = oldX + oldY,
        end = x + y;
      if (start > line !== end > line) cuts.push(oldX + ((x - oldX) * (line - start)) / (end - start));
      oldX = x;
      oldY = y;
    }
    cuts.sort((a, b) => a - b);
    const color = alpha(ink, weight * (0.8 + 0.2 * cos(line * 0.032 - time * 1.45)));
    for (let i = 1; i < cuts.length; i += 2) {
      const a = cuts[i - 1]! + 0.65,
        b = cuts[i]! - 0.65;
      if (b > a) paint.line(a, line - a, b, line - b, color, 1.1);
    }
  }
}

/** A fleet advances over the current jump during its hour. Await the next report at the far end. */
export function transitFraction(until: number, hops: number, hour: number) {
  return clamp(hour - (until - hops));
}
export function flotillas(
  paint: Paint,
  state: ChartState,
  spots: readonly Spot[],
  edge: (spot: Spot, source: string) => XY | undefined,
  obstacles: Bounds[],
) {
  const { theater } = state;
  if (!theater?.war.fleets) return;
  for (const faction of FACTIONS) {
    const ship = theater.war.fleets[faction];
    const next = ship?.route[0];
    if (!next) continue;
    const origin = spots.find((spot) => spot.world.id === ship.at),
      dest = spots.find((spot) => spot.world.id === next);
    const a: XY | undefined = origin ? [origin.x, origin.y] : dest && edge(dest, ship.at);
    const b: XY | undefined = dest ? [dest.x, dest.y] : origin && edge(origin, next);
    if (!a || !b) continue;
    const across = b[0] - a[0],
      down = b[1] - a[1],
      len = hypot(across, down);
    const inset = (spot: Spot | undefined) => (spot ? max(10, spot.globe * (spot.world.ring ? 1.8 : 1.4) + 7) : 0);
    const start = inset(origin) / len,
      end = 1 - inset(dest) / len;
    if (len < 24 || len * (end - start) < 10) continue;
    const bend = min(len * 0.14, 36);
    const course = (t: number): XY => {
      const k = start + t * (end - start),
        h = (4 * k * (1 - k) * bend) / len;
      return [a[0] + across * k - down * h, a[1] + down * k + across * h];
    };
    const ink = holderColor(faction);
    const t = transitFraction(ship.until, ship.route.length, theater.hour);
    const count = min(36, Math.ceil((len * (end - start)) / 7));
    for (let i = 0; i < count; i++) {
      const [x, y] = course(i / count),
        [endX, endY] = course((i + 0.7) / count);
      paint.line(x, y, endX, endY, alpha(ink, i / count <= t ? 0.74 : 0.39), 1.1);
      obstacles.push({
        x: min(x, endX) - 5,
        y: min(y, endY) - 5,
        w: Math.abs(endX - x) + 10,
        h: Math.abs(endY - y) + 10,
      });
    }
    const [x, y] = course(t),
      [endX, endY] = course(t + 0.001);
    const mag = max(0.00001, hypot(endX - x, endY - y)),
      unitX = (endX - x) / mag,
      unitY = (endY - y) / mag;
    const scale = state.level === 0 ? 0.78 : 1;
    const pos = (along: number, w: number): XY => [
      x + (along * unitX - w * unitY) * scale,
      y + (along * unitY + w * unitX) * scale,
    ];
    paint.glow(x, y, 15, '#020618ff');
    for (let i = 0; i < ship.hull.length; i++) {
      if (!ship.hull[i] || (i && len * (end - start) < 36)) continue;
      const length = i ? 3.1 : 5.9,
        across = i ? (i === 1 ? -5.7 : 5.7) : 0,
        along = i ? -5 : 0;
      const wake = 3.7 + sin(state.time * 3.2 + i) * 1.1;
      const aft = pos(along - length * 0.62, across);
      paint.line(...aft, ...pos(along - length - wake, across), alpha(ink, 0.74), 1.6);
      for (const sign of [-1, 1]) {
        const nose = pos(along + length, across),
          tip = pos(along - length, across + length * 0.72 * sign);
        paint.triangle(nose, tip, aft, sign === 1 ? ink : '#dffafa', ink, ink);
        paint.line(...nose, ...tip, '#061425', 0.86);
      }
    }
  }
}

// Two low-contrast depths of dust move with the chart, independently of the
// atlas. A single layer per frame keeps stars continuous across all lenses.
export function depthLights(paint: Paint, state: ChartState, width: number, height: number, sky?: Atmosphere) {
  const sector = sky?.sector ?? (state.level === 0 ? 0 : 1),
    orbit = sky?.orbit ?? (state.level === 3 ? 1 : 0);
  const light = min(width, height);
  const horizontal = sin((state.yaw * PI) / 180) * 0.029 + (state.panX / width) * 0.095;
  const vertical = (1 - cos((state.yaw * PI) / 180)) * 0.009 + (state.panY / height) * 0.1;
  const seed = (i: number) => ((i * 0.61803398875 + 0.118) % 1) - 0.5;
  const n = min(148, Math.ceil((width * height) / 5700) + 51);
  for (let i = 1; i <= n; i++) {
    const near = i % 4 === 0,
      depth = near ? 1 : 0.38;
    const scale = 1 + depth * (sector * 0.09 + orbit * 0.11 + (state.zoom - 1) * 0.04);
    const x = width * (0.5 + seed(i) * 1.15 * scale + horizontal * depth);
    const y = height * (0.5 + seed(i * i + 9) * 1.14 * scale + vertical * depth);
    if (x < 1 || x > width - 1 || y < 1 || y > height - 1) continue;
    const ice = near ? '#9cd4ff' : '#d1e6ff';
    if (near) paint.glow(x, y, 4.8, '#3980dd41');
    paint.circle(x, y, near ? 0.82 : 0.55, alpha(ice, (near ? 0.56 : 0.4) + sin(state.time * 0.59 + i) * 0.092));
  }
  if (state.cinematic) return;
  const lamp = height * (0.95 - 0.03 * orbit);
  for (const side of [-1, 1]) {
    const x = width / 2 + side * min(width * 0.41, light * 0.69);
    paint.glow(x, lamp, light * 0.25, '#157cc81e');
    paint.triangle(
      [x, lamp],
      [x - side * light * 0.29, height * 0.34],
      [x + side * light * 0.04, lamp],
      '#46cfff0c',
      '#327eda00',
      '#5cdaff04',
    );
  }
}
