// A watch is an hour of campaign time. Crews that nobody is watching use this clock, never a room or a login.
import { challenges, type Pilot, POPULATION, validPilot } from '../../shared/commanders.ts';
import { careerOf, hardestAt } from '../../shared/crew/commanderCareer.ts';
import { FACTIONS } from '../../shared/war/territory.ts';
import { PLANETS } from '../../shared/war/galaxy.ts';
import { begin, type Front, type War } from '../../shared/war/war.ts';
import { pilotResult } from './commandMemory.ts';
import { agePeers, confer, debrief, heardRadio, outlook } from './commandPeers.ts';
import {
  disposition,
  learned,
  nextWatch,
  pace,
  returned,
  risk,
  roll,
  seedOf,
  type Temper,
  trait,
} from './commandTemper.ts';
import type { Db, Statement } from './database.ts';
import { HOUR } from './limits.ts';

export { POPULATION, roll };

const calls = [
  'Harrow Mott Vale Pike Ward Locke Mercer Yates Reed Calder Roan Quinn Holt Ames Keene Hayes Crowe Finch Vega Shore',
  'Voss Moss Boone Dyer Price Gray Rivers Hart Rowe North Wynn Ellis Hale Rook Carr Kane Mack Ford Nash Byrne',
  'Frost Webb Kade Blair Lark Marr Wolf Dawes Doyle Fisk Finchley West Keel March Rios Flint Cross Hunt Day Sato',
  'Mori Moon Park Chen Patel Ramos Wells Beck Yu Grant Flynn Singh Brooks Rhee Page Shaw Bell Diaz Monroe Kaur',
  'Ash Raines Pratt Quinnell Wren Wellsley Dale Hayeson Mossley Lin Haigh Kent Doyleby Cox Walsh Dunn Oakes Lane Cole Young',
].flatMap((group) => group.split(' '));
const handles =
  'Viper Glass Alloy Static Stone Soft Tin Red Pale Odd Wild Cold Milk Iron High Rust Echo Deep Low Neon'.split(' ');
const tails = 'Fox Wire Moon Moss Finch Tide Bell Mile Sun Star Ice Ash Knife Sea Lark Dawn Hook Bolt Jack Radio'.split(
  ' ',
);

function callsign(tag: number) {
  const root = calls[tag % calls.length]!;
  if (tag < 100) return root;
  if (tag < 200) return root + (roll(tag) % 100);
  if (tag < 300) return String.fromCharCode(65 + (roll(tag) % 26)) + '_' + root;
  const index = ((tag - 300) * 137) % 400;
  return handles[index % handles.length]! + tails[Math.floor(index / handles.length)]!;
}
// Let a chat poll recognize a call without projecting all 500 service records.
export const pilotNames = new Set(Array.from({ length: POPULATION }, (_unused, tag) => callsign(tag).toLowerCase()));

const first =
  'Iron Red Black Cold White Far High Long Pale Last Lone Dry Silver Lost Quiet Blue Low Old Broken Late Deep Silent Bitter Open Loneward'.split(
    ' ',
  );
const last =
  'Dawn Road Bell Rain Light Shore Hand Mile Gate Sky Tide Signal Hill Run Watch Wake Star Post Salt Ash'.split(' ');
const callsigns = 'Rook Lantern Weir Line Sable Archer Stone Gale Drift North Kite Lancer Hound Copper Timber'.split(
  ' ',
);
const groups = [
  'Salt Company',
  'Home Guard',
  'Third Watch',
  'Night Freight',
  'Nine Bells',
  'The Ferrymen',
  'Tern Volunteers',
  'Heavy Weather',
  'Long Patrol',
  'Firebreak',
  'Foundry Detail',
  'Westbound',
  'The Tenders',
  'Dawn Shift',
  'Signal Hill',
  'Dead Reckoning',
  'Northbound',
  'Far Shore',
  'Iron Line',
  'First Light',
];
const jobs = ['Medic', 'Scout', 'Gunner', 'Engineer'] as const;
const stops = ['raum', ...PLANETS.keys()];

export interface RecordOfService {
  temper?: Temper;
  xp: number;
  bank: number;
  kit: number;
  modules: number;
  sorties: number;
  wins: number;
  // Each slot holds the recovery hour, experience and enlistment number of one of the commander's crew.
  crew: [number, number, number][];
  partner: number;
  trust: number;
  front: string;
  order: string;
  acted: number;
  losses: number;
  patrol: string;
}

function enlisted(index: number): RecordOfService {
  const seed = roll(index + 809);
  const sorties = roll(seed) % 242;
  return {
    xp: sorties * (72 + (seed % 170)),
    bank: seed % 970,
    kit: Math.floor(sorties / 52),
    modules: Math.min(9, Math.floor(sorties / 29)),
    sorties,
    wins: Math.floor(sorties * (0.41 + (seed % 41) / 100)),
    crew: Array.from({ length: 4 }, (_unused, slot) => [0, Math.floor(sorties / (slot + 3)), slot]),
    partner: index ^ 1,
    trust: 0,
    front: '',
    order: 'In reserve',
    acted: -1,
    losses: 0,
    patrol: '',
  };
}

const slotOf = (index: number) => Math.floor(index / 4);
const nameOf = (index: number) => callsign((index * 127 + 191) % POPULATION);
const foundryOf = (index: number) => FACTIONS[slotOf(index) % FACTIONS.length]!;
const station = (index: number) => stops[index % stops.length]!;
const groupOf = (index: number) => groups[slotOf(index) % groups.length]!;
const awake = (index: number, hour: number) =>
  (hour + roll(slotOf(index) + 7) + (index % 4)) % 24 < 12 + (seedOf(index) % 7);

function posting(index: number, hour: number, fronts: readonly Front[], lastSite: string, person: Temper) {
  const pledge = foundryOf(index);
  const wing = slotOf(index);
  let target: Front | undefined;
  let best = -1;
  for (const [site, front] of fronts.entries()) {
    const { attacker, defender, bar, region } = front;
    if (attacker && attacker !== 'Lattice' && attacker !== pledge && defender !== pledge) continue;
    const urgency = defender === pledge ? bar : 1 - bar;
    const defense = person.goal === 'Hold the line' && defender === pledge ? 20 : 0;
    const priority = defense + (front.council ? 14 : 0) + (lastSite === region ? 16 : 0) + urgency * 28;
    const choice = priority + (roll(wing * 31 + Math.floor(hour / 3) * 73 + site * 281) % 75);
    if (choice > best) [best, target] = [choice, front];
  }
  return target;
}

function grade(index: number, record: RecordOfService) {
  const ceiling = hardestAt(careerOf(record.xp).level);
  const danger = risk(disposition(index, record));
  return Math.max(0, Math.min(ceiling, 1 + danger + Math.floor(record.kit / 2) - Number(record.losses > 0)));
}

function develop(record: RecordOfService, success: boolean, level: number, injury = false) {
  learned(record.temper!, success, level, injury);
  const pay = success ? 145 + 62 * level : 38;
  record.sorties++;
  record.wins += Number(success);
  record.xp += pay;
  record.bank += pay;
  record.losses = success ? 0 : record.losses + 1;
  const cost = 520 * (record.kit + 1);
  if (record.kit < 4 && record.bank >= cost) {
    record.bank -= cost;
    record.kit++;
  } else if (record.modules < 9 && record.bank >= 850) {
    record.bank -= 850;
    record.modules++;
  }
}

// Assign stations and refits before counting a partner as present. Someone who is online but
// serving elsewhere gives no combat bonus, shared memory or new trust to their regular wingmate.
function available(index: number, record: RecordOfService, hour: number, leave: Set<string>) {
  nextWatch(index, record, hour);
  agePeers(record, hour, (id) => foundryOf(index) === foundryOf(id));
  record.front = '';
  if (record.patrol) record.order = 'On station';
  else if (leave.has('p' + index)) record.order = 'On attachment';
  else if (!awake(index, hour)) record.order = 'Off duty';
  else if (
    record.crew.every(([due]) => due > hour) ||
    (record.losses > 1 && roll(seedOf(index) + hour * 43) % 3 !== 0)
  ) {
    record.order = 'Refitting';
    record.losses = 0;
  } else {
    record.order = 'On patrol';
    return true;
  }
  return false;
}

function deploy(
  index: number,
  record: RecordOfService,
  hour: number,
  target: Front,
  order: string,
  level: number,
  mate?: number,
) {
  record.front = target.region;
  record.order = order;
  record.acted = hour;
  const ready = record.crew.filter(([due]) => due <= hour);
  const train = record.temper!.goal === 'Train the crew' && level < 3;
  const soldier = ready.sort((a, b) => (train ? a[1] - b[1] : b[1] - a[1]))[0]!;
  const advantage = mate === undefined ? 0 : 5 + (mate === record.partner ? Math.min(record.trust, 6) : 0);
  const skill = Math.min(15, soldier[1]) + record.kit * 3;
  return { index, record, soldier, chance: 63 + advantage + skill - level * 9 };
}

function returnHome(flight: ReturnType<typeof deploy>, hour: number, level: number, success: boolean) {
  const { index, record, soldier } = flight;
  const rollCall = roll(seedOf(index) + hour * 43);
  const danger = roll(rollCall + 29) % 100;
  const injury = danger < (success ? 5 : 35);
  develop(record, success, level, injury);
  soldier[1] += success ? 2 : 1;
  if (injury) soldier[0] = hour + 1 + (rollCall % 5);
  if (!success && danger < 6) {
    soldier[0] = hour + 2;
    soldier[1] = 0;
    soldier[2] += 4;
    record.bank = Math.max(0, record.bank - 120);
  }
}

function dispatch(records: RecordOfService[], hour: number, fronts: readonly Front[], ready: Set<number>) {
  for (const index of ready) {
    const record = records[index]!;
    const person = record.temper!;
    const candidate = person.flight?.id ?? record.partner;
    const mate = records[candidate]!;
    const other = mate.temper!;
    const pairing =
      ready.has(candidate) &&
      foundryOf(index) === foundryOf(candidate) &&
      person.goal !== 'Regroup' &&
      other.goal !== 'Regroup';
    const planned = pairing && person.flight?.id === candidate && other.flight?.id === index;
    if (!planned && roll(seedOf(index) + hour * 43) % 100 >= pace(index, person)) continue;
    const willing =
      !person.flight &&
      !other.flight &&
      mate.partner === index &&
      !person.peers.some((peer) => peer.id === candidate && peer.resentment >= 32) &&
      !other.peers.some((peer) => peer.id === index && peer.resentment >= 32) &&
      roll(hour * 313 + index) % 100 < 10 + record.trust * 3 + other.loyalty / 4;
    const together = planned || (pairing && willing);
    const target = posting(index, hour, fronts, records[slotOf(index) * 4]!.front, person);
    if (!target) continue;
    const contest = target.attacker && target.attacker !== 'Lattice';
    const kind = ['Defense', 'Operation', 'Expedition'][roll(slotOf(index) + hour) % 3]!;
    const order = contest ? 'Conquest' : kind;
    // A pair shares the objective, difficulty and receipt-free outcome. Injuries and lessons are personal.
    const level = together ? Math.min(grade(index, record), grade(candidate, mate)) : grade(index, record);
    const lead = deploy(index, record, hour, target, order, level, together ? candidate : undefined);
    const support = together ? deploy(candidate, mate, hour, target, order, level, index) : undefined;
    const chance = support ? (lead.chance + support.chance) / 2 : lead.chance;
    const success = roll(hour * 7919 + slotOf(index) * 4) % 100 < chance;
    returnHome(lead, hour, level, success);
    ready.delete(index);
    if (support) {
      returnHome(support, hour, level, success);
      ready.delete(candidate);
      debrief(records, index, candidate, hour);
      debrief(records, candidate, index, hour);
    }
  }
}

export function advance(records: RecordOfService[], hour: number, fronts: readonly Front[], leave: Set<string>) {
  // Rotate a pair of duty watches through each system. They have a single posting, including
  // while the room is empty. A pilot on patrol cannot also earn an off-screen combat victory.
  const roster = [...records.keys()].filter((index) => awake(index, hour) && !leave.has('p' + index));
  const base = roll(hour + 107) % Math.max(1, roster.length);
  for (const record of records) record.patrol = '';
  for (let offset = 0; offset < Math.min(roster.length, stops.length * 2 + 12); offset++) {
    const index = roster[(base + offset) % roster.length]!;
    records[index]!.patrol = offset < stops.length * 2 ? station(offset) : 'raum';
  }
  const ready = new Set<number>();
  for (const [index, record] of records.entries()) {
    if (available(index, record, hour, leave)) ready.add(index);
  }
  dispatch(records, hour, fronts, ready);
  confer(records, roster, hour, foundryOf);
  return records;
}

export const startWatch = () =>
  Array.from({ length: POPULATION }, (_unused, index) => {
    const record = enlisted(index);
    disposition(index, record);
    return record;
  });

interface Archive {
  last_seq: number;
  last_talk: number;
  hour: number;
  body: string;
}

interface Report {
  seq: number;
  pilot: string;
  won: number;
  result: string | null;
}

interface Exchange {
  seq: number;
  pilot: string;
  peer: string;
  topic: string;
  at: number;
}

// A backlog can outgrow a single D1 response. Page it up to the same snapshot for both
// queues so new activity cannot extend a watch while it is being processed.
async function replay<Item extends { seq: number }>(
  query: Statement,
  cursor: number,
  through: number,
  apply: (item: Item) => void,
) {
  while (cursor < through) {
    const { results } = await query.bind(cursor, through, 256).all<Item>();
    if (!results.length) break;
    for (const item of results) apply(item);
    cursor = results.at(-1)!.seq;
  }
  return cursor;
}

// A cold worker reads one compact checkpoint. Only the first read after the turn of the hour writes it.
let cache: { database: Db; hour: number; records: RecordOfService[] } | undefined;
export async function population(database: Db, now: number) {
  const hour = Math.floor(now / HOUR);
  if (cache?.database === database && cache.hour >= hour) return cache.records;
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await database
      .prepare('SELECT hour, body, last_seq, last_talk FROM command_population WHERE id = 1')
      .first<Archive>();
    const records = row ? (JSON.parse(row.body) as RecordOfService[]) : startWatch();
    if (row) records.forEach((record, index) => disposition(index, record));
    if (!row || row.hour < hour) {
      const previous = row?.hour ?? hour - 1;
      const [map, attached, queued] = await database.batch<{
        body: string;
        pilot: string;
        reports: number;
        talks: number;
      }>([
        database.prepare('SELECT body FROM war WHERE id = 1'),
        database
          .prepare(
            `SELECT pilot FROM command_duty WHERE until > ?1 UNION
          SELECT value AS pilot FROM command_flights, json_each(command_flights.pilots) WHERE until > ?1`,
          )
          .bind(now),
        database.prepare(`SELECT coalesce((SELECT max(seq) FROM command_sorties), 0) AS reports,
          coalesce((SELECT max(seq) FROM command_conversations), 0) AS talks`),
      ]);
      const war = map?.results[0]?.body;
      const fronts = war ? (JSON.parse(war) as War).fronts : begin(hour).fronts;
      const leave = new Set(attached?.results.map(({ pilot }) => pilot));

      // Do not generate months of missions against one stale frontier following an extended outage.
      for (let tick = Math.max(previous + 1, hour - 23); tick < hour; tick++) advance(records, tick, fronts, leave);
      // Apply each confirmed result and completed exchange once, after catch-up. Never replay
      // a conversation from an incomplete room transcript or give it credit in an earlier watch.
      const pending = queued!.results[0]!;
      const lastSeq = await replay<Report>(
        database.prepare(
          'SELECT seq, pilot, won, result FROM command_sorties WHERE seq > ?1 AND seq <= ?2 ORDER BY seq LIMIT ?3',
        ),
        row?.last_seq ?? 0,
        pending.reports,
        (report) => {
          if (!validPilot(report.pilot)) return;
          const record = records[Number(report.pilot.slice(1))]!;
          const result = pilotResult(report.result);
          develop(record, !!report.won, result?.level ?? 1);
          if (result) returned(record.temper!, result);
        },
      );
      const lastTalk = await replay<Exchange>(
        database.prepare(
          'SELECT seq, pilot, peer, topic, at FROM command_conversations WHERE seq > ?1 AND seq <= ?2 ORDER BY seq LIMIT ?3',
        ),
        row?.last_talk ?? 0,
        pending.talks,
        ({ pilot, peer, topic, at }) => {
          if (validPilot(pilot) && validPilot(peer) && pilot !== peer)
            heardRadio(records, Number(pilot.slice(1)), Number(peer.slice(1)), topic, Math.floor(at / HOUR));
        },
      );
      advance(records, hour, fronts, leave);
      // A new archive may only insert. Matching the artificial previous hour on conflict
      // would overwrite a real checkpoint if two cold requests straddled the hour.
      const write = await database
        .prepare(
          `INSERT INTO command_population (id, hour, body, last_seq, last_talk) VALUES (1, ?1, ?2, ?4, ?5)
         ON CONFLICT (id) DO UPDATE SET hour = ?1, body = ?2, last_seq = ?4, last_talk = ?5 WHERE hour = ?3`,
        )
        .bind(hour, JSON.stringify(records), row?.hour ?? null, lastSeq, lastTalk)
        .run();
      if (!write.meta.changes) continue;
    }
    const savedHour = Math.max(row?.hour ?? hour, hour);
    if (cache?.database === database && cache.hour > savedHour) return cache.records;
    cache = { database, hour: savedHour, records };
    return records;
  }
  throw Error('Population changed during the watch.');
}

export const onCourt = [
  'Visiting the market',
  'Recruiting',
  'Checking Sol Relay',
  'On leave',
  'Returning to ship',
  'Meeting the squad',
  'Paying respects',
];
const deck = ['Checking equipment', 'At the chart', 'Standing by', 'At the pads'];
const cycle = (seed: number, now: number) => Math.floor((now / 1000 + (seed % 241)) / 117);

export function pilot(index: number, record: RecordOfService, now: number): Pilot {
  const seed = seedOf(index);
  const tag = (index * 127 + 191) % POPULATION;
  const name = callsign(tag);
  const level = careerOf(record.xp).level;
  const wing = slotOf(index);
  const home = index % 5 === 0 ? 'raum' : station(index);
  const port = (record.patrol || record.front.split('/')[0] || home).toLowerCase();
  const online = record.order !== 'Off duty';
  const open = online && record.front && roll(wing + Math.floor(now / 600000)) % 4 === index % 4;
  const points = record.modules;
  const modules = Math.floor((points + 2) / 3) + 4 * Math.floor((points + 1) / 3) + 16 * Math.floor(points / 3);
  return {
    id: 'p' + index,
    seed,
    name,
    level,
    pledge: foundryOf(index),
    vessel: first[tag % first.length]! + ' ' + last[Math.floor(tag / first.length)]!,
    role: jobs[(index + roll(wing)) % 4]!,
    trait: trait(index, disposition(index, record)),
    mind: outlook(record.temper!, nameOf, Math.floor(now / HOUR)),
    union: groupOf(index),
    task: record.order,
    planet: port[0]!.toUpperCase() + port.slice(1),
    online,
    sorties: record.sorties,
    wins: record.wins,
    modules,
    kit: record.kit,
    wing: callsigns[wing % callsigns.length]! + ' ' + (Math.floor(wing / callsigns.length) + 1),
    listing: open ? record.order + ' · ' + challenges[grade(index, record)]! : '',
  };
}

export function aboard(shipmate: Pilot, now: number, planet: string): Pilot {
  return { ...shipmate, online: true, task: deck[cycle(shipmate.seed, now) % deck.length]!, planet, listing: '' };
}

export function locations(people: Pilot[], planet: string, now: number, courtCopy: number, orbitCopy: number) {
  const court: Pilot[] = [];
  const orbit: Pilot[] = [];
  const port = planet.toLowerCase();
  for (const person of people) {
    if (!person.online) continue;
    const shift = cycle(person.seed, now);
    const visit = roll(person.seed + Math.floor(shift / 6));
    if (person.task !== 'On station' && visit % 11 === 0) {
      const task = onCourt[roll(person.seed + shift) % onCourt.length]!;
      court.push({ ...person, task, planet: 'Raum', listing: '' });
    } else if (person.planet.toLowerCase() === port) {
      orbit.push({ ...person, planet });
    }
  }
  const batch = (copy: number, size: number) => Math.max(0, copy - 1) * size;
  const offset = batch(courtCopy, 14);
  const berth = batch(orbitCopy + 1, 36);
  return { court: court.slice(offset, offset + 14), orbit: orbit.slice(berth, berth + 36) };
}
