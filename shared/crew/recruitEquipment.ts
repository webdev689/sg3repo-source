import { FOUNDRY_MODELS, type Foundry } from '../armory.ts';
import { armor } from './protection.ts';
import { roll } from './recruitIdentity.ts';
import type { Applicant } from './recruitRoster.ts';
import { isThrowable, throwables, utilities } from './supplies.ts';
import { equipmentGrade } from './weaponKit.ts';

// Preserve existing enlistment rolls. Crew unlocks are assigned at the gear desk.
const starterUtilities = [utilities.medkit, utilities.repairTool];
const grenades = Object.keys(throwables).filter(isThrowable);

/** Save this choice at draw time. Removing a neighbor or keeping a pin must never change the offer. */
export function recruitPair(key: string, faction: Foundry, waiting: readonly Applicant[]) {
  const frames = FOUNDRY_MODELS[faction].map((_name, model) => model * 2);
  const first = Math.floor(roll(key, 'throwable') * grenades.length);
  for (let i = 0; i < grenades.length; i++) {
    const thrown = grenades[(first + i) % grenades.length]!;
    const available = frames.filter(
      (frame) =>
        !waiting.some((other) => (other.arrivalFrame ?? 0) === frame && other.throwable === throwables[thrown]),
    );
    if (available.length) {
      const frame = available[Math.floor(roll(key, 'model') * available.length)]!;
      return { frame, thrown };
    }
  }
  throw Error('No distinct weapon and throwable pair remains.');
}

export function recruitUtility(key: string) {
  if (roll(key, 'utility present') < 1 / 3) return utilities.none;
  return starterUtilities[Math.floor(roll(key, 'utility') * starterUtilities.length)]!;
}

/** Legacy applicants keep the carbine they saw and have no signing armor. */
export function startingArmor(person: Applicant) {
  if (person.arrivalFrame === undefined || roll(person.seed, 'equipment', 'armor present') < 0.5) return;
  const kind = armor[Math.floor(roll(person.seed, 'equipment', 'armor model') * armor.length)]!;
  return { kind, tier: equipmentGrade(person.seed, 'armor grade') };
}
