// What the map's panel says of the war for the planet or the region in view: each front there, how it goes, what may
// be flown at it, and what the planet gives whoever controls it. The panel measures these rows before it draws them.
import { kindsOf } from '../../../shared/war/cause.ts';
import type { Holder } from '../../../shared/war/galaxy.ts';
import { missionNames, sent } from '../platform/warWords.ts';
import { GOLD, MUTED, TEXT } from './conquestBars.ts';
import { clashColor, clashMark, emblem } from './conquestFronts.ts';
import { heading, kit, metal } from './conquestSurface.ts';
import type { ChartState, Paint } from './conquestTypes.ts';
import { type Fight, fightAt, standing } from './conquestWar.ts';
import { frontTitle, holderColor, holderName, onlySides, sideOf, timeLeft } from './frontWords.ts';

const { max, round } = Math;
/** The panel's own measures. */
interface Room {
  readonly tight: boolean;
  readonly small: boolean;
  readonly column: number;
  readonly text: number;
  readonly gap: number;
  readonly body: number;
}
interface Place {
  readonly x: number;
  readonly y: number;
}
/** Over a system and over ground the fronts come right under the planet's name, so they stand off from it. */
const sizes = ({ tight, small, text, body }: Omit<Room, 'column'>, level: number, count = 0) => {
  const title = round(text * 0.95);
  const size = tight
    ? { head: 21, row: 38, title: 11, note: 10, bar: 6, perk: 34 }
    : small
      ? { head: 25, row: 42, title: 12, note: 11, bar: 8, perk: 38 }
      : {
          ...{ head: 32, title, note: title - 2, bar: round(title * 0.78), perk: round(title * 3.4) },
          row: round(title * (count > 2 && body < 700 ? 3.05 : 3.55)),
        };
  return { ...size, lead: level < 2 ? 0 : tight ? 3 : small ? 6 : 9 };
};

/** How tall the fronts and what the planet gives are, both nothing where no war is told or the planet is safe. */
export function reportHeights(state: ChartState, room: Omit<Room, 'column'>) {
  const known = standing(state.theater, state.world.id);
  if (!known) return { fronts: 0, gives: 0 };
  const size = sizes(room, state.level, known.fights.length),
    one = state.level === 3 && fightAt(state.theater, state.world.regions[state.site]?.id);
  const body =
    state.level < 3
      ? known.fights.length * size.row || size.title * 1.1
      : one
        ? size.title * 2.3 + size.bar + size.note * 3.4
        : size.title * 1.9;
  return { fronts: round(size.lead + size.head + body + room.gap), gives: known.terrain === 'gas' ? 0 : size.perk };
}

/** The whole front, the attack's color from the left as far as it has got, and the defense's for the rest. */
export function tug(paint: Paint, { front }: Fight, x: number, y: number, w: number, h: number) {
  const color = (holder: Holder, attack: boolean) =>
    holder === null && attack ? kit.ice : holder === null ? '#52687b' : holderColor(holder);
  const split = round(x + w * front.bar);
  paint.rect(x - 1, y - 1, w + 2, h + 2, kit.hard);
  const [ours, theirs] = [color(front.attacker, true), color(front.defender, false)];
  if (split > x) paint.gradient(x, y, split - x, h, ours, ours + 'a0');
  if (split < x + w) paint.gradient(split, y, x + w - split, h, theirs + '90', theirs + '58');
  paint.rect(x + round(w / 2), y, 1, h, '#f5f4e95c');
  paint.rect(split - 1, y - 2, 2, h + 4, '#fffbe6');
}

const left = ({ front }: Fight, hour: number) =>
  front.ends === null ? 'No time limit' : timeLeft(front.ends - hour) + ' left';

/** One front in a row, which leads to it: what it is, where, and how it goes. */
export function frontRow(
  paint: Paint,
  state: ChartState,
  fight: Fight,
  where: string,
  {
    id,
    x,
    y,
    w,
    h,
    size,
    chosen = false,
  }: Place & Readonly<Record<'w' | 'h' | 'size', number>> & { id: string; chosen?: boolean },
) {
  const { theater, time } = state,
    color = clashColor(fight),
    hot = state.hover === id;
  paint.hit(id, x, y, w, h);
  metal(paint, x, y, w, h - 4, chosen ? 'slot' : 'plate', hot);
  const mark = h * 0.21,
    start = x + mark * 2 + 17,
    end = x + w - 9;
  clashMark(paint, fight.clash, color, x + mark + 9, y + (h - 7) / 2, mark, time);
  const clock = left(fight, theater!.hour);
  const wide = paint.width(clock, size - 1, 'mono');
  paint.text(clock, end, y + h * 0.26, size - 1, MUTED, 'mono', 'right', w * 0.42);
  paint.text(where, start, y + h * 0.26, size, chosen || hot ? GOLD : TEXT, 'signal', 'left', end - start - wide - 8);
  const side = sideOf(fight.front, theater!.pledge),
    own = fight.clash === 'contest' && side ? (side === 'attack' ? 'You attack' : 'You defend') : '';
  const claim = own ? paint.width(own, size - 1) + 8 : 0;
  if (own) paint.text(own, end, y + h * 0.56, size - 1, GOLD, 'signal', 'right');
  paint.text(
    frontTitle(fight.front, fight.clash === 'axis'),
    start,
    y + h * 0.56,
    size - 1,
    color,
    'signal',
    'left',
    end - start - claim,
  );
  tug(paint, fight, start, y + h - 11, end - start, 3);
}

/** The region in view: who came for it, how far each side has got, what is flown there, and the player's side. */
function card(paint: Paint, fight: Fight, room: Room, state: ChartState, { x, y }: Place) {
  const { front } = fight,
    { column } = room,
    size = sizes(room, state.level),
    color = clashColor(fight);
  let line = y + size.title * 0.7;
  clashMark(paint, fight.clash, color, x + size.title * 0.8, line, size.title * 0.68, state.time);
  const title = frontTitle(front, fight.clash === 'axis');
  paint.text(title, x + size.title * 2, line, size.title + 1, color, 'signal', 'left', column - size.title * 2);
  line += size.title * 1.6;
  const icon = room.tight ? 0 : size.bar + 13;
  if (icon) {
    if (front.attacker === null)
      paint.image('icon-team', x + icon / 2, line + size.bar / 2, icon - 4, icon - 4, kit.ice);
    else emblem(paint, front.attacker, x + icon / 2, line + size.bar / 2, icon - 2);
    emblem(paint, front.defender, x + column - icon / 2, line + size.bar / 2, icon - 2);
  }
  const pad = icon ? icon + 5 : 0;
  tug(paint, fight, x + pad, line, column - pad * 2, size.bar);
  line += size.bar + size.note;
  const ahead = round(front.bar * 100);
  paint.text(`${ahead}%`, x + pad, line, size.note, color, 'mono');
  const other = front.defender === null ? MUTED : holderColor(front.defender);
  paint.text(`${100 - ahead}%`, x + column - pad, line, size.note, other, 'mono', 'right');
  const side = sideOf(front, state.theater!.pledge);
  const words =
    fight.clash !== 'contest'
      ? 'Any faction can fight here'
      : side
        ? `You ${side === 'attack' ? 'attack' : 'defend'}`
        : onlySides(front);
  paint.text(
    words,
    x + column / 2,
    line,
    size.note + 1,
    side ? GOLD : MUTED,
    'signal',
    'center',
    column - pad * 2 - 76,
  );
  line += size.note * 1.7;
  const names = kindsOf(front).map((kind) => missionNames[kind]);
  paint.text('Missions', x, line, size.note + 1, MUTED);
  paint.text(names.join(', '), x + column, line, size.note + 1, TEXT, 'signal', 'right', column - 70);
}

/** The fronts of the planet in view, or over ground the one at the region in view. */
export function frontsPanel(paint: Paint, state: ChartState, room: Room, { x, y }: Place) {
  const known = standing(state.theater, state.world.id);
  if (!known) return;
  const size = sizes(room, state.level, known.fights.length),
    { column } = room,
    region = state.level === 3 ? state.world.regions[state.site] : undefined,
    one = fightAt(state.theater, region?.id),
    fights = known.fights;
  const mid = y + size.lead + size.head * 0.42,
    face = room.tight ? 15 : room.small ? 17 : 21;
  const count = region ? (one ? left(one, state.theater!.hour) : '') : fights.length ? String(fights.length) : '';
  const wide = count ? paint.width(count, size.note, 'mono') + 10 : 0;
  heading(paint, region ? 'FRONT' : 'FRONTS', x, mid, face, column - wide);
  if (count) paint.text(count, x + column, mid, size.note, MUTED, 'mono', 'right');
  const top = y + size.lead + size.head;
  if (one) return card(paint, one, room, state, { x, y: top });
  if (region || !fights.length) {
    const holder = region ? known.regions[state.site]! : null;
    const words = !region
      ? 'No fighting on this planet now.'
      : holder
        ? `No fighting here now. ${holderName(holder)} holds it.`
        : 'No fighting here now.';
    paint.text(words, x, top + size.title * 0.6, size.title, MUTED, 'signal', 'left', column);
    return;
  }
  fights.forEach((fight, i) => {
    const name = state.world.regions.find(({ id }) => id === fight.front.region)?.name ?? '';
    const place = { x, y: top + i * size.row, w: column, h: size.row, size: size.title };
    frontRow(paint, state, fight, name, { id: 'front-' + fight.front.region, ...place });
  });
}

/** What the planet gives whoever controls it. */
export function givesPanel(paint: Paint, state: ChartState, room: Room, { x, y }: Place) {
  const known = standing(state.theater, state.world.id);
  if (!known || known.terrain === 'gas') return;
  const { holder, terrain } = known,
    size = sizes(room, state.level),
    high = size.perk - 6;
  metal(paint, x, y, room.column, high, 'socket');
  const own = holder !== null && holder === state.theater!.pledge;
  const who = own
    ? 'Your squads get'
    : holder && holder !== 'Lattice'
      ? `${holder} squads get`
      : 'Whoever controls it gets';
  const icon = max(12, high * 0.42);
  paint.image('icon-plus', x + 6 + icon / 2, y + high / 2, icon * 0.8, icon * 0.8, own ? GOLD : kit.ice);
  const start = x + icon + 13,
    span = room.column - icon - 18;
  paint.text(who, start, y + high * 0.29, size.note, MUTED, 'signal', 'left', span);
  paint.text(sent[terrain][1], start, y + high * 0.7, size.title, own ? GOLD : TEXT, 'signal', 'left', span);
}
