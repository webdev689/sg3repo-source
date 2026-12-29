// Information known before a briefing, drawn next to a landing site.
// The room chooses the actual assignment, level and squad after this point.
import { kindsOf } from '../../../shared/war/cause.ts';
import { landing } from '../mission/operations/landings.ts';
import { missionNames } from '../platform/warWords.ts';
import { frontPercent } from '../platform/outcome.ts';
import { type Bounds, type ChartState, mission, type Paint } from './conquestTypes.ts';
import { barred, fightAt, groundBits, standing } from './conquestWar.ts';
import { timeLeft } from './frontWords.ts';

const { min, max, abs, round } = Math;
export function surfaceReport({ world, theater, cinematic }: ChartState) {
  const known = standing(theater, world.id);
  const bits = groundBits(theater, world.id);
  // Seven surveyed regions at most. Ground already taken retreats as a
  // reclaim advances. Animation can brighten veins but cannot claim ground.
  const pressure = known
    ? world.regions.reduce((packed, site, i) => {
        const front = known.fights.find(({ front }) => front.region === site.id)?.front;
        const level =
          front?.attacker === 'Lattice' ? front.bar : known.regions[i] === 'Lattice' ? 1 - (front?.bar ?? 0) : 0;
        return packed + round(max(0, min(1, level)) * 7) * 8 ** i;
      }, 0)
    : 0;
  return { ...bits, pressure, axis: !!known?.axis, cinematic: !!cinematic };
}

export function sitePreview(state: ChartState): string[] {
  const { world, site, theater } = state;
  const where = world.regions[site];
  if (!where) return [];
  const ground = landing(where.id);
  if (!ground) return world.kind === 'gas' ? ['No ground access'] : [];
  const { shape } = ground;
  if (!theater) return [shape];
  const fight = fightAt(theater, where.id);
  if (!fight) return [shape, 'No fighting here'];
  const { front } = fight;
  const end = front.ends === null ? '' : ' · ' + timeLeft(front.ends - theater.hour);
  const attack = fight.clash === 'axis' ? 'Axis' : (front.attacker ?? 'Reclaim');
  const advance = attack + ' ' + frontPercent(front.bar) + end;
  const blocked = barred(theater, where.id);
  if (blocked) return [blocked, advance];
  // A briefing may change its chosen kind. Never present the front's
  // default as the assignment once the leader has made their decision.
  if (mission(state, where.id)) return [shape, advance];
  const kind = kindsOf(front)[0];
  const activity = missionNames[kind];
  return [kind === 'hold' ? activity + ' · Walled city' : activity + ' · ' + shape, advance];
}

const overlaps = (a: Bounds, b: Bounds) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function siteLabel(
  paint: Paint,
  name: string,
  detail: readonly string[],
  x: number,
  y: number,
  available: Bounds,
  blocked: Bounds[],
  selected: boolean,
  hovered: boolean,
  compact: boolean,
) {
  const size = compact ? 12 : 14;
  const line = compact ? 15 : 17;
  const textSize = compact ? 11 : 12;
  const pad = compact ? 12 : 16;
  const head = compact ? 22 : 26;
  const gap = 28;
  // Reserve a full reading first, then a shorter reading, then just the
  // location. The selected site is laid out before neighboring labels.
  for (let n = detail.length; n >= 0; n--) {
    const rows = detail.slice(0, n);
    const width = min(
      round(max(paint.width(name, size), ...rows.map((row) => paint.width(row, textSize)))) + pad,
      available.w,
    );
    const high = head + (n ? n * line + 4 : 0);
    if (width < 32) continue;
    const centered = max(available.x, min(available.x + available.w - width, round(x - width / 2)));
    const mid = max(available.y, min(available.y + available.h - high, round(y - high / 2)));
    const place = [
      { x: x + gap, y: mid },
      { x: x - gap - 4 - width, y: mid },
      { x: centered, y: y + gap },
      { x: centered, y: y - gap - 4 - high },
      { x: x + gap, y: y + gap },
      { x: x + gap, y: y - gap - 4 - high },
      { x: x - gap - 4 - width, y: y + gap },
      { x: x - gap - 4 - width, y: y - gap - 4 - high },
    ]
      .map((corner): Bounds => ({ ...corner, w: width, h: high }))
      .find(
        (plate) =>
          plate.x >= available.x &&
          plate.y >= available.y &&
          plate.x + width <= available.x + available.w &&
          plate.y + high <= available.y + available.h &&
          abs(plate.y + high / 2 - y) <= high / 2 + gap + 4 &&
          !blocked.some((other) => overlaps(plate, other)),
      );
    if (!place) continue;
    const accent = selected ? '#ffda93' : hovered ? '#a8deff' : '#d5e7ef';
    if (n) {
      const nearX = max(place.x, min(x, place.x + width));
      const nearY = max(place.y, min(y, place.y + high));
      const length = Math.hypot(nearX - x, nearY - y);
      const inset = min(1, (compact ? 18 : 21) / length);
      paint.line(x + (nearX - x) * inset, y + (nearY - y) * inset, nearX, nearY, '#ffd28ab3', 1.3);
    }
    paint.rect(place.x, place.y, width, high, selected ? '#07111bee' : '#051725cb');
    if (selected || hovered) paint.rect(place.x, place.y + high - 1, width, 1.5, accent);
    const along = n ? place.x + pad / 2 : place.x + width / 2;
    paint.text(name, along, place.y + head / 2, size, accent, 'signal', n ? 'left' : 'center', width - pad + 2);
    rows.forEach((row, index) =>
      paint.text(
        row,
        along,
        place.y + head + (index + 0.35) * line,
        textSize,
        index ? '#9ed6ee' : '#e0f3f8',
        'signal',
        'left',
        width - pad + 2,
      ),
    );
    blocked.push({ x: place.x - 3, y: place.y - 3, w: width + 6, h: high + 6 });
    return place;
  }
  return undefined;
}
