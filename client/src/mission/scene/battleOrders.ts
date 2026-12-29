// Signals use the host's incident clock. Do not restart a warning when switching seats or reconnecting.
import { battles, beachheadPost, calls, fleetfall, incidents, phases, roles } from '../../platform/battle.ts';
import { letters } from '../../platform/postMark.ts';
import type { ConquestState } from '../../rules/operation.ts';
import type { Position } from '../ordnance/observer.ts';
import { hullGap } from '../repairs.ts';

type Fight = ConquestState<unknown>;

export function duty(fight: Fight, n: number) {
  const f = fight.theater;
  if (!f) return n === fight.armour.pool?.post ? 'Motor pool' : '';
  const name = roles[f.roles[n]!]!;
  if (f.damaged & (1 << n)) return name + ' offline';
  if (f.event === 5) return name + ' dark';
  const holder = fight.posts[n]?.holder;
  const siege = f.variant === 2 && n === 4 && holder === 'theirs';
  if (siege || (holder && f.scars & (1 << (n + (holder === 'ours' ? 0 : 5))))) return name + ' fortified';
  return name;
}

/** Mirrors Conquest::locked. An incident changes urgency, never who can take a flag. */
export function locked(fight: Fight, n: number) {
  const f = fight.theater;
  if (f?.variant === 1) return !f.counter && n > f.sector;
  if (f?.variant !== 2 || n !== 4) return false;
  if (f.counter !== undefined) return !f.counter;
  if (fight.posts[n]?.holder === 'ours') return false;
  return ![1, 3].every((i) => fight.posts[i]?.holder === 'ours' && fight.posts[i]?.hold === 1);
}

const includes = (mask: number | undefined, n: number) => !!((mask ?? 0) & (1 << n));
const posts = (mask: number, any = false) => {
  const list = [...letters].filter((_, i) => includes(mask, i));
  if (!any || list.length < 2) return list.join(', ');
  return list.slice(0, -1).join(', ') + ' or ' + list.at(-1);
};

function beachhead(fight: Fight) {
  const f = fight.theater;
  if (f?.variant !== 3 || f.beachhead || f.counter || fight.t >= 90) return;
  return f.required ? beachheadPost(fight.attacks) : 1;
}

export function postAdvice(fight: Fight, n: number) {
  if (locked(fight, n)) return 'Locked';
  if (fight.theater && fight.theater.blocked & (1 << n)) return 'Clear the Lattice';
  const post = fight.posts[n]!;
  if (post.holder === 'theirs') return 'Enemy post';
  const f = fight.theater;
  if (post.holder === 'ours' && includes(f?.required, n)) {
    if (post.near[1]) return 'Clear enemies';
    if (post.hold === 1 && includes(f?.rally, n) && !f?.present) return 'Rally here';
  }
  return !post.holder ? 'Open post' : post.hold < 1 ? 'Defend it' : 'Yours';
}

export function priority(fight: Fight, n: number) {
  const f = fight.theater;
  if (!f) return 0;
  if (locked(fight, n)) return -3;
  if (f.event === 2 && n === f.target && fight.t < f.started + fleetfall.delay) return -3;
  if (f.required) {
    if (n === beachhead(fight)) return 5;
    if (includes(f.required, n)) {
      const post = fight.posts[n]!;
      if (post.holder !== 'ours' || post.hold < 1 || post.near[1] || includes(f.blocked, n)) return 4;
      if (!f.present && includes(f.rally, n)) return 3;
      return 1;
    }
    return f.event && f.event !== 5 && n === f.target ? 1 : 0;
  }
  if (f.event && f.event !== 5 && n === f.target) return 1;
  switch (f.variant) {
    case 1:
      return n === f.sector ? 2 : 0;
    case 2:
      if (!locked(fight, 4)) return n === 4 ? 2 : 0;
      return n === 1 || n === 3 ? 1 : 0;
    case 3:
      return n === 1 && !f.beachhead && fight.t < 90 ? 2 : n >= 1 && n <= 3 ? 1 : 0;
    case 4:
      return n === 2 ? 2 : n === 4 ? -1 : 0;
    default:
      return 0;
  }
}

// The room transmits a ground position without altitude. Use its horizontal safety circle
// for evacuation, including the near end of a hull whose driver is outside the circle.
export function fleetImpact(fight: Fight | null | undefined, player: Position) {
  const f = fight?.theater;
  if (!fight || !f || f.event !== 2 || fight.won !== null || fight.outcome) return;
  const left = f.started + fleetfall.delay - fight.t;
  if (left <= 0 || left > fleetfall.delay) return;
  const gap = player.hull ? hullGap(player.hull, f) : Math.hypot(player.x - f.x, player.z - f.z);
  return {
    x: f.x,
    z: f.z,
    gap,
    left,
    radius: fleetfall.radius,
    side: 'theirs' as const,
    danger: gap < fleetfall.radius,
    progress: 1 - left / fleetfall.delay,
    label: `Fleetfall ${letters[f.target]} · ${Math.ceil(left)}s`,
  };
}

export function signal(fight: Fight): string {
  const f = fight.theater;
  if (!f || !f.event) return '';
  const letter = letters[f.target];
  if (f.event === 2) {
    const seconds = Math.ceil(f.started + fleetfall.delay - fight.t);
    return seconds > 0
      ? `Fleetfall ${letter} · Clear ${fleetfall.radius} m · ${seconds}s`
      : `Impact at ${letter} · Send engineers`;
  }
  if (f.event === 5 || f.event === 7 || f.event === 8) return calls[f.event]!;
  return `${calls[f.event]} at ${letter}`;
}

export function objective(fight: Fight): string {
  const f = fight.theater;
  if (!f) return '';
  const left = (seconds: number) => Math.max(0, Math.ceil(seconds - f.held)) + 's';
  const landing = beachhead(fight);
  if (landing !== undefined) return `Take ${letters[landing]} · Wave lost in ${Math.ceil(90 - fight.t)}s`;
  if (f.required && f.rally && f.duration) {
    const targets = posts(f.required);
    if (!f.secured) return (f.counter ? 'Counterattack · Secure ' : 'Secure ') + targets;
    if (!f.present) return `Move squad to ${posts(f.rally, true)} · ${left(f.duration)}`;
    return `${f.counter ? 'Counterattack · Defend' : 'Hold'} ${targets} · ${left(f.duration)}`;
  }
  switch (f.variant) {
    case 1:
      return `Secure ${letters[f.sector]} · Hold ${left(8)}`;
    case 2:
      return locked(fight, 4) ? 'Take B and D to unlock E' : 'Secure E · Hold ' + left(10);
    case 3:
      return 'Hold B, C and D · ' + left(12);
    case 4:
      return 'Hold A, C and either B or D · ' + left(15);
    default:
      return `${battles[f.variant]!.name} · ${phases[f.phase]}`;
  }
}

export function rallyHint(fight: Fight): string {
  const rally = fight.theater?.rally;
  return rally ? `Keep one squad member at ${posts(rally, true)}.` : '';
}

export function transmission(fight: Fight): string {
  const f = fight.theater;
  if (!f || !f.event) return '';
  const elapsed = fight.t - f.started;
  if (f.event === 2 && elapsed <= fleetfall.delay) return signal(fight);
  if (elapsed < 3) return `${fight.ours} · ${incidents[f.event]}`;
  if (elapsed < 8 || elapsed % 15 < 3) return signal(fight);
  return '';
}
