import type { ProtectionStats } from './protection.ts';
import type { MeleeId } from './melee.ts';
import type { ArmoryChoice } from '../armory.ts';
import type { Grenade, SupplyTier, Utility } from './supplies.ts';
import { drills } from './training.ts';

// Sol Court, the field calculator and the Starfarer ID read the same descriptions.
// Effects are applied only while they have deployments left. The one to four permanent traits stay in roster order.
export interface FieldEffect {
  id: string;
  remaining: number;
  limb?: string;
}
export interface FieldRecord {
  handling: string;
  /** A second fitted gun goes down only with a Cross-Trained soldier. No serial is shared. */
  secondary?: ArmoryChoice;
  /** Totals from the two equipped serials at launch. */
  protection?: ProtectionStats;
  melee?: MeleeId;
  readonly meleeTier?: number;
  readonly meleePlus?: number;
  skill: string;
  habit: string;
  conditioning: string;
  pack?: string;
  drills: readonly string[];
  effects: readonly FieldEffect[];
  bionics: readonly string[];
  /** Absent for Medpatches. The active box or drone carries the grade of this soldier's commander. */
  utility?: Exclude<Utility, 'medkit'> | 'none';
  utilityTier?: SupplyTier;
  /** Where their throwing slot holds no Frags: what it holds, and the grade they brought where it is their own. */
  throwable?: Grenade;
  brought?: SupplyTier;
}

export interface FieldSource {
  id: string;
  name: string;
  text: string;
}

export const personalities = [
  'Guardian',
  'Pragmatist',
  'Perfectionist',
  'Daredevil',
  'Loner',
  'Loyalist',
  'Skeptic',
  'Joker',
] as const;

const descriptions: Record<string, [string, string]> = {
  H1: ['Steady', 'Each shot adds 5% less recoil.'],
  H2: ['Patient', 'Aiming narrows spread by an extra 25%. Reload and vent speed drop by 10%.'],
  H3: ['Restless', 'Reload and vent speed rise by 15%. Hip-fire spread widens by 25%.'],
  H4: ['Close Quarters', 'Hip-fire spread narrows by 15%. Aimed spread widens by 10%.'],
  H5: ['Firm Grip', 'Each shot adds 15% less recoil. Raising the sights takes 10% longer.'],
  H6: ['Quick Draw', 'Fire 15% sooner after a sprint or weapon switch. Each shot adds 10% more recoil.'],
  H7: ['Cross-Trained', 'Equip a second weapon. With both equipped, each carries 25% less reserve ammo.'],
  F1: ['First Responder', 'Revive a downed squadmate in 10% less time.'],
  F2: ['Bearer', 'Carrying a squadmate slows you down 25% less.'],
  F3: ['Climber', 'Climb ledges in 12% less time.'],
  F4: ['Grenadier', 'Ready a throwable in 12% less time.'],
  F5: [
    'Quartermaster',
    'Search containers and collect their contents 15% faster. Carry one pack size larger, up to Large.',
  ],
  F6: ['Technician', 'Repairs and equipment tasks take 12% less time. Mission timers stay the same.'],
  T1: ['Buddy System', 'Recover stamina 10% faster within 8 m of a standing squadmate.'],
  T2: ['Independent', 'Recover stamina 8% faster when no standing squadmate is within 12 m.'],
  T3: ['Light Footed', 'Crouch-walking reduces the distance enemies can hear you by 15%.'],
  T4: [
    'Checks the Corners',
    'Walk or crouch for 2 seconds without sprinting. Raise the sights 10% sooner on your next aim, once every 5 seconds.',
  ],
  T5: [
    'Packs Light',
    'Sprinting costs 8% less stamina without a support weapon or boost pack. Carry one pack size smaller, down to Small.',
  ],
  T6: [
    'Keeps Count',
    'At 25% ammo or less, highlight your ammo and mark the nearest known supply point. Primary ammo includes reserves.',
  ],
  C1: ['Sturdy', 'At full strength you have 10 extra HP and 5 less stamina.'],
  C2: ['Distance Runner', 'At full strength you have 15 extra stamina and 5 less HP.'],
  C3: ['Quick Breath', 'Recover stamina 15% faster. You have 5 less stamina at full strength.'],
  C4: ['Efficient Stride', 'Sprinting costs 10% less stamina. Recover stamina 5% more slowly.'],
  C5: [
    'Fast Healer',
    'Trauma kits and field supplies restore up to 50 HP instead of 40. You have 5 less stamina at full strength.',
  ],
  C6: [
    'Second Wind',
    'Below 50 HP, avoid damage, attacks and sprints for 8 seconds. Recover 2 HP per second up to 50 HP, with a 20 HP limit per mission.',
  ],
  Rescue: ['Rescue', 'Pick up a squadmate 10% sooner.'],
  Equipment: ['Equipment', 'Ready a utility 10% sooner.'],
  Movement: ['Movement', 'Recover from a hard landing 10% sooner.'],
  E1: ['Return the Favor', 'The speed penalty for carrying a squadmate drops by 20%.'],
  E2: ['Second Thoughts', 'After a sprint, readying a firearm takes 8% longer when no squadmate is within 12 m.'],
  E3: [
    'Careful Return',
    'Spend 6% more stamina on sprints. When you walk in a crouch, enemies must be 10% closer to hear you.',
  ],
  E4: ['Empty Seat', 'A squadmate can reply to your message at the memorial.'],
  E5: [
    'Under Fire',
    'Ready a firearm 12% sooner after the first completed revive or safe drop of a squadmate each mission.',
  ],
  E6: ['Last One Standing', 'Recover stamina 10% faster while no other squadmate is standing.'],
  E7: ['A Quiet Run', 'Talk about the last mission aboard the vessel.'],
  E8: ['Remembering a rescue', 'Remember who helped whom and where.'],
  B1: ['Relief', 'The speed penalty for carrying a squadmate drops by 20%.'],
  B2: ['Adapted', 'After a sprint, ready a firearm 6% sooner.'],
  B3: ['Rehearsed', 'Stand still for 1 second to narrow aimed spread by 8%.'],
  B4: ['Back in Action', 'After a sprint, ready a firearm 10% sooner.'],
  B5: ['Self-Reliant', 'Recover stamina 10% faster when no standing squadmate is within 12 m.'],
  B6: ['In Step', 'Recover stamina 10% faster within 8 m of a standing squadmate.'],
  B7: ['Guarded', 'After a sprint, readying a firearm takes 8% longer.'],
  B8: ['Overextended', 'Spend 10% more stamina on sprints.'],
};

export function hasFieldSource(id: string): boolean {
  return Object.hasOwn(descriptions, id);
}

export function active(soldier: FieldRecord, id: string) {
  return soldier.effects.find((item) => item.id === id && item.remaining > 0);
}

// Only the limb involved in this event counts. A second fitting cannot double a bonus.
export function affectedLimb(soldier: FieldRecord, effect?: FieldEffect) {
  if (!effect) return;
  const limb = effect.limb ?? (soldier.bionics.length === 1 ? soldier.bionics[0] : undefined);
  if (!limb || !soldier.bionics.includes(limb)) return;
  return limb.endsWith('arm') ? 'arm' : 'leg';
}

export function fieldSources(soldier: FieldRecord) {
  // A malformed drill or temporary effect must never grant another permanent trait.
  const ids = [soldier.handling, soldier.skill, soldier.habit, soldier.conditioning].filter(
    (id, slot) => id[0] === 'HFTC'[slot],
  );
  for (const drill of soldier.drills) if (drills.some((name) => name === drill)) ids.push(drill);
  for (const item of soldier.effects) if (item.remaining > 0 && /^[BE][1-8]$/.test(item.id)) ids.push(item.id);
  const sources: FieldSource[] = [];
  for (const id of new Set(ids)) {
    if (!hasFieldSource(id)) continue;
    const [name, detail] = descriptions[id]!;
    let text = detail;
    if (id === 'B2' || id === 'B7') {
      const limb = affectedLimb(soldier, active(soldier, id));
      if (!limb) continue;
      if (limb === 'leg')
        text = id === 'B2' ? 'Spend 6% less stamina on sprints.' : 'Spend 8% more stamina on sprints.';
    }
    sources.push({ id, name, text });
  }
  return sources;
}
