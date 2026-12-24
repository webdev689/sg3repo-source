// The room owns the commander's pledge. A crew is a separate, slot-scoped record: the page's where the commander
// plays alone, the accounts' online. Read it during creation and enlist only after the room accepts the oath.
import type { CrewOwner } from './crewOwner.ts';
import { trainSquad } from './mastery.ts';
import { inspectRecruitBoard, recruitDesk, type RecruitFaction } from './recruitDesk.ts';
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
  const { alias, faction, survivor, earned } = owner;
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
    bankCredits(open, alias, earned);
    return { faction };
  } catch (error) {
    return failed(error);
  }
}

/** Pays the crew what the commander's missions earned since the last time, once, and trains the guns that went:
 *  `earned` is all they ever paid. */
function bankCredits(open: () => RecruitStore, alias: string, earned: number): void {
  const file = recruitFile(open, alias);
  const { crew } = file;
  if (!crew || earned <= (crew.banked ?? -1)) return;
  const pay = earned - (crew.banked ?? 0);
  crew.credits += pay;
  // The first is the intro's, from before the foundry issued the crew its guns.
  if (crew.banked !== undefined) trainSquad(crew, pay);
  crew.banked = earned;
  file.write(crew);
}
