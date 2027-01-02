// Use the room's exact labels as a lookup, never as public prose. The galaxy catalogue survives
// additions and reordering because the record keeps the permanent region key.
import { recruitCalls } from '../../shared/crew/recruitIdentity.ts';
import { tradeCalls } from '../../shared/crew/serviceCalls.ts';
import type { Sent, Sortie } from '../../shared/crew/sortie.ts';
import { siteAt } from '../../shared/rooms/rally.ts';
import { savedGame, SLOTS } from '../../shared/rooms/roomNames.ts';
import { PLACES, REGIONS } from '../../shared/war/galaxy.ts';
import { HOUR } from './limits.ts';

const orders = ['Defense', 'Operation', 'Expedition', 'Conquest'] as const;
export type Assignment = (typeof orders)[number];

export function assignment(value: unknown) {
  return orders.find((entry) => entry === value);
}

export function location(region: string) {
  if (!PLACES.has(region)) return;
  const { site, world } = siteAt(region);
  return site + ', ' + world;
}

const regions = new Map(REGIONS.map((region) => [location(region)!, region]));

export function battlefield(sortie: Pick<Sortie, 'objective' | 'place' | 'primary'>) {
  const order = assignment(sortie.objective);
  const region = regions.get(sortie.place);
  return order && region ? { order, region, primary: sortie.primary } : undefined;
}

const calls = new Set([...recruitCalls, ...Object.values(tradeCalls).flat()]);
const games = Array.from({ length: SLOTS }, (_unused, slot) => savedGame(slot));

// This record stays under the account. Two slots can have the same recruit serial and two recruits
// can have the same radio name. No surname, message or visible account identity enters the record.
interface Veteran {
  at: number;
  region: string;
  order: Assignment;
  member?: string;
  call?: string;
  deed?: keyof typeof lessons;
}

const lessons = {
  both: ' and my soldier helped each other',
  saved: ' helped my soldier',
  stood: ' held out alone',
  help: ' came to a squadmate’s aid',
  rescued: ' got help from my crew',
  carried: ' came home on someone’s shoulders',
  home: ' made it back',
  left: ' missed extraction',
};

function action(one: Sent, visitor: Sent): keyof typeof lessons {
  const raised = one.rescued.includes(visitor.id);
  const aided = visitor.rescued.includes(one.id);
  if (raised && aided) return 'both';
  if (raised) return 'saved';
  if (one.lastStand) return 'stood';
  if (one.rescued.length) return 'help';
  if (aided) return 'rescued';
  if (one.status === 'carried') return 'carried';
  return one.status === 'left' ? 'left' : 'home';
}

const impact = { both: 10, saved: 9, stood: 8, help: 7, rescued: 6, carried: 4, home: 2, left: 5 };

export function encounter(game: string, sortie: Sortie, visitor?: Sent): Veteran | undefined {
  const battle = battlefield(sortie);
  if (!battle || !visitor) return;
  const { order, region } = battle;
  const veteran: Veteran = { at: sortie.at, order, region };
  const slot = games.indexOf(game);
  if (slot < 0) return veteran;
  for (const soldier of sortie.team) {
    if (!/^s[a-z0-9]{1,7}-[a-z0-9]{1,7}$/.test(soldier.id) || !calls.has(soldier.call)) continue;
    const deed = action(soldier, visitor);
    if (!veteran.deed || impact[deed] > impact[veteran.deed]) {
      veteran.member = slot + '/' + soldier.id;
      veteran.call = soldier.call;
      veteran.deed = deed;
    }
  }
  return veteran;
}

// Recognize an individual only from their verified service number. Repeated rescues build rapport
// with this crew. The trust adjustment fades and cannot turn a failed extraction into a kept promise.
export function recognition(raw: string | undefined, seen: number, now: number) {
  if (!raw) return;
  const notes = JSON.parse(raw) as Veteran[];
  const current = notes.filter((item) => item.at === seen);
  // Equal timestamps cannot establish which of two different crews flew last.
  const latest = current.length === 1 ? current[0] : undefined;
  let lastSoldier: string | undefined;
  const place = latest && location(latest.region);
  const site = latest && place && assignment(latest.order) ? latest.order + ' at ' + place : undefined;
  // The pair can recognise a favourite place without identifying an
  // individual recruit. Equal timestamps count as one visit at most.
  let routine: string | undefined;
  if (site && latest) {
    const visits = notes.filter(
      (trip) =>
        trip.at <= now &&
        now - trip.at < 45 * 24 * HOUR &&
        trip.region === latest.region &&
        trip.order === latest.order,
    );
    if (new Set(visits.map((trip) => trip.at)).size >= 3)
      routine = 'We’ve flown ' + site + ' together at least three times.';
  }
  let highlight: Veteran | undefined;
  let best = -1;
  for (const item of notes) {
    if (!item.member || !item.call || !calls.has(item.call) || !item.deed || !Object.hasOwn(impact, item.deed))
      continue;
    const prior = notes.filter((entry) => entry.member === item.member && entry.call === item.call).length;
    const strength = impact[item.deed] + Math.min(3, prior - 1) - Math.max(0, now - item.at) / (28 * 24 * HOUR);
    if (strength > 0 && item === latest && site) lastSoldier = item.call;
    if (strength > 0 && strength > best) {
      best = strength;
      highlight = item;
    }
  }
  const result = { lastMission: seen, ...(site && { missionSite: site }), ...(lastSoldier && { lastSoldier }) };
  if (!highlight?.call || !highlight.deed) return { result, bonus: 0, routine };
  const spot = location(highlight.region);
  if (!spot) return { result, bonus: 0, routine };
  const soldier = highlight.call;
  const saves = notes.filter(
    (entry) =>
      entry.member === highlight.member &&
      entry.call === soldier &&
      (entry.deed === 'saved' || entry.deed === 'both') &&
      now - entry.at <= 90 * 24 * HOUR,
  );
  const lesson = soldier + lessons[highlight.deed] + ' at ' + spot + '.';
  return { result: { ...result, soldier, lesson }, routine, bonus: Math.min(8, Math.max(0, saves.length - 1) * 2) };
}
