// These are preferences, not item grants. The same desk operations perform every change of ownership,
// storage position and equipment. A gun's fittings, service and identity travel with its serial.
import { weaponStats } from '../../shared/armory.ts';
import { usualFrame } from './commandMeta.ts';
import type { Habits } from './commandHabits.ts';
import { isSupplyKind, splitBlocked, transferFit, type CargoItem } from '../../shared/cargo.ts';
import type { Pilot } from '../../shared/commanders.ts';
import {
  countCargo,
  hardware,
  isPart,
  isSkin,
  spareCargo,
  STACK_MOST,
  vessel,
  type Part,
} from '../../shared/crew/cargo.ts';
import { assignGear } from '../../shared/crew/gearDesk.ts';
import { gunRecord, type MarketWeapon } from '../../shared/crew/marketWeapon.ts';
import { masteryLevels, masteryOf, raiseMastery } from '../../shared/crew/mastery.ts';
import { isMelee, meleeOf, type MeleeId } from '../../shared/crew/melee.ts';
import {
  isProtection,
  protectionCost,
  protectionSlot,
  protectionStats,
  wornSlots,
  type Protection,
} from '../../shared/crew/protection.ts';
import { armory, reservedGear, type Applicant, type Roster } from '../../shared/crew/recruitRoster.ts';
import { storageOf } from '../../shared/crew/storage.ts';
import {
  gradeOf,
  suppliesOf,
  throwableOf,
  utilityOf,
  type Throwable,
  type Utility,
} from '../../shared/crew/supplies.ts';
import { compatible, tuningOf } from '../../shared/crew/weaponKit.ts';
import { modifyGear, upgradePlan } from '../../shared/crew/workshop.ts';

export type Preferences = Habits & { fashion?: number; alternative?: number; device?: number; specialist?: number };
export type Role = Pilot['role'];
const preferredBlade: Record<Role, MeleeId> = {
  Medic: 'honorblade',
  Scout: 'shiv',
  Gunner: 'cleaver',
  Engineer: 'estoc',
};
export const utilityChoice: Record<Role, Utility> = {
  Medic: 'medDrone',
  Scout: 'supportDrone',
  Gunner: 'ammoCrate',
  Engineer: 'supportDrone',
};
export const grenadeChoice: Record<Role, Throwable> = {
  Medic: 'vortex',
  Scout: 'inferno',
  Gunner: 'inferno',
  Engineer: 'vortex',
};

export function readyCrew(crew: Roster, preferred?: string) {
  const place = (id: string) =>
    id === preferred ? -1 : crew.squad.indexOf(id) === -1 ? crew.squad.length : crew.squad.indexOf(id);
  return crew.soldiers
    .filter((person) => person.status === 'active' && !person.loan)
    .sort((a, b) => place(a.id) - place(b.id));
}

// Compute output from the current weapon table and the actual serial upgrades.
// A balance patch changes both purchase and equipment scores on the next visit.
export function fitScore(role: Role, stats: ReturnType<typeof weaponStats>) {
  const sustained = (stats.damage * stats.mag) / ((60 * stats.mag) / stats.rpm + stats.reload);
  const range = Math.min(stats.range, role === 'Scout' ? 90 : 40);
  const reserve = Math.min(1, (stats.capacity * stats.damage) / 6000);
  return Math.min(8, sustained / 50 + range / (role === 'Scout' ? 24 : 42) + reserve);
}

export function gunScore(role: Role, gun: MarketWeapon, secondary = false) {
  const frame = (gun.variant ?? 0) >> 1;
  const match = secondary ? frame === 4 : frame + 1 === usualFrame[role];
  const balance =
    gun.variant === undefined ? 0 : fitScore(role, weaponStats(gun.variant, gun.archetype, tuningOf(gun)));
  return (
    balance +
    gun.tier * 12 +
    gun.level +
    (gun.plus ?? 0) * 3 +
    (match ? 9 : 0) +
    gun.perks.filter((value) => value.active).length * 2 +
    Object.values(gun.attachments ?? {}).reduce((sum, part) => sum + part.tier + 1, 0)
  );
}

export function wornScore(role: Role, kind: MeleeId | Protection, tier: number, plus = 0) {
  if (isMelee(kind)) {
    const blade = meleeOf(kind, tier, plus);
    return (
      (blade.quick.damage * 1000) / blade.quick.ms + blade.heavy.reach * 4 + Number(kind === preferredBlade[role]) * 6
    );
  }
  const { hp, stamina } = protectionStats(kind, tier, plus);
  const speed = role === 'Scout' ? 2 : role === 'Gunner' ? 0.35 : role === 'Medic' ? 1.1 : 0.65;
  return hp + stamina * speed;
}

// A primary goes to a permanent soldier before any spare is considered for a second slot.
function arm(crew: Roster, role: Role, people: Applicant[], habits?: Preferences) {
  const rate = (gun: MarketWeapon, secondary: boolean) => {
    const base = gunScore(role, gun, secondary);
    if (secondary || gun.variant === undefined) return base;
    const frame = 1 + (gun.variant >> 1);
    if (habits?.alternative === frame) return base + 12;
    if (habits?.frame === frame) return base + 6;
    if (habits?.specialist === frame) return base + 5;
    return base + (habits?.fashion === frame ? 3 : 0);
  };
  const used = new Set(
    people.flatMap((person) => (person.secondary ? [person.weapon, person.secondary] : [person.weapon])),
  );
  if (!crew.guns.some((copy) => !copy.locked && !copy.loan && !copy.lost && !used.has(copy.id))) return;
  const guns = armory(crew).flatMap((copy) => {
    const weapon = gunRecord(copy);
    return weapon ? [{ weapon, locked: copy.locked }] : [];
  });
  for (const secondary of [false, true])
    for (const person of people) {
      if (secondary && (person.handling !== 'H7' || !person.weapon)) continue;
      const current = secondary ? person.secondary : person.weapon;
      const equipped = guns.find(({ weapon }) => weapon.id === current);
      if (equipped?.locked) continue;
      let score = equipped ? rate(equipped.weapon, secondary) : -1;
      let selected: string | undefined;
      for (const { weapon, locked } of guns) {
        if (locked || used.has(weapon.id)) continue;
        const value = rate(weapon, secondary);
        if (value > score) {
          score = value;
          selected = weapon.id;
        }
      }
      if (!selected) continue;
      assignGear(crew, { id: person.id, gun: selected, slot: secondary ? 'secondary' : 'primary' });
      if (current) used.delete(current);
      used.add(selected);
    }
}

function wear(crew: Roster, role: Role, id: string) {
  for (const slot of wornSlots) {
    const where = slot + '-' + id;
    const current = crew.goods?.find((entry) => entry.where === where);
    if (current?.locked) continue;
    let score =
      current && (isMelee(current.kind) || isProtection(current.kind))
        ? wornScore(role, current.kind, current.tier, current.plus)
        : slot === 'melee'
          ? wornScore(role, 'honorblade', 0)
          : 0;
    let best: CargoItem | undefined;
    for (const piece of crew.goods ?? []) {
      if (piece.locked || (piece.where && piece.where !== vessel && piece.where !== id)) continue;
      const { kind, tier, plus } = piece;
      if (!isMelee(kind) && !isProtection(kind)) continue;
      if ((isMelee(kind) ? 'melee' : protectionSlot(kind)) !== slot) continue;
      const value = wornScore(role, kind, tier, plus);
      if (value > score) {
        best = piece;
        score = value;
      }
    }
    if (!best) continue;
    if (isMelee(best.kind)) assignGear(crew, { id, melee: best.kind, item: best.id });
    else assignGear(crew, { id, protection: 'equip', item: best.id });
  }
}

function supplies(crew: Roster, role: Role, person: Applicant, habits?: Preferences) {
  const { id } = person;
  const stores = suppliesOf(crew.market);
  const preferred = utilityChoice[role];
  const fitted = crew.guns.find((item) => item.id === person.weapon && !item.lost);
  const frame = fitted && typeof fitted.type === 'number' ? 1 + (fitted.type >> 1) : 0;
  const pair = habits?.alternative === frame ? habits.device : habits?.frame === frame ? habits.utility : undefined;
  const utility =
    pair === 1
      ? 'medkit'
      : pair === 2
        ? 'repairTool'
        : preferred === 'ammoCrate' ||
            (preferred === 'medDrone' && stores.medDrone !== undefined) ||
            (preferred === 'supportDrone' && stores.supportDrone !== undefined)
          ? preferred
          : role === 'Engineer'
            ? 'repairTool'
            : 'medkit';
  if (utilityOf(person) !== utility) assignGear(crew, { id, utility });
  let best = throwableOf(person);
  let grade = gradeOf(person, stores, best) ?? -1;
  for (const grenade of ['frag', 'vortex', 'inferno'] as const) {
    const tier = gradeOf(person, stores, grenade);
    if (tier === undefined || tier < grade || (tier === grade && grenade !== grenadeChoice[role])) continue;
    best = grenade;
    grade = tier;
  }
  if (best !== throwableOf(person)) assignGear(crew, { id, throwable: best });
}

// Bring loose finds back to the hold, including the former primary displaced by a recovered gun.
// Carry one spare utility or grenade stack per kind when it fits and leave cells free for finds.
function pack(crew: Roster, person: Applicant) {
  const { id } = person;
  const unload = crew.guns.filter((copy) => copy.stowed?.where === id && !copy.locked).map((copy) => copy.id);
  const take = new Set<string>([throwableOf(person), utilityOf(person)]);
  const seen = new Set<string>();
  for (const item of crew.goods ?? []) {
    if (item.where !== id || item.locked) continue;
    if (!isSupplyKind(item.kind) || !take.has(item.kind) || seen.has(item.kind)) unload.push(item.id);
    else seen.add(item.kind);
  }
  const move = (serial: string, from: string, to: string) => {
    const grids = storageOf(crew);
    const item = grids[from]!.items.find((slot) => slot.id === serial);
    if (!item || splitBlocked(item, to, reservedGear(crew))) return;
    const spot = transferFit(grids[to]!, item, to);
    if (!spot) return;
    assignGear(
      crew,
      { id, cargo: { action: 'move', item: serial, from, to, x: spot.x, y: spot.y, turned: !!spot.turned } },
      grids,
    );
  };
  for (const serial of unload) move(serial, id, vessel);
  for (const kind of take) {
    if (seen.has(kind) || !isSupplyKind(kind)) continue;
    const spare = crew.goods?.find((item) => (item.where ?? vessel) === vessel && !item.locked && item.kind === kind);
    if (spare) move(spare.id, vessel, id);
  }
}

export function betterPart(weapon: MarketWeapon, part: Part, tier: number) {
  if (weapon.variant === undefined || !compatible(weapon.variant, part)) return false;
  const current = weapon.attachments?.[hardware[part][1]];
  return !current || tier > current.tier;
}

function fit(crew: Roster, gun: string) {
  const copy = crew.guns.find((item) => item.id === gun);
  if (!copy || copy.locked || copy.loan || copy.lost) return;
  const weapon = gunRecord(copy);
  if (!weapon) return;
  const parts = new Map<string, { item: Part; tier: number }>();
  for (const { kind, tier, locked, where } of crew.goods ?? []) {
    if (locked || (where ?? vessel) !== vessel || !isPart(kind) || !betterPart(weapon, kind, tier)) continue;
    const slot = hardware[kind][1];
    const old = weapon.attachments?.[slot];
    if (old && countCargo(crew, old.item, old.tier) >= STACK_MOST) continue;
    if ((parts.get(slot)?.tier ?? -1) < tier) parts.set(slot, { item: kind, tier });
  }
  for (const part of parts.values()) modifyGear(crew, { kind: 'fit', gun, ...part });
  const finish =
    !weapon.skin && crew.goods?.find((item) => !item.locked && (item.where ?? vessel) === vessel && isSkin(item.kind));
  if (finish && isSkin(finish.kind)) modifyGear(crew, { kind: 'skin', gun, skin: finish.kind });
}

export function equipCrew(crew: Roster, role: Role, preferred?: string, habits?: Preferences) {
  const people = readyCrew(crew, preferred);
  arm(crew, role, people, habits);
  const dress = crew.goods?.some(
    ({ kind, where, locked }) =>
      !locked &&
      (isProtection(kind) || isMelee(kind)) &&
      (!where || where === vessel || people.some((person) => person.id === where)),
  );
  const modify = crew.goods?.some(({ kind, locked }) => !locked && (isPart(kind) || isSkin(kind)));
  for (const person of people) {
    if (dress) wear(crew, role, person.id);
    supplies(crew, role, person, habits);
    pack(crew, person);
    if (!modify) continue;
    fit(crew, person.weapon);
    if (person.secondary) fit(crew, person.secondary);
  }
}

/** Claim only earned mastery. Spend available workshop stock on the lead's firearm first. */
export function improveCrew(crew: Roster, reserve: number, preferred?: string) {
  for (const person of readyCrew(crew, preferred)) {
    const copy = crew.guns.find((gun) => gun.id === person.weapon);
    const weapon = copy && gunRecord(copy);
    if (weapon && weapon.variant !== undefined && !copy?.locked) {
      const { level, xp } = masteryOf(crew, weapon.variant);
      const next = masteryLevels[level];
      if (next && xp >= next.xp && crew.credits >= next.price + reserve) raiseMastery(crew, weapon.variant);
      const plan = upgradePlan(weapon);
      if (plan?.ready && spareCargo(crew, plan.item) >= plan.cost + Number(plan.item === 'material'))
        modifyGear(crew, { kind: plan.kind, gun: weapon.id });
    }
    for (const slot of wornSlots) {
      const piece = crew.goods?.find((item) => item.where === slot + '-' + person.id && !item.locked);
      if (!piece) continue;
      const cost = protectionCost(piece.tier, piece.plus);
      if (!cost || spareCargo(crew, cost.item) < cost.count + Number(cost.item === 'material')) continue;
      assignGear(crew, { id: person.id, item: piece.id, protection: 'upgrade' });
      break;
    }
  }
}
