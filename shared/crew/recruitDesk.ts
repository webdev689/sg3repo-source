// The recruiting halls of Sol Court, run where the crew is kept (`crewOrder.ts`). Looking at a hall's applicants never
// writes the crew or turns a preview into a grant.
import { variantFor } from '../armory.ts';
import { startingArmor } from './recruitEquipment.ts';
import { factions } from './portrait.ts';
import { roll } from './recruitIdentity.ts';
import {
  hasGunSpace,
  hire,
  newRoster,
  openingRecruit,
  preview,
  redraw,
  refresh,
  startingKit,
  type Applicant,
  type OpeningService,
  type RecruitFaction,
  type RecruitPayment,
  type Roster,
} from './recruitRoster.ts';
import { recruitFile, stale, type RecruitStore } from './recruitSave.ts';
import { crewLabel, starfarerApplicant, starfarerRecord, type Starfarer } from './starfarer.ts';

export type { RecruitFaction, RecruitPayment };
export type RecruitCandidate = Starfarer & {
  faction: RecruitFaction;
  quote: string;
  price: number;
  home: string;
  kit: ReturnType<typeof startingKit>;
  frame: number;
  armor?: NonNullable<ReturnType<typeof startingArmor>>;
};
export interface RecruitBoard {
  /** Every permanent recruit brings a serial, even when the hire is free. */
  readonly armoryFull?: true;
  readonly oneGearSlot?: true;
  readonly survivor?: string;
  readonly returning?: Starfarer;
  faction: RecruitFaction;
  pledge: RecruitFaction | null;
  credits: number;
  offers: number;
  replacements: number;
  active: number;
  berths: number;
  pinned: string;
  canRefresh: boolean;
  candidates: RecruitCandidate[];
  resetsAt: number;
  revision: string;
}
export type RecruitAction =
  { kind: 'pin' | 'hire'; revision: string; id: string; mode?: RecruitPayment } | { kind: 'refresh'; revision: string };

const dayMs = 86400000;
/** The day at `now`, for a commander and a faction that can recruit on it. */
export function utcDay(commander: string, faction: RecruitFaction, now: number) {
  if (!crewLabel(commander) || !factions.includes(faction)) throw Error('Choose a commander and faction.');
  if (!Number.isSafeInteger(now) || now < 0 || now >= 8640000000000000) throw Error('Check the date on this device.');
  return Math.floor(now / dayMs);
}

function card(person: Applicant): RecruitCandidate {
  const projection = starfarerApplicant(person, person.owner);
  if (!projection) throw Error('Check this application.');
  const kit = startingKit(person);
  const armor = startingArmor(person);
  return {
    ...projection,
    faction: person.faction,
    quote: person.quote,
    price: person.price,
    home: person.home,
    kit,
    frame: variantFor(person.arrivalFrame ?? 0, kit.archetype),
    ...(armor && { armor }),
  };
}

function board(crew: Roster, faction: RecruitFaction, day: number, service?: OpeningService): RecruitBoard {
  const list = crew.faction === faction ? crew : preview(crew, faction, day, service);
  const survivor = !crew.faction && service ? list.soldiers[0] : undefined;
  // Once enlisted, show the actual service record. Never substitute a different lead or resurrect a lost member.
  const id = service && crew.faction ? openingRecruit(crew.commander, service).id : undefined;
  const member = survivor ?? (id && crew.soldiers.find((person) => person.id === id && person.status === 'active'));
  const returning = member && starfarerRecord(member, crew.commander);
  const { credits, offers, replacements, berths } = crew;
  const active = list.soldiers.filter((member) => member.status === 'active').length;
  const armoryFull = crew.faction === faction && !hasGunSpace(crew);
  const resetsAt = (Math.max(day, list.recruitDay ?? day) + 1) * dayMs;
  // Include the offered gear so a stale client cannot accept a different roll after a rules update.
  const candidates = list.candidates.map(card);
  const oneGearSlot = crew.faction === faction && !armoryFull && !hasGunSpace(crew, 1);
  const revision = JSON.stringify([
    faction,
    day,
    crew.faction,
    crew.serial,
    crew.pinned,
    crew.recruitRefreshDay,
    credits,
    offers,
    replacements,
    berths,
    active,
    armoryFull,
    oneGearSlot,
    roll(crew.commander, JSON.stringify(candidates)),
    returning && roll(crew.commander, JSON.stringify(returning)),
  ]);
  return {
    faction,
    pledge: crew.faction,
    ...(survivor && { survivor: survivor.call }),
    ...(returning && { returning }),
    credits,
    offers,
    replacements,
    active,
    ...(armoryFull && { armoryFull: true }),
    ...(oneGearSlot && { oneGearSlot: true }),
    berths,
    pinned: list.pinned,
    canRefresh: crew.faction === faction && crew.recruitDay === day && crew.recruitRefreshDay !== day,
    candidates,
    resetsAt,
    revision,
  };
}

function applications(
  open: () => RecruitStore,
  commander: string,
  faction: RecruitFaction,
  now: number,
  service?: OpeningService,
) {
  const day = utcDay(commander, faction, now);
  const file = recruitFile(open, commander);
  const crew = file.crew ?? newRoster(commander.trim());
  const changed = crew.faction === faction && refresh(crew, day);
  const shown = board(crew, faction, day, service);
  return { day, file, crew, changed, shown };
}

/** Visiting a ward may advance the display past midnight, never the saved roster.
 * A hire, pin or refresh recomputes the same rotation before checking the displayed revision. */
export function inspectRecruitBoard(
  open: () => RecruitStore,
  commander: string,
  faction: RecruitFaction,
  now = Date.now(),
  service?: OpeningService,
): RecruitBoard {
  return applications(open, commander, faction, now, service).shown;
}

export function recruitDesk(
  open: () => RecruitStore,
  commander: string,
  faction: RecruitFaction,
  now = Date.now(),
  action?: RecruitAction,
  service?: OpeningService,
): RecruitBoard {
  const { day, file, crew, changed, shown } = applications(open, commander, faction, now, service);
  if (!action) {
    if (changed) file.write(crew);
    return shown;
  }
  if (action.revision !== shown.revision) throw Error(stale);
  if (crew.faction !== faction) throw Error('Recruit from your pledged faction.');
  if (action.kind === 'refresh') redraw(crew, day);
  else {
    if (crew.recruitDay !== day) throw Error(stale);
    const person = crew.candidates.find((entry) => entry.id === action.id);
    if (!person) throw Error(stale);
    if (action.kind === 'pin') crew.pinned = crew.pinned === person.id ? '' : person.id;
    else if (action.kind === 'hire') hire(crew, person, action.mode ?? 'credits', now);
    else throw Error('Unknown recruitment action.');
  }
  file.write(crew);
  return board(crew, faction, day, service);
}
