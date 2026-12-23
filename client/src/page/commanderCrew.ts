// The room owns the commander's pledge. A local crew is a separate, slot-scoped
// record. Read it during creation and enlist only after the room accepts the oath.
import { inspectRecruitBoard, recruitDesk, type RecruitFaction } from '../../../shared/crew/recruitDesk.ts';
import type { OpeningService } from '../../../shared/crew/recruitRoster.ts';
import { recruitFile, type RecruitStore } from '../../../shared/crew/recruitSave.ts';
import { crewLabel } from '../../../shared/crew/starfarer.ts';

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
export function syncCrew(
  open: () => RecruitStore,
  commander: string,
  faction: RecruitFaction,
  service?: OpeningService,
): CrewCheck {
  const saved = checkCrew(open, commander);
  if (saved.error || saved.faction === faction) return saved;
  if (saved.faction)
    return { faction: null, error: 'This crew already serves ' + saved.faction + ': check the commander slot.' };
  try {
    const now = Date.now();
    const board = inspectRecruitBoard(open, commander, faction, now, service);
    if (board.pledge === faction) return { faction };
    if (board.pledge) return { faction: null, error: 'The crew changed: reopen this commander.' };
    const action = { kind: 'pledge', revision: board.revision } as const;
    const enlisted = recruitDesk(open, commander, faction, now, action, service);
    return { faction: enlisted.pledge };
  } catch (error) {
    return failed(error);
  }
}
