// The account's frozen deployment stays in the room. Rally, replay and spectator packets
// can serialize the Soldier without also serializing private serials or gun names.
import type { Foundry } from '../../shared/armory.ts';
import type { CargoGrid } from '../../shared/cargo.ts';
import { validFlightPack } from '../../shared/crew/flightCargo.ts';
import type { Mustered } from '../../shared/crew/muster.ts';
import type { ReturnedPack } from '../../shared/crew/recovery.ts';
import { portableFrame } from '../../shared/crew/recruitRoster.ts';
import { crewLabel } from '../../shared/crew/starfarer.ts';
import { isSupplyTier, type Supplies } from '../../shared/crew/supplies.ts';
import { type Life, mindLike } from '../../shared/minds/life.ts';
import type { Soldier } from '../../shared/rooms/rally.ts';

export interface Issue {
  readonly issued: Mustered;
  readonly supplies: Supplies;
}

// An incomplete account reply cannot become a starter kit or interrupt everyone else's launch.
export function checkedIssue({
  issued,
  supplies,
  pledge: faction,
}: Partial<Issue> & { pledge: Foundry }): Issue | undefined {
  if (!issued?.person || !issued.gun || !supplies || !isSupplyTier(supplies.patch)) return;
  const { person, gun, held, secondaryHeld, pack, down } = issued;
  const serial = (id: unknown) => typeof id === 'string' && /^g[a-z0-9]+$/.test(id);
  if (!portableFrame({ faction }, gun.foundry, gun.variant) || !serial(held)) return;
  if (secondaryHeld !== undefined && (secondaryHeld === held || !serial(secondaryHeld))) return;
  const other = person.secondary;
  if (!!other !== !!secondaryHeld || (other && !portableFrame({ faction }, other.foundry, other.variant))) return;
  if (!crewLabel(person.id) || !crewLabel(person.call) || !crewLabel(person.name)) return;
  for (const list of [person.traits, person.drills, person.effects]) {
    if (!Array.isArray(list) || !list.every((trait) => crewLabel(trait?.id))) return;
  }
  if (!Array.isArray(person.bionics) || !Array.isArray(down) || !pack || !validFlightPack(pack, person)) return;
  return { issued, supplies };
}

const issued = new WeakMap<Soldier, Issue>();
export const issueFor = (soldier: Soldier) => issued.get(soldier);
export const assignIssue = (soldier: Soldier, issue: Issue) => issued.set(soldier, issue);

// A mind stays as private as the issue, and apart from it: what somebody has learned since is no reason to stop a
// countdown, as a change of their kit is.
const lives = new WeakMap<Soldier, Life>();
export const lifeFor = (soldier: Soldier) => lives.get(soldier);
export const assignLife = (soldier: Soldier, life: Life) => lives.set(soldier, life);

/** The life the accounts sent with a pilot, if it is whole. Without one they fly as they did before there were any. */
export function checkedLife(value: unknown): Life | undefined {
  const { mind, nature, hour } = (value ?? {}) as Partial<Life>;
  if (!mindLike(mind) || typeof nature !== 'string' || !/^[0-9a-z.-]{1,80}$/.test(nature)) return;
  return Number.isSafeInteger(hour) && hour! >= 0 ? { mind, nature, hour: hour! } : undefined;
}

// The rules distinguish deployed gear from new field-* finds. Substitutes are local
// to a single pack, never cross a pad and are discarded before settling the receipt.
const alias = (index: number) => 'aboard-' + index;
export function flownPack({ width, height, items }: CargoGrid): CargoGrid {
  return {
    width,
    height,
    items: items.map(({ weapon, ...slot }, index) => {
      const id = alias(index);
      if (!weapon) return { ...slot, id };
      const copy = { ...weapon, id };
      delete copy.nickname;
      return { ...slot, id, weapon: copy };
    }),
  };
}

export function returnedPack(keys: readonly string[], pack: Pick<ReturnedPack, 'items' | 'deployed'>) {
  const serials = new Map(keys.map((id, index) => [alias(index), id]));
  return {
    deployed: pack.deployed.map((id) => serials.get(id) ?? id),
    items: pack.items.map((item) => {
      // Breakdown retains the serial after the material prefix. Recovery checks it against
      // the original deployment, including any field units that topped up the stack.
      const scrap = /^(field-scrap[012]-)(.+)$/.exec(item.id);
      const serial = serials.get(scrap?.[2] ?? item.id);
      if (!serial) return item;
      const id = (scrap?.[1] ?? '') + serial;
      return { ...item, id, ...(item.weapon && { weapon: { ...item.weapon, id } }) };
    }),
  };
}
