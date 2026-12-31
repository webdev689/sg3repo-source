// A watch is an hour of campaign time. Crews that nobody is watching use this clock, never a room or a login.
import { type Pilot, POPULATION } from '../../shared/commanders.ts';
import { careerOf, hardestAt } from '../../shared/crew/commanderCareer.ts';
import { FACTIONS } from '../../shared/war/territory.ts';
import { PLANETS } from '../../shared/war/galaxy.ts';
import { begin, type Front, type War } from '../../shared/war/war.ts';
import type { Db } from './database.ts';
import { HOUR } from './limits.ts';

export { POPULATION };
export function roll(key: number) {
  let state = Math.imul(key ^ (key >>> 16), 0x7feb352d);
  state = Math.imul(state ^ (state >>> 15), 0x846ca68b);
  return (state ^ (state >>> 16)) >>> 0;
}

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
const traits = ['Careful', 'Bold', 'Loyal', 'Restless', 'Quiet'] as const;
const stops = ['raum', ...PLANETS.keys()];
const difficulty = ['Easy', 'Normal', 'Hard', 'Brutal', 'Grim'];

export interface RecordOfService {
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
const seedOf = (index: number) => roll(index + 7193);
const foundryOf = (index: number) => FACTIONS[slotOf(index) % FACTIONS.length]!;
const nature = (index: number) => traits[seedOf(index) % traits.length]!;
const station = (index: number) => stops[index % stops.length]!;
const groupOf = (index: number) => groups[slotOf(index) % groups.length]!;
const awake = (index: number, hour: number) =>
  (hour + roll(slotOf(index) + 7) + (index % 4)) % 24 < 12 + (seedOf(index) % 7);

function posting(index: number, hour: number, fronts: readonly Front[], lastSite: string) {
  const pledge = foundryOf(index);
  const wing = slotOf(index);
  let target: Front | undefined;
  let best = -1;
  for (const [site, front] of fronts.entries()) {
    const { attacker, defender, bar, region } = front;
    if (attacker && attacker !== 'Lattice' && attacker !== pledge && defender !== pledge) continue;
    const urgency = defender === pledge ? bar : 1 - bar;
    const priority = (front.council ? 14 : 0) + (lastSite === region ? 16 : 0) + urgency * 28;
    const choice = priority + (roll(wing * 31 + Math.floor(hour / 3) * 73 + site * 281) % 75);
    if (choice > best) [best, target] = [choice, front];
  }
  return target;
}

function grade(index: number, record: RecordOfService) {
  const ceiling = hardestAt(careerOf(record.xp).level);
  const risk = nature(index) === 'Bold' ? 1 : nature(index) === 'Careful' ? -1 : 0;
  return Math.max(0, Math.min(ceiling, 1 + risk + Math.floor(record.kit / 2) - Number(record.losses > 0)));
}

function develop(record: RecordOfService, success: boolean, level: number) {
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

function send(index: number, records: RecordOfService[], hour: number, fronts: readonly Front[], leave: Set<string>) {
  const record = records[index]!;
  record.front = '';
  if (leave.has('p' + index)) {
    record.order = 'On attachment';
    return;
  }
  if (!awake(index, hour)) {
    record.order = 'Off duty';
    return;
  }
  const rollCall = roll(seedOf(index) + hour * 43);
  const ready = record.crew.filter(([due]) => due <= hour);
  if (!ready.length || (record.losses > 1 && rollCall % 3 !== 0)) {
    record.order = 'Refitting';
    record.losses = 0;
    return;
  }
  const wing = slotOf(index) * 4;
  const mate = records[record.partner]!;
  const together = awake(record.partner, hour) && !leave.has('p' + record.partner);
  const target = posting(index, hour, fronts, together && record.partner < index ? mate.front : records[wing]!.front);
  // Off-screen patrols have different tempos, from reservists to regular front-line volunteers.
  const tempo = 2 + Math.floor((roll(seedOf(index) + 290) % 100) ** 2 / 155);
  if (!target || rollCall % 100 >= tempo) {
    record.order = 'On patrol';
    return;
  }
  record.front = target.region;
  const contest = target.attacker && target.attacker !== 'Lattice';
  const kind = ['Defense', 'Operation', 'Expedition'][roll(slotOf(index) + hour) % 3]!;
  record.order = contest ? 'Conquest' : kind;
  record.acted = hour;
  const level = grade(index, record);
  const soldier = ready.sort((a, b) => b[1] - a[1])[0]!;
  const advantage = together ? 5 + Math.min(record.trust, 6) : 0;
  const skill = Math.min(15, soldier[1]) + record.kit * 3;
  const success = roll(hour * 7919 + wing) % 100 < 63 + advantage + skill - level * 9;
  develop(record, success, level);
  if (together) record.trust = Math.min(12, record.trust + 1);
  else if (record.trust > 0) record.trust--;
  else record.partner = wing + ((index + 1 + (rollCall % 3)) % 4);
  soldier[1] += success ? 2 : 1;
  const danger = roll(rollCall + 29) % 100;
  if (danger < (success ? 5 : 35)) soldier[0] = hour + 1 + (rollCall % 5);
  if (!success && danger < 6) {
    soldier[0] = hour + 2;
    soldier[1] = 0;
    soldier[2] += 4;
    record.bank = Math.max(0, record.bank - 120);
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
  for (const [index, record] of records.entries()) {
    if (record.patrol) {
      record.front = '';
      record.order = 'On station';
    } else send(index, records, hour, fronts, leave);
  }
  return records;
}

export const startWatch = () => Array.from({ length: POPULATION }, (_unused, index) => enlisted(index));

interface Archive {
  last_seq: number;
  hour: number;
  body: string;
}

// A cold worker reads one compact checkpoint. Only the first read after the turn of the hour writes it.
let cache: { database: Db; hour: number; records: RecordOfService[] } | undefined;
export async function population(database: Db, now: number) {
  const hour = Math.floor(now / HOUR);
  if (cache?.database === database && cache.hour === hour) return cache.records;
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await database
      .prepare('SELECT hour, body, last_seq FROM command_population WHERE id = 1')
      .first<Archive>();
    const records = row ? (JSON.parse(row.body) as RecordOfService[]) : startWatch();
    if (!row || row.hour < hour) {
      const previous = row?.hour ?? hour - 1;
      const [map, attached, reports] = await database.batch<{ body: string; pilot: string; won: number; seq: number }>([
        database.prepare('SELECT body FROM war WHERE id = 1'),
        database
          .prepare(
            `SELECT pilot FROM command_duty WHERE until > ?1 UNION
          SELECT value AS pilot FROM command_flights, json_each(command_flights.pilots) WHERE until > ?1`,
          )
          .bind(now),
        database
          .prepare('SELECT seq, pilot, won FROM command_sorties WHERE seq > ?1 ORDER BY seq')
          .bind(row?.last_seq ?? 0),
      ]);
      const war = map?.results[0]?.body;
      const fronts = war ? (JSON.parse(war) as War).fronts : begin(hour).fronts;
      const leave = new Set(attached?.results.map(({ pilot }) => pilot));
      for (const report of reports?.results ?? []) develop(records[Number(report.pilot.slice(1))]!, !!report.won, 1);
      // Do not generate months of missions against one stale frontier following an extended outage.
      for (let tick = Math.max(previous + 1, hour - 23); tick <= hour; tick++) advance(records, tick, fronts, leave);
      const write = await database
        .prepare(
          `INSERT INTO command_population (id, hour, body, last_seq) VALUES (1, ?1, ?2, ?4)
         ON CONFLICT (id) DO UPDATE SET hour = ?1, body = ?2, last_seq = ?4 WHERE hour = ?3`,
        )
        .bind(hour, JSON.stringify(records), previous, reports?.results.at(-1)?.seq ?? row?.last_seq ?? 0)
        .run();
      if (!write.meta.changes) continue;
    }
    cache = { database, hour, records };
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
    trait: nature(index),
    union: groupOf(index),
    task: record.order,
    planet: port[0]!.toUpperCase() + port.slice(1),
    online,
    sorties: record.sorties,
    wins: record.wins,
    modules,
    kit: record.kit,
    wing: callsigns[wing % callsigns.length]! + ' ' + (Math.floor(wing / callsigns.length) + 1),
    listing: open ? record.order + ' · ' + difficulty[grade(index, record)]! : '',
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
