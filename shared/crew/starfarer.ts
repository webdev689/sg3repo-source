// Sol Court's portable crew schema. This is a read-only projection, never a save.
import { reinforced, type ProtectionStats } from './protection.ts';
import { bladeOf, heldBlade, isMelee, meleeGrade, meleeSerial, meleeSlot, soundMelee, type MeleeId } from './melee.ts';
import type { ArmoryChoice } from '../armory.ts';
import { paced } from './crewPace.ts';
import { rankNames, rankForService } from './serviceRank.ts';

import { drills } from './training.ts';
import { active, fieldSources, hasFieldSource, personalities } from './fieldSources.ts';
import type { FieldEffect, FieldRecord, FieldSource } from './fieldSources.ts';
import { type Brought, issuedUtility, isDrone, isSupplyTier, type SupplyTier, throwableOf } from './supplies.ts';

export type Trait = FieldSource;
export type ActiveEffect = Trait & FieldEffect;
export type InjuryEntry = { name: string; count: number };
export interface Starfarer {
  id: string;
  name: string;
  call: string;
  birthplace: string;
  job: string;
  faction: string;
  seed: number;
  rank: string;
  points: number;
  personality: string;
  traits: Trait[];
  /** Only the mustered service record includes the second gun's issued setup. */
  secondary?: ArmoryChoice;
  /** Totals from the two equipped serials at launch. */
  protection?: ProtectionStats;
  melee?: MeleeId;
  meleeTier?: number;
  meleePlus?: number;
  bionics: string[];
  drills: Trait[];
  effects: ActiveEffect[];
  injuries: InjuryEntry[];
  loan: boolean;
  missions: number;
  kills: number;
  rescues: number;
  pack: string;
  utility: string;
  /** Resolved at muster, never a second copy of a purchase on the recruit's file. */
  utilityTier?: SupplyTier;
  throwable: string;
  brought?: Brought;
}
const row = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const label = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 128 && !!value.trim() && !/[\p{Cc}\p{Bidi_Control}]/u.test(value);
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff;
const key = (value: string) => value.trim().toLowerCase();
const categories = ['handling', 'skill', 'habit', 'conditioning'] as const;

/** Read only the member actually supplied by the mission. Never infer identity from appearance. */
export function starfarerRecord(soldier: unknown, owner: string, sources: readonly Trait[] = []): Starfarer | null {
  if (!row(soldier) || (soldier.status !== 'active' && soldier.status !== 'loan')) return null;
  return serviceRecord(soldier, owner, sources);
}

/** Unenlisted applications share the ID and trait definitions. Field selection always rejects them. */
export function starfarerApplicant(soldier: unknown, owner: string): Starfarer | null {
  if (!row(soldier) || soldier.status !== 'candidate') return null;
  return serviceRecord(soldier, owner, []);
}

/** What a record holds, each with its words. */
export function fieldWords(record: FieldRecord, sources: readonly Trait[] = []) {
  const { handling, skill, habit, conditioning } = record;
  // The same field calculator filters expired effects and resolves the affected limb.
  const rows = fieldSources(record).map((entry) => sources.find((source) => source.id === entry.id) ?? entry);
  return {
    traits: rows.filter(({ id }) => [handling, skill, habit, conditioning].includes(id)),
    drills: rows.filter(({ id }) => drills.some((drill) => drill === id)),
    effects: rows.flatMap((entry) => {
      const effect = /^[BE][1-8]$/.test(entry.id) && active(record, entry.id);
      return effect ? [{ ...entry, ...effect }] : [];
    }),
  };
}

export const crossTrained = ({ traits, loan }: Pick<Starfarer, 'traits' | 'loan'>) =>
  !loan && traits.some(({ id }) => id === 'H7');

/** What a mission's rules go by of a soldier (`crates/mission/src/soldier.rs`). */
export function fieldRecord(person: Starfarer): FieldRecord {
  const { traits, drills, effects, bionics } = person,
    { kind: utility, tier: utilityTier } = issuedUtility(person),
    throwable = throwableOf(person);
  const kind = (letter: string) => traits.find(({ id }) => id.startsWith(letter))?.id ?? '';
  return {
    ...{ handling: kind('H'), skill: kind('F'), habit: kind('T'), conditioning: kind('C'), bionics },
    drills: drills.map(({ id }) => id),
    effects: effects.map(({ id, remaining, limb }) => ({ id, remaining, ...(limb !== undefined && { limb }) })),
    ...(person.protection && { protection: person.protection }),
    ...(person.secondary && crossTrained(person) && { secondary: person.secondary }),
    ...heldBlade(person),
    ...(utility !== 'medkit' && { utility }),
    ...((utility === 'ammoCrate' || isDrone(utility)) && { utilityTier }),
    ...(throwable !== 'frag' && {
      throwable,
      ...(person.brought?.kind === throwable && { brought: person.brought.tier }),
    }),
  };
}

/** Whether `value` says what a recruit came with. */
export const isBrought = (value: unknown): value is Brought =>
  row(value) && (value.kind === 'inferno' || value.kind === 'vortex') && isSupplyTier(value.tier);

/** Whether a trait's code is one of its kind there is, or none. */
export const isTrait = (code: unknown, kind: 'H' | 'F' | 'T' | 'C'): code is string =>
  code === '' || (label(code) && code[0] === kind && hasFieldSource(code));

function serviceRecord(soldier: Record<string, unknown>, owner: string, sources: readonly Trait[]): Starfarer | null {
  const {
    id,
    name,
    call,
    home,
    job,
    faction,
    seed,
    rank,
    points,
    personality,
    bionics,
    status,
    missions,
    kills,
    rescues,
    pack,
    utility,
    throwable,
    melee,
    meleeTier,
    meleePlus,
    brought,
  } = soldier;
  if (
    (melee !== undefined && !isMelee(melee)) ||
    (meleeTier !== undefined && (!isMelee(melee) || !meleeGrade(meleeTier))) ||
    (meleePlus !== undefined && (!isMelee(melee) || !reinforced(meleePlus))) ||
    !label(soldier.owner) ||
    key(soldier.owner) !== key(owner) ||
    !label(id) ||
    !/^s[a-z0-9]+-[a-z0-9]+$/.test(id) ||
    !label(name) ||
    !label(call) ||
    !label(home) ||
    !label(job) ||
    !label(faction) ||
    !['Crimson', 'Jovian', 'Saturnian', 'Dorset'].includes(faction) ||
    !count(seed) ||
    !count(points) ||
    !label(rank) ||
    rank !== rankNames[rankForService(points)] ||
    !label(personality) ||
    !/^P[1-8]$/.test(personality) ||
    !count(missions) ||
    !count(kills) ||
    !count(rescues) ||
    !Array.isArray(bionics) ||
    bionics.length > 4 ||
    !bionics.every(label)
  )
    return null;
  const ids = categories.map((category) => soldier[category]);
  // An empty kind is one the Starfarer did not roll; everyone has at least one.
  const valid = (code: unknown, index: number): code is string =>
    isTrait(code, (['H', 'F', 'T', 'C'] as const)[index]!);
  if (!ids.every(valid) || !ids.some(Boolean)) return null;
  const drills = Array.isArray(soldier.drills) ? soldier.drills.filter(label) : [];
  const effects: FieldEffect[] = [];
  if (Array.isArray(soldier.effects))
    for (const effect of soldier.effects) {
      if (!row(effect) || !label(effect.id) || !count(effect.remaining) || !effect.remaining) continue;
      effects.push({ id: effect.id, remaining: effect.remaining, ...(label(effect.limb) && { limb: effect.limb }) });
    }
  const record = { handling: ids[0]!, skill: ids[1]!, habit: ids[2]!, conditioning: ids[3]!, bionics, drills, effects };
  const words = fieldWords(record, sources);
  if (words.traits.length !== ids.filter(Boolean).length) return null;
  const injuries: InjuryEntry[] = [];
  if (row(soldier.injuries))
    for (const [title, total] of Object.entries(soldier.injuries)) {
      if (label(title) && count(total) && total > 0) injuries.push({ name: title, count: total });
    }
  return {
    id,
    name,
    call,
    birthplace: label(soldier.birthplace) ? soldier.birthplace : 'Unrecorded',
    job,
    faction,
    seed,
    rank,
    points,
    personality: personalities[Number(personality.slice(1)) - 1]!,
    ...words,
    bionics: [...bionics],
    injuries,
    loan: status === 'loan',
    missions,
    kills,
    rescues,
    pack: label(pack) ? pack : '',
    utility: label(utility) ? utility : '',
    ...(melee !== undefined && { melee }),
    ...(meleeTier !== undefined && { meleeTier }),
    ...(meleePlus && { meleePlus }),
    throwable: label(throwable) ? throwable : '',
    ...(isBrought(brought) && { brought: { kind: brought.kind, tier: brought.tier } }),
  };
}

export { row as crewRow, label as crewLabel };

/** The crew desk is keyed by commander. The roster can exist without a selected field member. */
export function ownsCrew(
  state: unknown,
  commander: string,
): state is Record<string, unknown> & {
  commander: string;
  soldiers: unknown[];
} {
  return (
    row(state) &&
    state.version === 1 &&
    label(state.commander) &&
    label(commander) &&
    key(state.commander) === key(commander) &&
    Array.isArray(state.soldiers)
  );
}

/** Local crew desk contract: the first selected ID pilots the sortie. Never substitute a reserve. */
export function selectedStarfarer(state: unknown, commander: string, now = Date.now()): Starfarer | null {
  if (
    !ownsCrew(state, commander) ||
    !Array.isArray(state.squad) ||
    state.squad.length > 4 ||
    !Array.isArray(state.guns)
  )
    return null;
  const lead: unknown = state.squad[0];
  if (typeof lead !== 'string') return null;
  const matches = state.soldiers.filter((item: unknown) => row(item) && item.id === lead);
  const member: unknown = matches[0];
  if (
    matches.length !== 1 ||
    !row(member) ||
    member.melee !== undefined ||
    member.meleeTier !== undefined ||
    member.meleePlus !== undefined ||
    member.faction !== state.faction ||
    typeof member.recoveryUntil !== 'number' ||
    member.recoveryUntil > now ||
    !label(member.weapon)
  )
    return null;
  if (
    !state.guns.some(
      (gun: unknown) => row(gun) && gun.owner === state.commander && gun.id === member.weapon && gun.lost === false,
    )
  )
    return null;
  // This read-only desk can see a raw save before the full roster validator runs.
  if (state.goods === undefined) return starfarerRecord(member, commander);
  if (!Array.isArray(state.goods)) return null;
  const equipped = state.goods.filter((item: unknown) => row(item) && item.where === meleeSlot(lead));
  if (!equipped.length) return starfarerRecord(member, commander);
  const blade: unknown = equipped[0];
  if (
    equipped.length !== 1 ||
    member.status !== 'active' ||
    !row(blade) ||
    !soundMelee(blade) ||
    !meleeSerial(blade.id, state.itemSerial) ||
    blade.x !== 0 ||
    blade.y !== 0 ||
    (blade.turned !== undefined && blade.turned !== false) ||
    (blade.locked !== undefined && typeof blade.locked !== 'boolean') ||
    state.goods.some((item: unknown) => row(item) && item !== blade && item.id === blade.id)
  )
    return null;
  return starfarerRecord({ ...member, ...bladeOf(blade) }, commander);
}

export function crewKeys(commander: string) {
  const suffix = encodeURIComponent(key(commander));
  return { primary: 'stargrim.studio14.recruits.v1.' + suffix, legacy: 'stargrim.recruits.v1.' + suffix };
}

/** Both local views validate the same saved snapshot before using it. Hosted rooms do not read the desk. */
export function localCrew(storage: () => { getItem(name: string): string | null }, commander: string): unknown {
  if (!label(commander)) return null;
  try {
    const desk = storage();
    const { primary, legacy } = crewKeys(commander);
    const raw = desk.getItem(primary) ?? desk.getItem(legacy);
    const crew: unknown = raw && raw.length <= 16 * 1024 * 1024 ? JSON.parse(raw) : null;
    paced(crew);
    return crew;
  } catch {
    return null;
  }
}
