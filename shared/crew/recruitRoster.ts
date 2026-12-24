// Sol Court Recruits v2. Keep the serial, random streams and portable crew fields
// in sync with studio/crew/roster-base.ts and the standard issue in weapons.ts.
import { districts } from './districts.ts';
import { fieldFrag } from './market.ts';
import { factions, starfarerLook } from './portrait.ts';
import { biography, callKey, portraitSeed, roll } from './recruitIdentity.ts';
import { rankForService, rankNames } from './serviceRank.ts';

export type RecruitFaction = (typeof factions)[number];
export type RecruitPayment = 'credits' | 'offer' | 'replacement';
export const economy = { start: 0, hire: 100 };
const group = 6;
const turnover = 2;
const word = 0x100000000;
const medical = 'Medical cartridge';

export interface Applicant extends Record<string, unknown> {
  id: string;
  name: string;
  call: string;
  home: string;
  job: string;
  quote: string;
  owner: string;
  seed: number;
  serial: number;
  status: 'candidate' | 'active' | 'retired' | 'dead' | 'loan';
  faction: RecruitFaction;
  price: number;
  record: string[];
  weapon: string;
  utility: string;
  throwable: string;
  pack: string;
}

interface Gun extends Record<string, unknown> {
  id: string;
  history: string[];
}

/** Permanent purchases are receipts even if an issued copy is later lost.
 * A compatible frame links to its own serial in the portable armory. */
export interface PersonalMarket {
  version: 1;
  patches: number;
  // Portable saves from before throwable sales have no frag count.
  frags?: number;
  glyphs: number[];
  outfits: number[];
  weapons: { foundry: RecruitFaction; variant: number; gun?: string }[];
  lastPurchase: number;
}

export interface Roster {
  version: 1;
  commander: string;
  seed: number;
  faction: RecruitFaction | null;
  credits: number;
  /** How much of what the commander's missions ever paid is in `credits` already. */
  banked?: number;
  pinned: string;
  berths: number;
  offers: number;
  replacements: number;
  candidates: Applicant[];
  soldiers: Applicant[];
  squad: string[];
  guns: Gun[];
  gunSerial?: number;
  serial: number;
  reports: unknown[];
  /** The experience the squad's missions ever gave each weapon model, by foundry and frame, and the levels of mastery
   *  claimed for it (`mastery.ts`). */
  mastery: Record<string, number>;
  mastered?: Record<string, number>;
  memorial: unknown[];
  recruitDay?: number;
  market?: PersonalMarket;
}

export function newRoster(commander: string): Roster {
  // A preview can be opened without creating a save. The first pledge must
  // commit the same six records that the commander has already inspected.
  const seed = Math.floor(roll('Sol Court', commander.trim().toLowerCase()) * word);
  return {
    version: 1,
    commander,
    faction: null,
    seed,
    credits: economy.start,
    offers: 0,
    replacements: 0,
    berths: 8,
    candidates: [],
    soldiers: [],
    squad: [],
    pinned: '',
    guns: [],
    mastery: {},
    reports: [],
    memorial: [],
    serial: 0,
  };
}

const searchTeam = new Set(['Hale', 'Iles', 'Okafor', 'Reyes', 'Venn']);

function draw(crew: Roster, stream?: string): Applicant {
  if (!crew.faction) throw Error('Choose a faction before recruiting.');
  const serial = ++crew.serial;
  const key = stream ?? JSON.stringify([crew.seed, crew.commander, crew.faction, serial]);
  const id = 's' + Math.floor(roll(key, 'id') * word).toString(36) + '-' + serial.toString(36);
  const people = [...crew.candidates, ...crew.soldiers];
  const taken = new Set(people.map((person) => callKey(person.call)));
  if (stream) {
    for (const name of searchTeam) taken.add(callKey(name));
    taken.add(callKey(crew.commander));
  }
  const bio = biography(
    key,
    taken,
    new Set(people.map((person) => person.name)),
    new Set(crew.candidates.map((person) => person.job)),
    stream ? searchTeam : undefined,
  );
  const visible = people.filter((person) => person.status !== 'retired' && person.status !== 'dead');
  const pick = (prefix: string, count = 6) => prefix + (1 + Math.floor(roll(key, prefix) * count));
  // One to four traits, at most one of each kind. Streams of their own leave every other roll as it was.
  const held = 1 + Math.floor(roll(key, 'traits') * 4);
  const kinds = ['H', 'F', 'T', 'C']
    .sort((first, second) => roll(key, 'trait', first) - roll(key, 'trait', second))
    .slice(0, held);
  const trait = (prefix: string) => (kinds.includes(prefix) ? pick(prefix) : '');
  const handling = trait('H'),
    skill = trait('F'),
    habit = trait('T'),
    conditioning = trait('C');
  // Birthplace belongs to the new person, separately from trade, post and allegiance.
  const birthplace = districts[Math.floor(roll(key, 'birthplace') * districts.length)]!.name + ', Raum';
  return {
    id,
    serial,
    owner: crew.commander,
    name: bio.name,
    call: bio.call,
    job: bio.trade,
    quote: bio.line,
    home: bio.post,
    birthplace,
    faction: crew.faction,
    seed: portraitSeed(
      Math.floor(roll(key, 'portrait') * word),
      visible.map((person) => person.seed),
    ),
    personality: pick('P', 8),
    handling,
    skill,
    habit,
    conditioning,
    traits: [handling, skill, habit, conditioning].filter(Boolean),
    drills: [],
    bionics: [],
    effects: [],
    price: economy.hire,
    points: 0,
    rank: rankNames[0],
    recoveryUntil: 0,
    status: 'candidate',
    weapon: '',
    throwable: fieldFrag.id,
    utility: medical,
    pack: '',
    record: [],
    missions: 0,
    kills: 0,
    rescues: 0,
    commendations: [],
    memories: [],
    missionsByWeapon: {},
    injuries: {},
    service: [],
    firstMission: '',
    latestMission: '',
    usualWeapon: '',
    lastRecovered: '',
    enlistedAt: 0,
    revokedAt: 0,
  };
}

export interface OpeningService {
  readonly seed: number;
  readonly points: number;
  /** The room's personal tally excludes the support strafe. Earlier saves omit it. */
  readonly kills?: number;
}

/** The survivor is already serving. Their old uniform is independent of a
 * future pledge, which will change insignia but never their face or ID. */
export function openingRecruit(commander: string, { seed, points, kills = 0 }: OpeningService): Applicant {
  const stream = JSON.stringify(['The Hollow Orbit', seed]);
  const crew = newRoster(commander);
  crew.faction = factions[Math.floor(roll(stream, 'uniform') * factions.length)]!;
  const person = draw(crew, stream);
  // The search team wears unmarked fatigues. Reserve the shared helmet
  // slot and exclude the officer's service cap in both portrait atlases.
  person.seed = portraitSeed(person.seed, [0], (candidate) => starfarerLook(candidate, person.faction)?.headset !== 1);
  person.status = 'active';
  person.points = points;
  person.kills = kills;
  person.rank = rankNames[rankForService(points)];
  return person;
}

function fill(crew: Roster) {
  while (crew.candidates.length < group) crew.candidates.push(draw(crew));
}

function rotate(crew: Roster) {
  let leaving = turnover;
  crew.candidates = crew.candidates.filter((person) => {
    if (person.id === crew.pinned || !leaving) return true;
    leaving--;
    return false;
  });
  fill(crew);
}

// Each pair of arrivals has its own serials. Bound catch-up after a long
// absence while allowing enough earlier cohorts to settle name and face ties.
function advance(crew: Roster, days: number) {
  const skip = Math.max(0, days - 90);
  if (skip) {
    // Resolve the actual vacancy count first. A single pinned applicant
    // leaves five open places on the next shift, even after a long absence.
    rotate(crew);
    crew.serial += (skip - 1) * turnover;
  }
  for (let i = skip; i < days; i++) rotate(crew);
}

export function preview(crew: Roster, faction: RecruitFaction, day: number, service?: OpeningService): Roster {
  const list: Roster = { ...crew, faction, pinned: '', candidates: [], serial: 0, recruitDay: day };
  if (service && !crew.faction) {
    const person = openingRecruit(crew.commander, service);
    person.faction = faction;
    person.firstMission = person.latestMission = 'The Hollow Orbit';
    person.missions = 1;
    person.record = ['Recovered from The Hollow Orbit.'];
    list.serial = person.serial;
    list.soldiers = [person];
    list.squad = [person.id];
  }
  fill(list);
  advance(list, day);
  return list;
}

export function refresh(crew: Roster, day: number) {
  // Existing Studio saves have no day stamp. Keep every card on first load.
  const prior = crew.recruitDay;
  if (prior !== undefined && prior >= day) return false;
  if (prior !== undefined) advance(crew, day - prior);
  crew.recruitDay = day;
  return true;
}

// The crew's armory takes every frame of the pledged foundry, its handguns among them, and no other foundry's. Both
// free issue and purchases use the same serial issuer.
export function portableFrame(crew: Pick<Roster, 'faction'>, foundry: RecruitFaction, variant: number) {
  return crew.faction === foundry && Number.isInteger(variant) && variant >= 0 && variant < 10;
}

// Project the same standard issue at the counter without allocating a serial or rolling a drop.
export function standardRoll() {
  return { rarity: 0, perks: [], level: 1, xp: 0, upgrades: {} };
}

function storeGun(crew: Roster, type: number, history: string, issuedTo?: string) {
  let serial = crew.gunSerial ?? crew.guns.length;
  let id: string;
  do {
    if (serial >= Number.MAX_SAFE_INTEGER - 10) throw Error('Check the firearm serial numbers.');
    id = 'g' + (++serial).toString(36);
  } while (crew.guns.some((gun) => gun.id === id));
  crew.gunSerial = serial;
  crew.guns.push({
    id,
    f: crew.faction,
    type,
    ...standardRoll(),
    history: [history],
    standard: true,
    lost: false,
    owner: crew.commander,
    ...(issuedTo && { issuedTo }),
  });
  return id;
}

/** Commit only after explicit pledge. Previewing other factions never
 * allocates a firearm, spends a credit or touches an existing crew. */
export function pledge(crew: Roster, faction: RecruitFaction, day: number, now: number, service?: OpeningService) {
  if (crew.faction) throw Error('Your faction pledge is permanent.');
  const list = preview(crew, faction, day, service);
  const survivor = list.soldiers[0];
  if (survivor) {
    // The Court receives a survivor only from a cleared campaign. A failed
    // aid attempt is not a rescue, and the intro has no settled combat XP.
    survivor.enlistedAt = now;
    list.guns = [...crew.guns];
    issue(list, survivor);
  }
  return list;
}

function issue(crew: Roster, person: Applicant) {
  person.throwable ||= fieldFrag.id;
  person.utility ||= medical;
  person.weapon = storeGun(crew, 0, 'Assigned to ' + person.name + ' “' + person.call + '”.', person.id);
}

/** Run on a purchase or first pledge, never during preview. New copies start
 * unassigned and leave every Starfarer's loadout and weapon progress alone. */
export function storePurchases(crew: Roster) {
  for (const receipt of crew.market?.weapons ?? []) {
    if (receipt.gun === undefined && portableFrame(crew, receipt.foundry, receipt.variant)) {
      receipt.gun = storeGun(crew, receipt.variant, 'Purchased at Sol Court.');
    }
  }
}

function returnLoan(crew: Roster, now: number) {
  const loan = crew.soldiers.find((member) => member.status === 'loan');
  if (!loan) return;
  const copy = crew.guns.find((gun) => gun.id === loan.weapon && gun.loanTo === loan.id);
  copy?.history.unshift('Returned to the faction with ' + loan.call + '.');
  loan.status = 'retired';
  loan.revokedAt = now;
  loan.weapon = loan.utility = loan.throwable = loan.pack = '';
  loan.record.unshift('Returned to faction duty.');
  crew.squad = crew.squad.filter((id) => id !== loan.id);
}

export function hire(crew: Roster, person: Applicant, mode: RecruitPayment, now: number) {
  if (crew.soldiers.filter((member) => member.status === 'active').length >= crew.berths)
    throw Error('No open berths on your vessel.');
  switch (mode) {
    case 'credits':
      if (crew.credits < person.price) throw Error('Not enough Credits.');
      crew.credits -= person.price;
      break;
    case 'offer':
      if (!crew.offers) throw Error('No free offers remaining.');
      crew.offers--;
      break;
    case 'replacement':
      if (!crew.replacements) throw Error('No replacements remaining.');
      crew.replacements--;
      break;
    default:
      throw Error('Choose a payment method.');
  }
  person.status = 'active';
  person.enlistedAt = now;
  person.record = ['Enlisted on Raum.'];
  crew.soldiers.push(person);
  issue(crew, person);
  crew.candidates = crew.candidates.filter((entry) => entry.id !== person.id);
  if (crew.pinned === person.id) crew.pinned = '';
  if (!crew.candidates.length) fill(crew);
  returnLoan(crew, now);
  if (crew.squad.length < 4) crew.squad.push(person.id);
}
