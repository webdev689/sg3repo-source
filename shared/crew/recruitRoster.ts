// Sol Court Recruits v2. Keep the serial, random streams and portable crew fields
// in sync with studio/crew/roster-base.ts and the standard issue in weapons.ts.
import { variantFor } from '../armory.ts';
import { countsAsGear, gearLimit } from '../cargo.ts';
import type { Position, Supply } from './storage.ts';
import type { Fallen, Report } from './debrief.ts';
import { districts } from './districts.ts';
import { fieldFrag } from './market.ts';
import type { Effect } from './medical.ts';
import { factions, starfarerLook } from './portrait.ts';
import { biography, callKey, portraitSeed, roll } from './recruitIdentity.ts';
import { rankForService, rankNames } from './serviceRank.ts';
import { type Brought, type SupplyTier, throwables, utilities } from './supplies.ts';
import { recruitKit } from './weaponKit.ts';
import { recruitPair, recruitUtility, startingArmor } from './recruitEquipment.ts';
import { addCargo } from './cargo.ts';
import { weaponMark } from './weaponNames.ts';

export type RecruitFaction = (typeof factions)[number];
export type RecruitPayment = 'credits' | 'offer' | 'replacement';
export const economy = { start: 0, hire: 100 };
const group = 6;
const turnover = 2;
const word = 0x100000000;
/** The grade of what a recruit brings to throw, at the odds of one found in the field (`spoils/search.rs`). */
const broughtTiers = [0, 0, 0, 0, 0, 0, 1, 1, 1, 2] as const;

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
  /** Only while waiting. Before this field existed every applicant brought a carbine. */
  arrivalFrame?: number;
  signingMark?: number;
  /** Equipped serial, separate from cargo. Omitted on older saves and when the slot is empty. */
  secondary?: string;
  utility: string;
  throwable: string;
  brought?: Brought;
  pack: string;
  personality: string;
  points: number;
  rank: string;
  missions: number;
  kills: number;
  rescues: number;
  firstMission: string;
  latestMission: string;
  bionics: string[];
  drills: string[];
  effects: Effect[];
  /** Every injury they ever had, and how often. */
  injuries: Record<string, number>;
  /** When they are back on duty, and the injury that keeps them from it. */
  recoveryUntil: number;
  injury?: string;
  /** The Veteran who looks after them, and whether one ever earned them their extra points. */
  mentor?: string;
  mentored?: boolean;
  /** On loan from the faction. */
  loan?: boolean;
  /** What they say of their last mission, and the last rescue they were in. */
  conversation?: string;
  memories: { readonly other: string; readonly rescuer: boolean }[];
}

interface Gun extends Record<string, unknown> {
  id: string;
  history: string[];
  nameMark?: number;
  stowed?: Position;
  locked?: boolean;
}

/** What was bought, a weapon until its copy is left behind on a mission (`debrief.ts`).
 * A compatible frame links to its own serial in the portable armory. */
export interface PersonalMarket {
  version: 1;
  /** What every soldier goes down with (`supplies.ts`). */
  pouch?: true;
  sling?: true;
  case?: true;
  trade?: { day: number; counts: Record<string, number> };
  /** Each district keeps its own standing and the serial for its next crate. */
  factions?: Partial<Record<RecruitFaction, { points: number; opened: number }>>;
  patch?: 1 | 2;
  ammoCrate?: 1 | 2;
  medDrone?: SupplyTier;
  supportDrone?: SupplyTier;
  inferno?: SupplyTier;
  vortex?: SupplyTier;
  /** Medpatches and Frags from when they were sold one at a time, until they are paid back (`commanderCrew.ts`). A page
   *  still open from then reads no crew without the first. */
  patches: number;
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
  /** How much of what was ever sent to the commander is in `credits` already. */
  given?: number;
  /** Shards to spend, and how many of all the commander's missions ever found are in them already. */
  shards?: number;
  found?: number;
  /** How many of the Medpatches the commander brought home have been paid for. */
  repaid?: number;
  pinned: string;
  berths: number;
  offers: number;
  replacements: number;
  candidates: Applicant[];
  soldiers: Applicant[];
  squad: string[];
  guns: Gun[];
  gunSerial?: number;
  /** Everything stowed that is no gun, and the last serial given to any of it. */
  goods?: Supply[];
  itemSerial?: number;
  serial: number;
  /** The last few missions, the newest first, and what those before them came to. */
  reports: Report[];
  /** Latest account mission applied, even if its squad no longer serves. */
  settledFlight?: string;
  /** Its ranks, guns and mastery are counted as they are asked now (`crewPace.ts`). */
  paced?: true;
  tally?: { missions: number; wins: number; kills: number; rescues: number };
  /** The experience the squad's missions ever gave each weapon model, by foundry and frame, and the levels of mastery
   *  claimed for it (`mastery.ts`). */
  mastery: Record<string, number>;
  mastered?: Record<string, number>;
  memorial: Fallen[];
  recruitDay?: number;
  /** Last manual redraw in UTC days. Midnight turnover is independent. */
  recruitRefreshDay?: number;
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
    paced: true,
  };
}

const searchTeam = new Set(['Hale', 'Iles', 'Okafor', 'Reyes', 'Venn']);

function draw(crew: Roster, { stream, loan }: { stream?: string; loan?: boolean } = {}): Applicant {
  if (!crew.faction) throw Error('Choose a faction before recruiting.');
  const serial = ++crew.serial;
  const key = stream ?? JSON.stringify([crew.seed, crew.commander, crew.faction, serial]);
  const id = 's' + Math.floor(roll(key, 'id') * word).toString(36) + '-' + serial.toString(36);
  const people = [...crew.candidates, ...crew.soldiers];
  const taken = new Set([...people, ...crew.memorial].map(({ call }) => callKey(call)));
  taken.add(callKey(crew.commander.trim()));
  for (const name of searchTeam) taken.add(callKey(name));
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
  // Keep every prior trait stream and the opening recruit's rules in sync. Only fresh applicants
  // with a handling roll get the new one-in-seven chance of a second weapon.
  const handling = !stream && !loan && kinds.includes('H') && roll(key, 'Cross-Trained') < 1 / 7 ? 'H7' : trait('H'),
    skill = trait('F'),
    habit = trait('T'),
    conditioning = trait('C');
  // The kit they come with. Any utility there is costs nothing to change, and what they throw stays theirs.
  const among = (stream: string, many: number) => Math.floor(roll(key, stream) * many);
  const pair = stream || loan ? undefined : recruitPair(key, crew.faction, crew.candidates);
  const signingMark =
    pair && weaponMark(crew.faction, pair.frame, 'recruit', id, new Set(crew.candidates.map(signingName)));
  const thrown = pair?.thrown ?? (['frag', 'inferno', 'vortex'] as const)[among('throwable', 3)]!;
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
    throwable: throwables[thrown],
    ...(thrown !== 'frag' && { brought: { kind: thrown, tier: broughtTiers[among('grade', 10)]! } }),
    ...(pair && signingMark !== undefined && { arrivalFrame: pair.frame, signingMark }),
    utility: pair ? recruitUtility(key) : utilities[(['medkit', 'repairTool'] as const)[among('utility', 2)]!],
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
  const person = draw(crew, { stream });
  // The search team wears unmarked fatigues. Reserve the shared helmet
  // slot and exclude the officer's service cap in both portrait atlases.
  person.seed = portraitSeed(person.seed, [0], (candidate) => starfarerLook(candidate, person.faction)?.headset !== 1);
  person.status = 'active';
  // The intro hands them its own Medpatch and Frags.
  person.utility = utilities.medkit;
  person.throwable = fieldFrag.id;
  delete person.brought;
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

/** Keep the pin and replace every other card, including vacancies from today's hires. */
export function redraw(crew: Roster, day: number) {
  if (crew.recruitDay !== day || crew.recruitRefreshDay === day)
    throw Error('You can refresh the recruitment board again at midnight UTC.');
  crew.candidates = crew.candidates.filter((person) => person.id === crew.pinned);
  fill(crew);
  crew.recruitRefreshDay = day;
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

// Already waiting on an older save? Reserve the exact label they see on the next inspection.
function signingName(person: Applicant) {
  return person.signingMark ?? weaponMark(person.faction, person.arrivalFrame ?? 0, 'recruit', person.id);
}

/** Preview and issue the same foundry model without spending a gun serial at inspection time. */
export function startingKit(person: Applicant) {
  const frame = person.arrivalFrame ?? 0;
  return {
    ...recruitKit(person.seed, frame, person.faction),
    nameMark: signingName(person),
  };
}

interface Stored {
  nameMark?: number;
  issuedTo?: string;
  loanTo?: string;
  /** Applicants arrive with a fixed loadout. Replacing a lost weapon only grants the basic frame. */
  kit?: ReturnType<typeof recruitKit> & { nameMark?: number };
  /** The rarity and perks of one found on a mission. */
  found?: { rarity: number; perks: string[] };
}

export function storeGun(crew: Roster, type: number, history: string, { found, kit, nameMark, ...to }: Stored = {}) {
  let serial = crew.gunSerial ?? crew.guns.length;
  let id: string;
  do {
    if (serial >= Number.MAX_SAFE_INTEGER - 10) throw Error('Check the firearm serial numbers.');
    id = 'g' + (++serial).toString(36);
  } while (crew.guns.some((gun) => gun.id === id));
  const mark =
    nameMark ??
    kit?.nameMark ??
    (crew.faction ? weaponMark(crew.faction, type, 'serial', crew.commander + '/' + id) : undefined);
  crew.gunSerial = serial;
  crew.guns.push({
    id,
    f: crew.faction,
    type: kit ? variantFor(type, kit.archetype) : type,
    ...standardRoll(),
    attachments: {},
    ...found,
    ...kit,
    ...(mark !== undefined && { nameMark: mark }),
    history: [history],
    standard: !found,
    lost: false,
    owner: crew.commander,
    ...(to.loanTo && { loan: true }),
    ...to,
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

/** Gives `person` a standard weapon, which costs nothing however many were lost. */
export function issue(crew: Roster, person: Applicant, kit?: Stored['kit']) {
  person.throwable ||= fieldFrag.id;
  person.utility ||= utilities.medkit;
  const to = person.loan ? { loanTo: person.id } : { issuedTo: person.id };
  const frame = kit ? (person.arrivalFrame ?? 0) : 0;
  person.weapon = storeGun(crew, frame, 'Assigned to ' + person.name + ' “' + person.call + '”.', {
    ...to,
    ...(kit && { kit }),
  });
}

/** Only permanent guns still aboard count toward the armory limit. */
export const GUNS_MOST = 300;
export const armory = ({ guns }: Roster) => guns.filter((gun) => gun['lost'] === false && !gun['loan']);

/** A paid legacy handgun without a serial takes a slot on the next save, even during a debrief. */
export function armorySize(crew: Roster) {
  const owed =
    crew.market?.weapons.filter((item) => item.gun === undefined && portableFrame(crew, item.foundry, item.variant))
      .length ?? 0;
  return armory(crew).length + owed;
}
// A permanent hire adds an issued weapon. Include non-gun kit and outstanding receipts before taking payment.
export function reservedGear(crew: Roster, guns = armorySize(crew)) {
  return guns + (crew.goods?.filter(({ kind }) => countsAsGear(kind)).length ?? 0);
}
export function hasGunSpace(crew: Roster, extra = 0) {
  const guns = armorySize(crew);
  return guns < GUNS_MOST && reservedGear(crew, guns) + 1 + extra <= gearLimit;
}
/** A vest occupies its own slot even while worn. Check both limits before charging any currency. */
export function fitsRecruit(crew: Roster, person: Applicant) {
  return hasGunSpace(crew, Number(!!startingArmor(person)));
}
export function requireGunSpace(crew: Roster) {
  if (!hasGunSpace(crew)) throw Error('Make room in the armory first.');
}

/** Honor outstanding paid receipts on old crew files. Current purchases
 * issue their rolled serial directly and leave these receipts alone. */
export function storePurchases(crew: Roster) {
  for (const receipt of crew.market?.weapons ?? []) {
    if (receipt.gun === undefined && portableFrame(crew, receipt.foundry, receipt.variant)) {
      receipt.gun = storeGun(crew, receipt.variant, 'Purchased at Sol Court.');
    }
  }
}

export const aboard = ({ soldiers }: Roster) =>
  soldiers.filter(({ status }) => status === 'active' || status === 'loan');
/** Whoever a mission can bring back: those aboard, and a loan the faction took back while they were still out on it. */
export const deployed = ({ soldiers }: Roster) =>
  soldiers.filter(({ status, loan }) => status === 'active' || status === 'loan' || (status === 'retired' && loan));

export function returnLoan(crew: Roster, now: number) {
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

/** Has the faction lend a Starfarer to a crew whose own are all off duty or fallen and who cannot hire another, and
 *  takes them back once one of its own is fit: whether anything changed. */
export function keepManned(crew: Roster, now: number): boolean {
  const own = crew.soldiers.filter(({ status }) => status === 'active');
  const lent = crew.soldiers.some(({ status }) => status === 'loan');
  const fit = own.some(({ recoveryUntil }) => recoveryUntil <= now);
  if (lent && fit) returnLoan(crew, now);
  if (lent || fit) return lent && fit;
  const hires =
    own.length < crew.berths &&
    crew.candidates.some((person) => crew.credits >= person.price && fitsRecruit(crew, person));
  if (hires || !(own.length || crew.memorial.length)) return false;
  const person = draw(crew, { loan: true });
  Object.assign(person, { status: 'loan', loan: true, price: 0, enlistedAt: now });
  person.record = ['Temporary duty with this squad.'];
  crew.soldiers.push(person);
  issue(crew, person);
  crew.squad = [person.id, ...crew.squad].slice(0, 4);
  return true;
}

export function hire(crew: Roster, person: Applicant, mode: RecruitPayment, now: number) {
  if (crew.soldiers.filter((member) => member.status === 'active').length >= crew.berths)
    throw Error('No open berths on your vessel.');
  if (person.status !== 'candidate' || !crew.candidates.includes(person)) throw Error('Check this application.');
  if (!fitsRecruit(crew, person)) throw Error('Make room in the armory first.');
  const vest = startingArmor(person);
  const kit = startingKit(person);
  if (vest && (crew.itemSerial ?? 0) >= Number.MAX_SAFE_INTEGER - 10) throw Error('Check gear serial numbers.');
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
  issue(crew, person, kit);
  delete person.arrivalFrame;
  delete person.signingMark;
  if (vest) {
    // Protection is never stacked. Use the cargo issuer once, then wear the new serial.
    addCargo(crew, vest.kind, vest.tier, 1);
    Object.assign(crew.goods!.at(-1)!, { where: 'armor-' + person.id, x: 0, y: 0 });
  }
  crew.candidates = crew.candidates.filter((entry) => entry.id !== person.id);
  if (crew.pinned === person.id) crew.pinned = '';
  if (!crew.candidates.length) fill(crew);
  returnLoan(crew, now);
  if (crew.squad.length < 4) crew.squad.push(person.id);
}
