// The accounts supply each pilot's actual field issue. Only the public loadout goes on the rally.
import { FACTION_NAMES, type Foundry } from '../../shared/armory.ts';
import { type Pilot, validPilot, validTactics } from '../../shared/commanders.ts';
import { gunLevels, gunRecord } from '../../shared/crew/marketWeapon.ts';
import { rollTraits, tuningOf } from '../../shared/crew/weaponKit.ts';
import { openingRecruit, standardRoll } from '../../shared/crew/recruitRoster.ts';
import { trainingSlots } from '../../shared/crew/serviceRank.ts';
import { crewLabel, crewRow, fieldRecord, starfarerRecord } from '../../shared/crew/starfarer.ts';
import { assignIssue, assignLife, checkedIssue, checkedLife, type Issue } from './missionIssue.ts';
import { PADS, type Soldier } from '../../shared/rooms/rally.ts';

const roles = {
  Medic: { weapon: 0, skill: 'F1', drills: ['Rescue', 'Equipment'] },
  Scout: { weapon: 4, skill: 'F3', drills: ['Movement', 'Rescue'] },
  Gunner: { weapon: 2, skill: 'F2', drills: ['Equipment', 'Movement'] },
  Engineer: { weapon: 6, skill: 'F6', drills: ['Equipment', 'Rescue'] },
} as const satisfies Record<Pilot['role'], { weapon: number; skill: string; drills: readonly string[] }>;

const habits = { Careful: 'T4', Bold: 'T2', Loyal: 'T1', Restless: 'T5', Quiet: 'T3' } as const;
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 0xffffffff;

type Assignment = Pick<
  Pilot,
  'id' | 'name' | 'role' | 'trait' | 'pledge' | 'seed' | 'level' | 'kit' | 'sorties' | 'wins'
>;

function assigned(value: unknown): value is Assignment & Partial<Issue> {
  return (
    crewRow(value) &&
    validPilot(value.id) &&
    crewLabel(value.name) &&
    value.name.length <= 40 &&
    typeof value.pledge === 'string' &&
    Object.hasOwn(FACTION_NAMES, value.pledge) &&
    typeof value.role === 'string' &&
    Object.hasOwn(roles, value.role) &&
    typeof value.trait === 'string' &&
    Object.hasOwn(habits, value.trait) &&
    count(value.seed) &&
    count(value.level) &&
    value.level > 0 &&
    count(value.kit) &&
    value.kit <= 4 &&
    count(value.sorties) &&
    count(value.wins)
  );
}

/** A contested front only admits the side actually chosen. The accounts select the candidates. */
export function reserves(available: readonly Soldier[] | undefined, ours: Foundry | undefined) {
  const relief = available?.filter((soldier) => !ours || soldier.faction === ours);
  return relief?.length ? { relief } : {};
}

/** Never trust a page's squad IDs, equipment, identity or rank for a reinforcement. */
export function reliefOf(value: unknown): Soldier[] {
  if (!Array.isArray(value)) return [];
  const reserves: Soldier[] = [];
  const seen = new Set<string>();
  for (const entry of value.slice(0, 16) as unknown[]) {
    if (!assigned(entry) || seen.has(entry.id)) continue;
    const { name, id, pledge, kit, role, trait, level } = entry;
    // Stored pre-issue room arrivals can still be replayed. New arrivals require
    // the account's actual, fit member, including their independently fitted gun.
    const issue = checkedIssue(entry);
    const current = 'issued' in entry || 'supplies' in entry ? issue?.issued : legacy(entry);
    if (!current || !current.gun || current.unfit || current.person?.faction !== pledge) continue;
    const { person, gun } = current;
    const tag =
      'union' in entry && typeof entry.union === 'string' ? / \[([A-Z]{4})\]$/.exec(entry.union)?.[1] : undefined;
    const soldier: Soldier = {
      name: person.name,
      call: person.call,
      seed: person.seed,
      faction: pledge,
      points: person.points,
      gun,
      ...(person.uniform && { uniform: person.uniform }),
      field: fieldRecord(person),
      relief: {
        ...(tag && { tag }),
        id,
        name,
        role,
        trait,
        level,
        kit: issue?.issued.grade?.tier ?? kit,
        ...('tactics' in entry &&
          validTactics(entry.tactics) && {
            tactics: {
              style: entry.tactics.style,
              resolve: entry.tactics.resolve,
              caution: entry.tactics.caution,
              rescue: entry.tactics.rescue,
              focus: entry.tactics.focus,
              ...(entry.tactics.priority && { priority: entry.tactics.priority }),
              ...(entry.tactics.backup && { backup: entry.tactics.backup }),
              ...(entry.tactics.reserve && { reserve: entry.tactics.reserve }),
              ...(entry.tactics.plan && { plan: entry.tactics.plan }),
              ...(entry.tactics.drill && { drill: { ...entry.tactics.drill } }),
            },
          }),
      },
    };
    if (issue) assignIssue(soldier, issue);
    const life = 'life' in entry && checkedLife(entry.life);
    if (life) assignLife(soldier, life);
    reserves.push(soldier);
    seen.add(id);
    if (reserves.length === PADS - 1) break;
  }
  return reserves;
}

function legacy(entry: Assignment) {
  const { name, pledge, seed, role, trait, kit, sorties, wins } = entry;
  const { weapon, drills, skill } = roles[role];
  const points = Math.min(100, sorties + wins * 2);
  const member = openingRecruit(name, { seed, points });
  const person = starfarerRecord(
    { ...member, faction: pledge, skill, habit: habits[trait], drills: drills.slice(0, trainingSlots(points)) },
    name,
  );
  if (!person) return;
  // Both art variants use the same gun family. A veteran keeps their own identity and equipment.
  const variant = weapon + (seed & 1);
  // The grade rolls the traits. The weapon shares the pilot's level up to the ordinary weapon cap.
  const issued = gunRecord({
    ...standardRoll(),
    id: '',
    f: pledge,
    type: variant,
    rarity: kit,
    level: Math.min(gunLevels, entry.level),
    perks: rollTraits('relief' + seed, pledge, kit),
    lost: false,
    history: [],
    standard: false,
    owner: name,
  });
  if (!issued) return;
  const gun = {
    foundry: pledge,
    variant,
    sight: kit >= 2 ? 1 : 0,
    tuning: tuningOf(issued),
    perks: issued.perks.filter(({ active }) => active).map(({ name }) => name),
  };
  return { person, gun, unfit: null };
}
