import type { PageCalls, ToGame } from '../platform/messages.ts';
import { recruitFile, type RecruitStore } from '../../../shared/crew/recruitSave.ts';
import { checkCrew } from '../../../shared/crew/commanderCrew.ts';
import { commanderStorage } from './commanderStorage.ts';

const storage = (slot: number) => commanderStorage(() => localStorage, slot)();

/** Read the validated crew in the chosen solo slot. Callsigns may repeat in other slots. */
export function savedOutfits(
  { slot, alias, faction }: PageCalls['outfits']['ask'],
  open: (slot: number) => RecruitStore = storage,
): readonly number[] {
  const { crew } = recruitFile(() => open(slot), alias);
  // A legacy campaign can predate the pledge on file. Two recorded pledges must agree.
  if (!crew || (faction && crew.faction && crew.faction !== faction)) return [];
  return crew.market?.outfits ?? [];
}

/** Resolve a ship badge from this commander's existing crew record only. */
export function savedPledge(
  commander: string,
  open: (slot: number) => RecruitStore = storage,
  slot = 0,
): Omit<Extract<ToGame, { kind: 'crewPledge' }>, 'slot' | 'request'> {
  const faction = commander.trim() ? checkCrew(() => open(slot), commander).faction : null;
  return { kind: 'crewPledge', commander, faction };
}
