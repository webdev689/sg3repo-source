// Local Sol Court only. Hosted commanders can inspect an envoy's applicants
// without touching this browser's crew or converting a preview into a grant.
import { factions } from './portrait/config.ts';
import { roll } from './recruitIdentity.ts';
import {
  hire,
  newRoster,
  preview,
  refresh,
  type Applicant,
  type RecruitFaction,
  type RecruitPayment,
  type Roster,
} from './recruitRoster.ts';
import { recruitFile, stale, type RecruitStore } from './recruitSave.ts';
import { crewLabel, starfarerApplicant, type Starfarer } from './starfarer.ts';

export type { RecruitFaction, RecruitPayment };
export type RecruitCandidate = Starfarer & { quote: string; price: number; home: string };
export interface RecruitBoard {
  faction: RecruitFaction;
  pledge: RecruitFaction | null;
  credits: number;
  offers: number;
  replacements: number;
  active: number;
  berths: number;
  pinned: string;
  candidates: RecruitCandidate[];
  resetsAt: number;
  revision: string;
}
export type RecruitAction =
  { kind: 'pledge'; revision: string } | { kind: 'pin' | 'hire'; revision: string; id: string; mode?: RecruitPayment };

const dayMs = 86400000;
function utcDay(commander: string, faction: RecruitFaction, now: number) {
  if (!crewLabel(commander) || !factions.includes(faction)) throw Error('Choose a commander and faction.');
  if (!Number.isSafeInteger(now) || now < 0 || now >= 8640000000000000) throw Error('Check the date on this device.');
  return Math.floor(now / dayMs);
}

function card(person: Applicant): RecruitCandidate {
  const projection = starfarerApplicant(person, person.owner);
  if (!projection) throw Error('Check this application.');
  return { ...projection, quote: person.quote, price: person.price, home: person.home };
}

function board(crew: Roster, faction: RecruitFaction, day: number): RecruitBoard {
  const list = crew.faction === faction ? crew : preview(crew, faction, day);
  const { credits, offers, replacements, berths } = crew;
  const active = crew.soldiers.filter((member) => member.status === 'active').length;
  const resetsAt = (Math.max(day, list.recruitDay ?? day) + 1) * dayMs;
  const revision = JSON.stringify([
    faction,
    day,
    crew.faction,
    crew.serial,
    crew.pinned,
    credits,
    offers,
    replacements,
    berths,
    active,
    roll(crew.commander, JSON.stringify(list.candidates)),
  ]);
  return {
    faction,
    pledge: crew.faction,
    credits,
    offers,
    replacements,
    active,
    berths,
    pinned: list.pinned,
    candidates: list.candidates.map(card),
    resetsAt,
    revision,
  };
}

export function browseRecruitBoard(commander: string, faction: RecruitFaction, now = Date.now()): RecruitBoard {
  const day = utcDay(commander, faction, now);
  return board(newRoster(commander.trim()), faction, day);
}

export function recruitDesk(
  open: () => RecruitStore,
  commander: string,
  faction: RecruitFaction,
  now = Date.now(),
  action?: RecruitAction,
): RecruitBoard {
  const day = utcDay(commander, faction, now);
  const file = recruitFile(open, commander);
  let crew = file.crew ?? newRoster(commander.trim());
  const changed = crew.faction === faction && refresh(crew, day);
  const shown = board(crew, faction, day);
  if (!action) {
    if (changed) file.write(crew);
    return shown;
  }
  if (action.revision !== shown.revision) throw Error(stale);
  if (action.kind === 'pledge') {
    if (crew.faction) throw Error('Your faction pledge is permanent.');
    crew = preview(crew, faction, day);
  } else {
    if (crew.faction !== faction) throw Error('Recruit from your pledged faction.');
    const person = crew.candidates.find((entry) => entry.id === action.id);
    if (!person) throw Error(stale);
    if (action.kind === 'pin') crew.pinned = crew.pinned === person.id ? '' : person.id;
    else if (action.kind === 'hire') hire(crew, person, action.mode ?? 'credits', now);
    else throw Error('Unknown recruitment action.');
  }
  file.write(crew);
  return board(crew, faction, day);
}
