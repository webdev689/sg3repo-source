// The ship log reads the latest campaign report. Only a jump confirmed by the accounts advances a fleet.
import { CONTROL, fleetName, MARKS, RUN_LIMIT, type Fleet, type Order, type Orbit } from '../../../shared/war/fleet.ts';
import { FACTIONS } from '../../../shared/war/war.ts';
import { target } from './conquestBallot.ts';
import { chartAction, clamp, mast } from './conquestBars.ts';
import { emblem } from './conquestFronts.ts';
import { named } from './conquestLog.ts';
import { targetPortrait } from './conquestOrbit.ts';
import { heading, kit, metal, rim } from './conquestSurface.ts';
import type { Bounds, ChartState, Paint } from './conquestTypes.ts';
import { groundBits } from './conquestWar.ts';
import { holderColor, timeLeft } from './frontWords.ts';

const { min, round } = Math;
const { gold, ice, muted, text } = kit;
const selected = (state: ChartState) => state.theater?.war.fleets?.[FACTIONS[state.row ?? 0]!];

const orders: Record<Order, string> = {
  invasion: 'Invasion',
  defense: 'Defense',
  escort: 'Escort',
  blockade: 'Blockade',
  interception: 'Interception',
  recovery: 'Recovery',
  patrol: 'Patrol',
};

/** A report may change between a touch and release. Never follow a retired order onto a replacement front. */
export function fleetTarget(state: ChartState) {
  const fleet = selected(state);
  if (!fleet) return;
  const { region, front, since, faction } = fleet;
  if (front !== null && !state.theater?.war.fronts.some((one) => one.region === region && one.opened === front)) return;
  const place = target(state, region);
  return place ? { ...place, id: 'dir-locate-' + faction + '-' + since + '-' + front + '-' + region } : undefined;
}

function orderLine(fleet: Fleet) {
  return (fleet.council ? 'Council / ' : '') + orders[fleet.order];
}

function dispatch(state: ChartState, fleet: Fleet, battle?: Orbit) {
  const { war, hour } = state.theater!;
  const { route, front, faction, order, at } = fleet;
  if (route.length) {
    const leg = named(state, at) + ' to ' + named(state, route[0]!);
    const next = war.hour + 1 - hour;
    return [leg, next > 0 ? 'Next jump in ' + timeLeft(next) : 'Updating course', 'Fleets in transit cannot fight.'];
  }
  if (battle) {
    const { attacker, defender, raid, guard, ends, winner, until } = battle;
    const tally = (marks: number, runs = marks) =>
      marks +
      '/' +
      MARKS +
      (runs ? ' in ' + runs + (runs === RUN_LIMIT ? '+' : '') + (runs === 1 ? ' run' : ' runs') : '');
    const score =
      attacker + ' ' + tally(raid, battle.raidRuns) + '    ' + defender + ' ' + tally(guard, battle.guardRuns);
    if (hour >= (winner === undefined ? ends : until)) return [score, 'Awaiting report', 'The last watch has ended.'];
    if (winner === null && !!(battle.raidRuns ?? raid) !== !!(battle.guardRuns ?? guard))
      return [score, 'Unopposed', 'Hull damage only. No flank blocked.'];
    if (winner === null) return [score, 'Orbit tied', 'Neither side secured a blockade.'];
    if (winner)
      return [
        score,
        winner + ' controls orbit',
        winner === defender ? 'Rival flank denied. Full post guarded.' : 'Rival flank denied on this front.',
      ];
    if (raid === MARKS && guard === MARKS)
      return [score, 'Both fleets at full marks', 'Fewer extractions break the tie.'];
    const ours = faction === attacker;
    const job = ours ? 'Raid' : 'Guard';
    return [
      score,
      (ours ? raid : guard) >= MARKS ? job + ' complete / Awaiting result' : job + ' / Hold post C, win and extract.',
      'Better relay rate denies flanks for ' + CONTROL + 'h.',
    ];
  }
  if (order === 'recovery')
    return [orderLine(fleet), 'Repairing all three hulls.', 'Unavailable until repairs finish.'];
  if (front === null) return [orderLine(fleet), 'Awaiting a new assignment.', 'No active fleet objective.'];
  const rival = Object.values(war.fleets!).find(
    (one) => one !== fleet && one.region === fleet.region && one.front === front && one.route.length,
  );
  return [
    orderLine(fleet),
    rival ? 'Awaiting ' + fleetName(rival.faction) : 'Awaiting orbital orders.',
    'Both fleets must arrive to fight.',
  ];
}

/** The last planet reached and every remaining jump. At low zoom only the endpoints need names. */
function course(ui: Paint, state: ChartState, fleet: Fleet, box: Bounds) {
  const { x, y, w, h } = box;
  const stops = [fleet.at, ...fleet.route];
  const step = (w * 0.68) / fleet.route.length;
  const mid = y + h * 0.43,
    left = x + w * 0.16;
  const size = min(step * 0.28, h * 0.26, w * 0.105);
  const tint = holderColor(fleet.faction);
  for (const [index, id] of stops.entries()) {
    const world = state.data.worlds.find((body) => body.id === id);
    if (!world) continue;
    const center = left + index * step,
      endpoint = !index || index === stops.length - 1;
    const radius = endpoint ? size : size * 0.6;
    if (index) {
      const gap = index === 1 ? size : size * 0.6;
      const start = center - step + gap * 1.2,
        finish = center - radius * 1.2;
      ui.line(start, mid, finish, mid, index === 1 ? tint : '#718ca5', 2);
      ui.image('icon-forward', (start + finish) / 2, mid, 12, 16, text);
      if (index === 1) {
        ui.image('icon-ship', (start + finish) / 2, mid - 16, 19, 19, ice);
      }
    }
    ui.planet(world, center, mid, radius, 0, 0.2, state.time, 0, groundBits(state.theater, id));
    if (endpoint || step > 125) {
      const label = world.name.toUpperCase(),
        font = h < 180 ? 14 : 20;
      ui.text(label, center, mid + radius + font, font, text, 'display', 'center', min(step - 4, w * 0.29));
    }
  }
}

function hulls(ui: Paint, fleet: Fleet, { x, y, w, h }: Bounds) {
  const size = h < 40 ? 10 : 14,
    part = w / 3;
  for (const [i, value] of fleet.hull.entries()) {
    const left = x + i * part + 4,
      width = part - 8;
    const color = value <= 30 ? '#ff8976' : value < 70 ? gold : ice;
    const label = i === 0 ? 'Flagship' : 'Escort ' + i;
    const top = y + h * 0.35;
    ui.text(label, left, top, size, text, 'signal', 'left', width * 0.59);
    ui.text(value + '%', left + width, top, size, color, 'mono', 'right', width * 0.38);
    ui.rect(left, y + h * 0.67, width, 4, kit.line);
    if (value) ui.rect(left, y + h * 0.67, (width * value) / 100, 4, color);
  }
}

function activity(ui: Paint, state: ChartState, fleet: Fleet, { x, y, w, h }: Bounds) {
  const small = h < 390 || w < 430;
  const pad = small ? 9 : 20,
    left = x + pad,
    span = w - 2 * pad;
  const size = small ? 11 : 16,
    title = small ? 17 : 27;
  const head = small ? 42 : 74,
    foot = small ? 90 : 150;
  const base = y + h - foot;
  const field = { x, y: y + head, w, h: base - y - head };
  const { faction, route, until, region } = fleet;
  const place = target(state, region);
  ui.clip({ x, y, w, h });
  if (route.length) course(ui, state, fleet, field);
  else if (place && place.world.id === fleet.at) {
    targetPortrait(ui, state, place.world, place.site, field);
    const mark = min(field.h * 0.14, w * 0.1, 39);
    const mid = field.y + field.h * 0.35;
    const side = left + span * 0.85;
    ui.circle(side, mid, mark * 0.85, '#071320de');
    ui.image('icon-ship', side, mid, mark, mark, holderColor(faction));
  }
  ui.gradient(x, y, w, head, ...kit.nav);
  const tint = holderColor(faction);
  const badge = min(head * 0.73, w * 0.098);
  const nameX = left + badge + pad * 0.6;
  const { war, hour: clock } = state.theater!;
  const battle = war.orbits?.find((one) => one.region === region && one.front === fleet.front);
  const open = battle?.winner === undefined;
  const end = battle ? (open ? battle.ends : battle.until) : until;
  const remaining = end <= clock ? 'Updating' : timeLeft(end - clock);
  const action = battle
    ? open
      ? 'WATCH'
      : battle.winner
        ? 'CONTROL'
        : 'REGROUP'
    : route.length
      ? 'ETA'
      : fleet.order === 'recovery'
        ? 'REPAIR'
        : 'ON STATION';
  const width = span * 0.32;
  emblem(ui, faction, left + badge / 2, y + head * 0.5, badge);
  ui.text(
    fleetName(faction).toUpperCase(),
    nameX,
    y + head * 0.32,
    title,
    text,
    'display',
    'left',
    left + span - width - nameX,
  );
  ui.text(named(state, region), nameX, y + head * 0.73, size, tint, 'signal', 'left', left + span - width - nameX);
  ui.text(action, left + span, y + head * 0.32, size, muted, 'mono', 'right', width);
  ui.text(remaining, left + span, y + head * 0.73, size, gold, 'mono', 'right', width);
  ui.gradient(x, base, w, foot, ...kit.nav);
  const lines = dispatch(state, fleet, battle);
  ui.text(lines[0]!, left, base + foot * 0.14, size + 1, gold, 'mono', 'left', span);
  ui.text(lines[1]!, left, base + foot * 0.35, title, text, 'display', 'left', span);
  ui.text(lines[2]!, left, base + foot * 0.54, size, muted, 'signal', 'left', span);
  hulls(ui, fleet, { x: left - 4, y: base + foot * 0.66, w: span + 8, h: foot * 0.31 });
  ui.clip(null);
}

function card(ui: Paint, state: ChartState, fleet: Fleet, { x, y, w, h }: Bounds) {
  const { faction, at, route } = fleet;
  const large = h >= 77 && w >= 330;
  const pad = large ? 15 : 8;
  const mid = y + h / 2;
  const badge = min(h * 0.59, w * 0.15, 56);
  const id = 'dir-fleet-' + faction,
    chosen = fleet === selected(state);
  ui.hit(id, x, y, w, h);
  metal(ui, x, y, w, h, chosen ? 'slot' : 'plate', state.hover === id);
  emblem(ui, faction, x + badge / 2 + pad, mid, badge);
  const left = x + badge + 2 * pad,
    span = w - badge - 3 * pad;
  const row = large ? 15 : 11;
  const shade = chosen ? gold : text;
  ui.text(faction.toUpperCase(), left, y + h * 0.31, large ? 22 : 15, shade, 'display', 'left', span * 0.45);
  ui.text(orderLine(fleet), left + span, y + h * 0.31, row, muted, 'signal', 'right', span * 0.52);
  const to = route.at(-1);
  const place = to ? named(state, at) + ' > ' + named(state, to) : named(state, at) + ' orbit';
  ui.text(place, left, y + h * 0.7, row, holderColor(faction), 'mono', 'left', span * 0.9);
  if (chosen) ui.image('icon-forward', left + span - 5, y + h * 0.7, 12, 12, gold);
}

function roster(ui: Paint, state: ChartState, { x, y, w, h }: Bounds) {
  const small = h < 420 || w < 350;
  const pad = h < 280 ? 5 : small ? 9 : 21;
  const gap = small ? 4 : 10;
  const width = w - 2 * pad;
  const footer = h < 280 ? 36 : small ? 44 : 60;
  const lead = h < 300 ? 0 : small ? 29 : 58;
  const action = y + h - pad - footer;
  const pitch = (action - y - gap - pad - lead) / 4;
  const left = x + pad;
  const jump = fleetTarget(state);
  const row = action - pitch * 4;
  if (lead) heading(ui, 'DEPLOYMENTS', left, row - lead / 2, small ? 16 : 26, width);
  const fleets = state.theater!.war.fleets!;
  FACTIONS.forEach((faction, i) =>
    card(ui, state, fleets[faction], { x: left, y: row + pitch * i, w: width, h: pitch - gap }),
  );
  if (jump) ui.hit(jump.id, left, action, width, footer);
  chartAction(
    ui,
    { x: left, y: action, w: width, h: footer },
    jump ? 'Locate ' + jump.name : 'Order unavailable',
    jump ? 'icon-target' : 'icon-lock',
    clamp(round(footer * 0.32), 12, 20),
    !!jump && state.hover === jump.id,
    !jump,
  );
}

/** A read-only report. Locating the assignment changes only the chart's inspection. */
export function drawFleets(ui: Paint, state: ChartState, width: number, height: number, stage: Bounds, brief: Bounds) {
  mast(ui, state, width, stage.y);
  const fleet = selected(state);
  ui.gradient(brief.x, brief.y, brief.w, brief.h, '#192c3f', '#0a1422');
  if (fleet) {
    activity(ui, state, fleet, stage);
    roster(ui, state, brief);
  } else {
    const mid = stage.y + (height - stage.y) / 2;
    ui.rect(0, mid - 34, width, 68, kit.hard);
    ui.text('Waiting for fleet reports.', width / 2, mid, 18, text, 'signal', 'center', width - 30);
  }
  rim(ui, width, height);
}
