import type { ToGame } from '../platform/messages.ts';
import type { RecruitStore } from '../../../shared/crew/recruitSave.ts';
import { checkCrew } from '../../../shared/crew/commanderCrew.ts';
import { commanderStorage } from './commanderStorage.ts';

const storage = (slot: number) => commanderStorage(() => localStorage, slot)();

/** Resolve a ship badge from this commander's existing crew record only. */
export function savedPledge(
  commander: string,
  open: (slot: number) => RecruitStore = storage,
  slot = 0,
): Omit<Extract<ToGame, { kind: 'crewPledge' }>, 'slot' | 'request'> {
  const faction = commander.trim() ? checkCrew(() => open(slot), commander).faction : null;
  return { kind: 'crewPledge', commander, faction };
}
