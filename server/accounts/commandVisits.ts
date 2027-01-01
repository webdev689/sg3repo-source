// Only the current errand and its public destination go to the existing Court walker.
// Keep the reason server-side and derive visits from the watch, never per viewer.
import { onCourt, type Pilot } from '../../shared/commanders.ts';
import type { RecordOfService } from './commandPopulation.ts';
import { motivation, recentLoss } from './commandAmbition.ts';
import { regularFlight } from './commandTrends.ts';
import { roll } from './commandTemper.ts';
import { HOUR } from './limits.ts';

const services = new WeakMap<Pilot, RecordOfService>();
export function posted(person: Pilot, record: RecordOfService) {
  services.set(person, record);
  return person;
}

const [market, recruit, relay, rest, meet, memorial, depart] = onCourt as [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];
const occupied = (task: string) =>
  ['On station', 'On attachment', 'Standing by', 'Taking a break', 'Retired'].includes(task);
const leg = 117;
const period = 6 * leg;
type Visit = { pilot: Pilot; clock: number; leg: number; pair?: number; side?: number; loss: boolean };

function bestFriend(row: RecordOfService) {
  let friend: number | undefined;
  let best = 0;
  for (const peer of row.temper?.peers ?? []) {
    if (peer.resentment >= 20 || peer.trust < 58 || peer.affinity < 50) continue;
    const score =
      peer.trust + peer.affinity - 2 * peer.resentment + Number(!!row.campaign?.partners.includes(peer.id)) * 20;
    if (score > best) {
      best = score;
      friend = peer.id;
    }
  }
  return friend;
}

// A receipt can arrive after its own hour has ended. Wait for the first free watch
// and record it before the checkpoint. Reopening a page cannot repeat the visit.
export function scheduleFarewell(record: RecordOfService, hour: number) {
  const loss = recentLoss(record, hour);
  if (!loss) {
    delete record.farewell;
    return;
  }
  if (record.farewell?.[0] === loss[0] || record.order === 'Off duty' || occupied(record.order)) return;
  record.farewell = [loss[0], hour];
}

function route(pilot: Pilot, now: number, partner?: Pilot): Visit | undefined {
  if (!pilot.online || occupied(pilot.task)) return;
  const row = services.get(pilot);
  const hour = Math.floor(now / HOUR);
  const loss = row && recentLoss(row, hour);
  // Close friends arrange one shared stop. A scheduled meeting takes precedence over
  // independent leisure, but neither can take somebody away from a station or mission.
  const pair = partner && roll(Math.min(pilot.seed, partner.seed) ^ Math.max(pilot.seed, partner.seed));
  const seed = pair ?? pilot.seed;
  const offset = seed % period;
  const step = Math.floor((now / 1000 + offset) / leg);
  const clock = Math.floor(step / 6);
  const visitHour = row?.farewell?.[1] ?? loss?.[0];
  const grieving = !!loss && visitHour !== undefined && Math.floor((visitHour * 3600 + offset) / period) + 1 === clock;
  const resting = pilot.task === 'Refitting' || (row?.temper?.fatigue ?? 0) >= 60;
  const interval = pair !== undefined ? 9 : resting ? 7 : row?.crew.length === 0 ? 6 : 11;
  if (!grieving && (clock + roll(seed + 83)) % interval !== 0) return;
  const visit: Visit = { pilot, clock, leg: step % 6, loss: grieving };
  if (partner && pair !== undefined) {
    const other = services.get(partner);
    const usual = row && regularFlight(row, hour);
    const theirs = other && regularFlight(other, hour);
    const meeting =
      usual &&
      theirs &&
      usual.place === theirs.place &&
      usual.partners.length === theirs.partners.length &&
      usual.partners.every((id, i) => id === theirs.partners[i]) &&
      usual.partners.includes(Number(pilot.id.slice(1))) &&
      usual.partners.includes(Number(partner.id.slice(1)));
    visit.pair = meeting ? usual.place : pair;
    visit.side = Number(pilot.seed > partner.seed);
  }
  return visit;
}

function errand(visit: Visit, together: boolean) {
  const { pilot, clock, leg, loss, pair, side } = visit;
  const record = services.get(pilot);
  const book = record?.pursuit;
  const tired = pilot.task === 'Refitting' || (record?.temper?.fatigue ?? 0) >= 60;
  const vacant = record && record.crew.length < 4;
  const scarce = record?.campaign?.stock === 0 || (book?.[10] ?? 0) > 55;
  const purpose = record && motivation(record);
  const provision = vacant ? recruit : scarce || purpose?.reserve ? market : relay;
  const social = together ? meet : rest;
  let task: string;
  if (leg === 5) task = depart;
  else if (together && leg === 2) task = meet;
  else if (loss) task = [memorial, rest, social, vacant ? recruit : relay, scarce ? market : rest][leg]!;
  else if (tired) task = [rest, rest, social, provision, rest][leg]!;
  else {
    const work = purpose?.chart || (record?.wishes?.[0] && record.wishes[1] >= 32) ? relay : provision;
    const leisure = [rest, relay, market][roll(pilot.seed + clock) % 3]!;
    task = [work, leisure, social, provision, rest][leg]!;
  }
  const destination =
    task === meet && pair !== undefined ? (pair % 9) * 2 + side! : task === rest ? book?.[12] : undefined;
  return { ...pilot, task, planet: 'Raum', listing: '', ...(destination !== undefined && { courtStop: destination }) };
}

export function locations(people: Pilot[], planet: string, now: number, courtCopy: number, orbitCopy: number) {
  const orbit: Pilot[] = [];
  const port = planet.toLowerCase();
  const eligible = new Map<string, Pilot>();
  const invitations = new Map<Pilot, string>();
  for (const person of people) {
    if (!person.online || occupied(person.task)) continue;
    eligible.set(person.id, person);
    const row = services.get(person);
    const friend = row && bestFriend(row);
    if (friend !== undefined) invitations.set(person, 'p' + friend);
  }
  const visits: Visit[] = [];
  for (const person of people) {
    if (!person.online) continue;
    const mate = eligible.get(invitations.get(person) ?? '');
    const visit = route(person, now, mate && invitations.get(mate) === person.id ? mate : undefined);
    if (visit) visits.push(visit);
    else if (person.planet.toLowerCase() === port) orbit.push(person);
  }
  // Group a pair within the same copy. Partners on different duties have no phantom meeting.
  const pages: Visit[][] = [[]];
  const handled = new Set<Pilot>();
  for (const visit of visits) {
    if (handled.has(visit.pilot)) continue;
    const friend =
      visit.pair === undefined
        ? undefined
        : visits.find((visitor) => visitor.pilot.id === invitations.get(visit.pilot) && visitor.pair === visit.pair);
    if (pages.at(-1)!.length + (friend ? 2 : 1) > 14) pages.push([]);
    pages.at(-1)!.push(visit);
    if (friend) {
      pages.at(-1)!.push(friend);
      handled.add(friend.pilot);
    }
  }
  const page = pages[Math.max(0, courtCopy - 1)] ?? [];
  const court = page.map((visitor) =>
    errand(
      visitor,
      visitor.pair !== undefined && page.some((other) => other.pilot.id === invitations.get(visitor.pilot)),
    ),
  );
  const berth = Math.max(0, orbitCopy) * 36;
  return { court, orbit: orbit.slice(berth, berth + 36) };
}
