// Presence belongs to the shared hourly watch. Polling, reconnects and the viewer's
// timezone cannot reroll a session. Times on the population curve are Eastern.
import { POPULATION } from '../../shared/commanders.ts';
import { LIVE } from '../../shared/minds/live.ts';
import { titles } from '../../shared/crew/titles.ts';
import { catalogueSize, almostSaved } from './commandGoals.ts';
import { objectives } from './commandAmbition.ts';
import type { Front } from '../../shared/war/war.ts';
import { slotOf, foundryOf } from './commandNames.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { roll, seedOf } from './commandTemper.ts';
import { greet, needRest } from './commandLife.ts';
import { sessionBias } from './commandTelemetry.ts';
import { rallyInterest } from './commandSociety.ts';
import { HOUR } from './limits.ts';

export type Session = [start: number, last: number, restUntil: number, boredom: number, catalogue?: number];
const catalogue = () => (titles.length * 10000 + catalogueSize) * 100 + Object.keys(objectives).length;
const daily = [
  235, 215, 200, 188, 182, 180, 184, 190, 200, 208, 217, 227, 238, 235, 230, 237, 246, 259, 271, 285, 296, 300, 291,
  270,
];
const eastern = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  hour: '2-digit',
  hourCycle: 'h23',
});
const week = 7 * 24;
const month = 4 * week;
const cycle = (n: number, modulus: number) => ((n % modulus) + modulus) % modulus;

function outlook(hour: number, fronts: readonly Front[]) {
  const parts = eastern.formatToParts(hour * HOUR);
  const local = Number(parts.find((entry) => entry.type === 'hour')!.value);
  const day = parts.find((entry) => entry.type === 'weekday')!.value;
  const weekend = day === 'Sat' || day === 'Sun';
  const alert = fronts.filter(
    (front) =>
      front.opened <= hour &&
      (front.ends === null || front.ends > hour) &&
      ((front.council && hour - front.opened < 4) ||
        (front.ends !== null && front.ends - hour <= 2 && Math.abs(front.bar - 0.5) < 0.15) ||
        (front.attacker === 'Lattice' && front.bar >= 0.9)),
  );
  const surge = alert.length ? 12 + Math.min(12, alert.length * 3) : 0;
  const target = daily[local]! + (weekend ? 6 : 0) + surge + (roll(hour * 7993) % 9) - 4;
  return { local, weekend, alert, catalogue: catalogue(), target: Math.min(300, Math.max(180, target)) };
}

// Fixed inclinations set the usual window. A little shared drift keeps friends in
// reach without putting an entire Company on exactly the same clock.
const styles = ['regular', 'regular', 'casual', 'dedicated', 'night', 'weekend', 'social', 'returning'] as const;
export const rhythm = (id: number) => styles[roll(seedOf(id) + 443) % styles.length]!;
function interest(id: number, record: RecordOfService, hour: number, sky: ReturnType<typeof outlook>, extra: number) {
  const seed = seedOf(id);
  const style = rhythm(id);
  const person = record.temper!;
  const [start, last, until, bored] = record.session ?? [hour, hour - 72, 0, 0];
  const away = hour - last;
  const duration = away === 1 ? hour - start : 0;
  const preferred = style === 'night' ? 1 + (seed % 5) : roll(slotOf(id) + 7) % 24;
  const drift = (roll(seed + Math.floor(hour / 24) * 47) % 5) - 2;
  const distance = Math.abs(cycle(sky.local - preferred - drift + 12, 24) - 12);
  const social = style === 'social';
  const free = style === 'weekend';
  const long = style === 'dedicated' || (free && sky.weekend);
  const casual = style === 'casual' || (free && !sky.weekend);
  const preferredLength = extra + sessionBias(record.losses > 0) + (long ? 6 : casual ? 2 : 4) + (seed % 2);
  const rally = sky.alert.some((front) => front.defender === foundryOf(id) || front.attacker === foundryOf(id));
  const goal = record.honours;
  const close = (!!goal && goal[4] > goal[3] && goal[4] - goal[3] <= 2) || almostSaved(record);
  // A new goal or collection gets one chance to rekindle a dormant career.
  // Only returning to a session acknowledges it. Reading a card does nothing.
  const novel = record.session?.[4] !== undefined && record.session[4] !== sky.catalogue;
  const repeating = record.pursuit && record.pursuit[9] >= 3 && record.pursuit[8] === hour % 24;
  // Long absences start only after a real session. A call for help can bring
  // some veterans back early. Exhaustion after a bad run still needs rest.
  const holiday =
    style === 'returning' &&
    record.session &&
    hour - (record.joined ?? 0) >= week &&
    cycle(hour + roll(seed + 121), month) < 24 * (5 + (seed % 11));
  const recalled =
    (rally && roll(seed + sky.alert[0]!.opened) % 3 === 0) || (novel && roll(seed + sky.catalogue) % 3 === 0);
  if (until > hour || (holiday && !recalled) || away === 2) return -1000 + (away % 24);
  let score = 100 - distance * 8 + (roll(seed + hour * 127) % 15);
  score += long ? 10 : casual ? -8 : 0;
  score += free ? (sky.weekend ? 18 : -8) : 0;
  score += rally ? 12 : 0;
  score += rallyInterest(record, hour);
  // A shared appointment matters only if the captain and the pilot still
  // serve together. It cannot displace a mission or shorten a break.
  const life = person.life;
  if (life?.meet?.[1] === hour && record.campaign?.leader === life.meet[0]) score += 58;
  if (life?.restUntil && life.restUntil <= hour) score += 32;
  if (life?.collector && close && !life.pause) score += 6;
  if (novel) score += recalled ? 45 : 10;
  score += repeating ? 12 : 0;
  score += Math.min(32, Math.floor(away / 12) * 7);
  score += Math.min(8, (person.spirit - 50) / 4) - person.fatigue / 6 - bored * 2;
  if (duration) {
    score += 22 + Number(close) * 10 + Number(person.flight !== undefined) * 8;
    score -= Math.max(0, duration - preferredLength + 1) * 20;
    if (duration >= preferredLength + 3) score -= 300;
  }
  if (record.joined !== undefined && hour - record.joined < 24 && !record.session) score += 36;
  return score + (social && !person.peers.length ? 5 : 0);
}

function companion(records: RecordOfService[], id: number, scores: number[], threshold: number) {
  const person = records[id]!.temper!;
  const mate = person.flight?.id;
  if (mate !== undefined && scores[mate]! >= threshold - 10) return 24;
  if (
    person.peers.some(
      (entry) => entry.trust >= 58 && entry.affinity >= 50 && entry.resentment < 20 && scores[entry.id]! >= threshold,
    )
  )
    return rhythm(id) === 'social' ? 24 : 5 + person.loyalty / 10;
  return 0;
}

// A finite subset of later entrants can eventually leave for good. Keep their
// service, possessions, contacts and ID. Live assignments are protected. So are founders, for as
// long as nobody says when they began: only ageing does (`LIVE`).
function retiring(id: number, row: RecordOfService, hour: number, founded: number | undefined) {
  const joined = id < POPULATION ? founded : row.joined;
  if (joined === undefined || hour - joined < 180 * 24 || row.sorties < 100) return false;
  const seed = seedOf(id);
  return (
    roll(seed + 927) % 40 === 0 &&
    hour - joined >= (180 + (roll(seed + 37) % 366)) * 24 &&
    row.order === 'Off duty' &&
    (row.temper!.spirit < 40 || (row.session?.[3] ?? 0) >= 5 || hour - joined >= 546 * 24)
  );
}

export function attendance(records: RecordOfService[], hour: number, leave: Set<string>, fronts: readonly Front[]) {
  const sky = outlook(hour, fronts);
  // At 500 the target consumes about eleven hours a day per founder. Scale
  // back to shorter sessions organically as the pool of available pilots grows.
  const extra = Math.max(0, Math.round(3000 / records.length) - 2);
  const scores: number[] = [];
  const pool: number[] = [];
  let attached = 0;
  // Stagger new absences. Even the initial roster needs enough pilots to
  // cover stations, existing commitments and the evening peak.
  let budget = Math.floor(records.length / 10);
  for (const row of records) if ((row.temper?.life?.restUntil ?? 0) > hour) budget--;
  // The first arrivals came a day after the founders.
  const arrived = LIVE.ageing ? records[POPULATION]?.joined : undefined;
  const founded = arrived === undefined ? undefined : arrived - 24;
  for (const [id, row] of records.entries()) {
    if (row.retired !== undefined) continue;
    if (leave.has('p' + id)) {
      attached++;
      greet(id, row, hour);
      row.session = [row.session?.[1] === hour - 1 ? row.session[0] : hour, hour, 0, 0, sky.catalogue];
      continue;
    }
    if (retiring(id, row, hour, founded)) {
      row.retired = hour;
      continue;
    }
    if ((row.temper?.life?.restUntil ?? 0) > hour) continue;
    if (budget > 0) {
      needRest(id, row, hour);
      if ((row.temper?.life?.restUntil ?? 0) > hour) {
        budget--;
        continue;
      }
    }
    pool.push(id);
    scores[id] = interest(id, row, hour, sky, extra);
  }
  const count = Math.max(0, sky.target - attached);
  const rank = (a: number, b: number) => scores[b]! - scores[a]! || a - b;
  pool.sort(rank);
  const cut = scores[pool[count - 1]!] ?? 0;
  // All friendship decisions see the same tentative roster.
  const bonuses = pool.map((id) => (scores[id]! > 0 ? companion(records, id, scores, cut) : 0));
  pool.forEach((id, i) => {
    scores[id] = scores[id]! + bonuses[i]!;
  });
  pool.sort(rank);
  const selected = pool.slice(0, count);
  for (const id of selected) {
    const row = records[id]!;
    greet(id, row, hour);
    const old = row.session;
    const back = old?.[1] === hour - 1;
    const grind =
      back &&
      row.acted === hour - 1 &&
      row.pursuit &&
      row.pursuit[7] >= 3 &&
      row.front.startsWith(row.pursuit[6] + '/');
    const boredom = Math.max(0, Math.min(8, (old?.[3] ?? 0) + (grind ? 1 : back ? 0 : -1)));
    const frustrated = row.losses >= 2 || row.temper!.spirit < 23;
    const spent = row.temper!.fatigue >= 72 || boredom >= 6;
    const until = frustrated || spent ? hour + 2 + (roll(seedOf(id) + hour) % (spent ? 30 : 8)) : 0;
    row.session = [back ? old[0] : hour, hour, until, boredom, sky.catalogue];
  }
  return selected.sort((a, b) => a - b);
}

// Whole watches at the vessel and shorter breaks between sorties are distinct.
// A short break is evaluated only for an unassigned pilot. A minute passing
// cannot abandon a deployment, cancel a meeting on duty or award another run.
export function respite(id: number, row: RecordOfService, hour: number, minute: number) {
  if (!row.session || row.session[0] === hour || row.session[1] !== hour) return false;
  const key = roll(seedOf(id) + hour * 547);
  const idle = key % 100 < (row.temper!.fatigue >= 50 ? 18 : 5);
  if (!minute || idle) return idle;
  const start = 4 + (roll(key + 101) % 40);
  return key % 3 === 0 && minute >= start && minute < start + 5 + (roll(key + 241) % 11);
}
