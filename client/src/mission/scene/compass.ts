// Bearings use the wrist map's axes. Behind the pilot, pins stop at the
// edge of the tape and a chevron indicates the shorter turn.
import { fieldMotion } from '../hudMotion.ts';
import { inkOf, type PostHolder } from '../../platform/postMark.ts';
import { compassPin } from './compassPin.ts';
import { intakeGuide } from './intake.ts';
import { hollowGuide } from './hollowGuide.ts';
import type { Run } from '../run.ts';
import type { Ctx } from './frame.ts';
import type { Edges } from './screen.ts';
import { angle, clamp } from './shared.ts';
import { firstContact } from './contactHud.ts';
import { missionOf, missionPins } from './missionHud.ts';
import { squadPins } from './squadHud.ts';
import {
  airlockExit,
  launchZ,
  powerExit,
  relayGuard,
  rifleZ,
  ringRadius,
  ringZ,
  routeGuard,
  transit,
} from './guidance.ts';
import { rescueStep } from './rescueGuide.ts';
import { passage, routeLength, transitTurn } from './passage.ts';
import { yardGuide } from '../repairs.ts';

export interface Waypoint {
  bearing: number;
  distance: number;
  id: number;
  /** A command post's letter, in place of a number, and whose it is. */
  letter?: string;
  side?: PostHolder;
  focus: boolean;
  threat?: 'boss' | 'contact';
  /** One of the squad is down there. */
  aid?: boolean;
  /** The nearest known rounds, for whoever keeps count. */
  supply?: boolean;
}

const degrees = 180 / Math.PI;
export const heading = (yaw: number) => ((Math.round(yaw * degrees) % 360) + 360) % 360;
const labels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const half = 136;
const span = half - 14;
const spacing = 18;
const extent = 94;

/** Whoever keeps count is shown the nearest known rounds once theirs run low. */
function supply({ p, soldier, dead }: Run): Waypoint[] {
  if (!soldier?.supply || dead) return [];
  const [x, z] = soldier.supply;
  const [dx, dz] = [x - p.x, p.z - z];
  const distance = Math.ceil(Math.hypot(dx, dz));
  return [{ id: 0, focus: false, supply: true, bearing: Math.atan2(dx, dz), distance }];
}

export function navigation(run: Run, target = -1, drill = false) {
  const { step: s, p, sites, thrown, age } = run;
  const distance = (x: number, z: number) => Math.hypot(x - p.x, z - p.z);
  const pending = sites.filter((site) => !site.linked).sort((a, b) => distance(a.x, a.z) - distance(b.x, b.z));
  const current = pending.find((site) => distance(site.x, site.z) < site.radius);
  const complete = sites.length > 0 && !pending.length;
  const live = run.host.filter((h) => h.hp > 0 && h.t >= 0);
  const boss = live.find((h) => h.kind === 'bulwark');
  // The room keeps a completed pair locked until the last patrol arrives and falls.
  // Only hostiles already present can have a bearing.
  const clear = complete && !relayGuard(run.host, s);
  const waypoints: Waypoint[] = [];
  let ready = false;
  const result = () => ({ pending, current, ready, waypoints: [...waypoints, ...supply(run)], live, boss });
  if (rescueStep(run) || firstContact(run) || run.dead || s === 'orbit') return result();
  if (missionOf(run)) {
    waypoints.push(...missionPins(run, target), ...squadPins(run));
    return result();
  }

  const add = (x: number, z: number, id = 0, focus = false, through = false) => {
    const path: [number, number][] = drill ? [[x, z]] : passage(run, x, z);
    const next = through ? transitTurn(run, path) : path[0];
    if (!next) return;
    const [u, v] = next;
    const bearing = distance(u, v) < 0.12 ? p.yaw : Math.atan2(u - p.x, p.z - v);
    waypoints.push({
      id,
      focus,
      bearing,
      distance: Math.ceil(drill ? distance(x, z) : routeLength(run, path)),
    });
  };
  // When the wrist objective becomes a hostile, put that target on the tape once.
  // Keep a short boss pointer above the health meter and its attack telegraph.
  const threat = (enemy: Run['host'][number], kind: 'boss' | 'contact') => {
    const { x, z } = enemy;
    waypoints.push({
      id: 0,
      focus: false,
      threat: kind,
      bearing: Math.atan2(x - p.x, p.z - z),
      distance: Math.ceil(distance(x, z)),
    });
  };
  const travel = transit(s, p.z, complete, clear, run.furthestZ, !!run.rack);
  const hollow = hollowGuide(run, false, false);
  if (hollow) {
    const nearest = run.hollow?.threats && live.slice().sort((a, b) => distance(a.x, a.z) - distance(b.x, b.z))[0];
    if (nearest) threat(nearest, 'contact');
    else if (!hollow.waiting) add(hollow.x, hollow.z, 0, false, true);
  } else if (travel) add(0, travel.z, 0, false, true);
  else if (s === 'search' && run.rack) {
    const guide = intakeGuide(run, false, false);
    ready = run.rack.near >= 0;
    if (guide && !ready) add(guide.x, guide.z);
  } else if (s === 'search') {
    ready = distance(0, rifleZ) < 2.65;
    if ((run.scoutAge ?? age) >= 3.65) add(0, rifleZ);
  } else if (s === 'throw') add(0, drill ? -14 : -50);
  else if ((s === 'heavy' || s === 'inbound') && thrown) {
    ready = s === 'heavy' && distance(thrown.x, thrown.z) < 2.8;
    if (s === 'inbound' || age >= 0.42) add(thrown.x, thrown.z);
  } else if (s === 'exit') {
    if (!run.host.length || age >= 4.23) add(0, airlockExit);
  } else if (s === 'vault') add(0, -55);
  else if (s === 'boss' && boss) threat(boss, 'boss');
  else if (s === 'strafe') add(0, ringZ);
  else if (s === 'repair') {
    const { stop } = yardGuide(run, false, false);
    add(stop.x, stop.z);
  } else if (s === 'siege' || (s === 'pad' && complete && clear)) {
    ready = s !== 'siege' && distance(0, ringZ) < ringRadius(s);
    add(0, ringZ);
  } else if (pending.length && (s === 'pad' || s === 'breach' || s === 'survivors')) {
    const selected = sites[target];
    for (const site of selected && !selected.linked ? [selected] : pending) {
      add(site.x, site.z, sites.indexOf(site) + 1, site === selected || site === current);
    }
  } else if (complete && !clear && (s === 'pad' || s === 'breach' || s === 'survivors')) {
    const guards = live.filter((h) => routeGuard(s, h));
    if (guards.length)
      threat(
        guards.reduce((a, b) => (distance(a.x, a.z) <= distance(b.x, b.z) ? a : b)),
        'contact',
      );
  } else if (complete && clear && (s === 'breach' || s === 'survivors'))
    add(0, s === 'breach' ? powerExit : launchZ, 0, false, true);
  return result();
}

// Tick marks and waypoints share a projection, including at the north seam.
const tapeX = (offset: number) => Math.round(clamp(offset / extent, -1, 1) * span);

export function pins(yaw: number, waypoints: readonly Waypoint[]) {
  const marks = waypoints
    .map((point) => {
      const offset = angle(point.bearing - yaw) * degrees;
      const stem = tapeX(offset);
      return { ...point, stem, x: stem, turn: Math.abs(offset) > extent ? Math.sign(offset) : 0 };
    })
    .sort((a, b) => a.stem - b.stem || a.turn - b.turn || a.id - b.id);
  // Places can share the same doorway or lie one behind another. Keep those centered on their
  // bearing until they part, reserving the outside edge for the turn cue.
  const crowds: (typeof marks)[] = [];
  for (const mark of marks) {
    let crowd = [mark];
    for (let left; (left = crowds.at(-1)) && crowd[0]!.x - left.at(-1)!.x < spacing; crowds.pop()) {
      crowd = [...left, ...crowd];
      const wide = spacing * (crowd.length - 1),
        middle = crowd.reduce((sum, { stem }) => sum + stem, 0) / crowd.length,
        first = clamp(Math.round(middle - wide / 2), -span, span - wide);
      crowd.forEach((each, i) => (each.x = first + i * spacing));
    }
    crowds.push(crowd);
  }
  return marks;
}

export function drawCompass(ctx: Ctx, e: Edges, yaw: number, waypoints: readonly Waypoint[]) {
  fieldMotion.draw(ctx, 'compass', () => tape(ctx, e, yaw, waypoints), -5);
}
function tape(ctx: Ctx, e: Edges, yaw: number, waypoints: readonly Waypoint[]) {
  const opacity = ctx.globalAlpha;
  const center = Math.round(384 + (e.l + e.r) / 2);
  const room = Math.min(center - 231 - e.l, 546 + e.r - center);
  const marks = pins(yaw, waypoints);
  const nearest = Math.min(...marks.map((mark) => (mark.supply ? Infinity : mark.distance)));
  ctx.save();
  ctx.translate(center, e.t);
  ctx.scale(clamp(room / half, 0.5, 1), 1);
  const fill = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const amber = '#ffd082',
    white = '#eef3ed';
  const shade = ctx.createLinearGradient(-half, 0, half, 0);
  shade.addColorStop(0, '#07101a00');
  shade.addColorStop(0.1, '#07101abf');
  shade.addColorStop(0.5, '#07101ad9');
  shade.addColorStop(0.9, '#07101abf');
  shade.addColorStop(1, '#07101a00');
  ctx.fillStyle = shade;
  ctx.fillRect(-half, 14, half * 2, 17);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const bearing = angle(yaw) * degrees;
  for (let tick = Math.ceil((bearing - extent) / 15) * 15; tick <= bearing + extent; tick += 15) {
    const x = tapeX(tick - bearing);
    const deg = (tick + 360) % 360;
    const label = labels[deg / 45];
    // Fade a letter behind a passing pin instead of moving it off its heading.
    const clearance = label ? (label.length === 2 ? 16 : 13) : 9;
    let alpha = clamp((half - Math.abs(x)) / 23);
    for (const pin of marks) alpha = Math.min(alpha, clamp((Math.abs(x - pin.x) - clearance) / 5));
    if (!alpha) continue;
    ctx.globalAlpha = opacity * alpha;
    if (label) {
      ctx.font = label.length === 1 ? '10px Space, sans-serif' : '8px Space, sans-serif';
      ctx.fillStyle = deg === 0 ? amber : label.length === 1 ? white : '#c4d1d7';
      ctx.fillText(label, x, 26);
    } else fill(x, 21, 1, 3, '#becfd2aa');
  }
  ctx.globalAlpha = opacity;
  // The sight index and each pin stay within one 20-pixel band.
  let sight = white;
  for (const { x, stem, turn, id, letter, side, focus, threat, aid, supply: rounds, distance } of marks) {
    const tone = letter
      ? inkOf(side ?? null)
      : threat
        ? '#ff7769'
        : aid
          ? white
          : rounds
            ? '#9edaff'
            : focus
              ? '#85f8db'
              : amber;
    // The tail stands on the true bearing, also where two pins have parted.
    if (!turn) fill(stem, 29, 1, 3, tone);
    if (Math.abs(stem) < 2) sight = tone;
    compassPin(ctx, x, 22, tone, {
      ...{ id: letter ?? id, framed: focus, threat: !!threat, aid: !!aid },
      hollow: !focus && !aid && !rounds && (letter ? side !== 'ours' : distance > nearest),
    });
    if (turn && x === turn * span) {
      for (let y = -3; y <= 3; y++) fill(x + turn * (13 - Math.abs(y)) - 1, 22 + y, 2, 1, tone);
    }
  }
  for (let i = 0; i < 3; i++) fill(i - 2, 12 + i, 5 - i * 2, 1, sight);
  ctx.restore();
}
