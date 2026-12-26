// The room owns the commander's pledge. A crew is a separate, slot-scoped record: the page's where the commander
// plays alone, the accounts' online. Read it during creation and enlist only after the room accepts the oath.
import type { CrewOwner } from './crewOwner.ts';
import { debrief } from './debrief.ts';
import { trainSquad } from './mastery.ts';
import { inspectRecruitBoard, recruitDesk, type RecruitFaction } from './recruitDesk.ts';
import { aboard, keepManned, type Roster } from './recruitRoster.ts';
import { recruitFile, type RecruitStore } from './recruitSave.ts';
import { crewLabel } from './starfarer.ts';

export interface CrewCheck {
  readonly faction: RecruitFaction | null;
  readonly error?: string;
}

function failed(error: unknown): CrewCheck {
  return { faction: null, error: error instanceof Error ? error.message : 'Crew storage unavailable.' };
}

/** No applicant rolls, clock advance, grants or writes while choosing a faction. */
export function checkCrew(open: () => RecruitStore, commander: string): CrewCheck {
  if (!crewLabel(commander)) return { faction: null, error: 'Choose a commander first.' };
  try {
    return { faction: recruitFile(open, commander).crew?.faction ?? null };
  } catch (error) {
    return failed(error);
  }
}

/** Replaying the same verified profile must never grant a second gun, rotate the
 * board, revive a casualty, or replace an established roster from an earlier build. */
export function syncCrew(open: () => RecruitStore, owner: CrewOwner, now = Date.now()): CrewCheck {
  const { alias, faction, survivor } = owner;
  const saved = checkCrew(open, alias);
  if (saved.error) return saved;
  if (saved.faction && saved.faction !== faction)
    return { faction: null, error: 'This crew already serves ' + saved.faction + ': check the commander slot.' };
  try {
    if (!saved.faction) {
      const board = inspectRecruitBoard(open, alias, faction, now, survivor);
      if (board.pledge && board.pledge !== faction)
        return { faction: null, error: 'The crew changed: reopen this commander.' };
      if (!board.pledge) recruitDesk(open, alias, faction, now, { kind: 'pledge', revision: board.revision }, survivor);
    }
    settleMissions(open, owner, now);
    return { faction };
  } catch (error) {
    return failed(error);
  }
}

/** What a Frag and a Medpatch each cost before supplies were bought once: any still held are paid back at it. */
const PAID_BACK = 15;

/** Pays back the supplies `crew` bought one at a time, and those its commander brought home, `patches` in all. */
function payBack(crew: Roster, patches: number): boolean {
  const { market, repaid = 0 } = crew;
  const left = Math.max(0, patches - repaid) + (market?.patches ?? 0) + (market?.frags ?? 0);
  if (patches > repaid) crew.repaid = patches;
  if (market) market.patches = 0;
  delete market?.frags;
  crew.credits += left * PAID_BACK;
  return left > 0;
}

/** Pays the crew what the commander's missions earned since the last time, once, trains the guns that went, and
 *  settles what became of who carried them: `earned` is all they ever paid, and `shards` all ever found on them. */
function settleMissions(open: () => RecruitStore, owner: CrewOwner, now: number): void {
  const { alias, earned, patches = 0, shards = 0, sorties = [] } = owner;
  const file = recruitFile(open, alias);
  const { crew, aged } = file;
  if (!crew) return;
  const { banked } = crew;
  const pay = Math.max(0, earned - (banked ?? 0));
  if (earned > (banked ?? -1)) {
    crew.credits += pay;
    crew.banked = earned;
  }
  const { found = 0 } = crew;
  if (shards > found) [crew.shards, crew.found] = [(crew.shards ?? 0) + shards - found, shards];
  const back = payBack(crew, patches);
  let settled = false;
  for (const sortie of sorties) {
    const { credits, team } = sortie;
    const went = team.map(({ id }) => id);
    if (crew.reports.some(({ id }) => id === sortie.id) || !aboard(crew).some(({ id }) => went.includes(id))) continue;
    // Before their debrief, as a gun left behind is gone after it.
    trainSquad(crew, credits, went, sortie.cargo);
    settled = debrief(crew, sortie, now) || settled;
  }
  // The first is the intro's, from before the foundry issued the crew its guns.
  if (!settled && !sorties.length && banked !== undefined && pay) trainSquad(crew, pay);
  const manned = keepManned(crew, now);
  if (aged || settled || manned || back || crew.banked !== banked || shards > found) file.write(crew);
}
