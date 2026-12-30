// Promotions compare two settled reads of the same crew. A receipt can cover several missions or a
// workshop order. Nothing here spends materials, awards experience or changes either save.
import { careerOf, type CommanderProgress } from '../../../shared/crew/commanderCareer.ts';
import { crossTrained, type WeaponSlot } from '../../../shared/crew/gearDesk.ts';
import { gunRecord, type MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { aboard, armory, type RecruitFaction, type Roster } from '../../../shared/crew/recruitRoster.ts';
import { rankForService } from '../../../shared/crew/serviceRank.ts';
import { starfarerRecord, type Starfarer } from '../../../shared/crew/starfarer.ts';
import { tuningOf } from '../../../shared/crew/weaponKit.ts';
import { upgradePlan } from '../../../shared/crew/workshop.ts';

interface Equipped {
  person: Starfarer;
  weapon: MarketWeapon & { variant: number };
  slot: WeaponSlot;
}

interface Steps {
  commander: string;
  faction: RecruitFaction;
  from: number;
  to: number;
}

type WeaponChange = Steps &
  Equipped & {
    unlocked: string[];
    /** Increase as a percentage of base damage, excluding attachments and other changes. */
    damageBonus: number;
  };

export type Promotion =
  | (Steps & { kind: 'commander'; progress: CommanderProgress; gain: number })
  | (Steps & { kind: 'soldier'; person: Starfarer; gain: number })
  | (WeaponChange & { kind: 'weapon' })
  | (WeaponChange & { kind: 'overcharge' })
  | (WeaponChange & { kind: 'ready' });

/** Only the serial assigned to a serving soldier qualifies. Cargo, loans and lost copies never count. */
function serving(crew: Roster) {
  const people = new Map<string, Starfarer>();
  const weapons = new Map<string, Equipped>();
  const guns = new Map(armory(crew).map((gun) => [gun.id, gun]));
  for (const member of aboard(crew)) {
    const person = starfarerRecord(member, crew.commander);
    if (!person || person.loan || person.faction !== crew.faction) continue;
    people.set(person.id, person);
    for (const slot of ['primary', 'secondary'] as const) {
      if (slot === 'secondary' && (!member.weapon || !crossTrained(person))) continue;
      const id = slot === 'primary' ? member.weapon : member.secondary;
      if (!id || weapons.has(id)) continue;
      const gun = guns.get(id);
      if (!gun || gun.owner !== crew.commander || gun.f !== crew.faction) continue;
      const weapon = gunRecord(gun);
      if (weapon?.variant === undefined) continue;
      weapons.set(id, { person, slot, weapon: { ...weapon, variant: weapon.variant } });
    }
  }
  return { people, weapons };
}

// Use the field calculator with the same fittings on both sides, even if a part changed during a reconnect.
function bonus(weapon: MarketWeapon, level: number, plus: number) {
  return tuningOf({ ...weapon, level, plus }).damage ?? 0;
}

/** Both rosters come from recruitFile, which brings legacy XP and service points onto the current scale. */
export function promotions(before: Roster, after: Roster): Promotion[] {
  const { commander, faction, banked } = after;
  if (!faction || before.commander !== commander || before.faction !== faction || before.seed !== after.seed) return [];
  const owner = { commander, faction };
  const news: Promotion[] = [];
  if (banked !== undefined && before.banked !== undefined && banked > before.banked) {
    const progress = careerOf(banked);
    const from = careerOf(before.banked).level;
    if (progress.level > from)
      news.push({ ...owner, kind: 'commander', from, to: progress.level, progress, gain: banked - before.banked });
  }
  const old = serving(before);
  const current = serving(after);
  for (const person of current.people.values()) {
    const prior = old.people.get(person.id);
    if (!prior || prior.seed !== person.seed) continue;
    const from = rankForService(prior.points);
    const to = rankForService(person.points);
    if (to > from) news.push({ ...owner, kind: 'soldier', person, from, to, gain: person.points - prior.points });
  }
  for (const [id, equipped] of current.weapons) {
    const { weapon } = equipped;
    const prior = old.weapons.get(id)?.weapon;
    if (!prior || prior.variant !== weapon.variant || prior.level > weapon.level) continue;
    const from = prior.level;
    const to = weapon.level;
    const was = prior.plus ?? 0;
    const plus = weapon.plus ?? 0;
    const copy = { ...owner, ...equipped };
    if (to > from) {
      const unlocked = weapon.perks.filter((perk) => perk.active && perk.level > from).map((perk) => perk.name);
      const damageBonus = bonus(weapon, to, was) - bonus(weapon, from, was);
      news.push({ ...copy, kind: 'weapon', from, to, unlocked, damageBonus });
    } else if (prior.xp < prior.perLevel && to < weapon.cap && upgradePlan(weapon)?.ready) {
      news.push({ ...copy, kind: 'ready', from, to: to + 1, unlocked: [], damageBonus: 0 });
    }
    if (plus > was) {
      const damageBonus = bonus(weapon, to, plus) - bonus(weapon, to, was);
      news.push({ ...copy, kind: 'overcharge', from: was, to: plus, unlocked: [], damageBonus });
    }
  }
  return news;
}
