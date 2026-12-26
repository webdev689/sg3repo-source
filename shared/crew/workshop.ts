import { variantFor, archetypesFor, type Archetype } from '../armory.ts';
import {
  addCargo,
  hardware,
  isPart,
  isSkin,
  itemName,
  moveCargo,
  takeCargo,
  validStack,
  yieldFor,
  type Address,
  type Material,
  type Part,
  type Skin,
  type Slot,
} from './cargo.ts';
import { boardOf, stale } from './gearDesk.ts';
import { gunLevels, gunRecord, gunXp, type MarketWeapon } from './marketWeapon.ts';
import { roll } from './recruitIdentity.ts';
import { storeGun, type Roster } from './recruitRoster.ts';
import { recruitFile, type RecruitStore } from './recruitSave.ts';
import { crewRow as row } from './starfarer.ts';
import { GUNS_MOST } from './weaponFind.ts';
import { compatible, rollTraits } from './weaponKit.ts';

export { yieldFor };

export function awardGun(
  crew: Roster,
  variant: number,
  tier: number,
  seed: string,
  history: string,
  archetype?: Archetype,
) {
  if (!crew.faction || crew.guns.length >= GUNS_MOST) throw Error('Make room in the armory first.');
  const options = archetypesFor(variant);
  const rate = archetype ?? options[Math.floor(roll(seed, 'rate') * options.length)]!;
  if (!options.includes(rate)) throw Error('Unsupported fire rate.');
  const perks = rollTraits(seed, crew.faction, tier);
  const id = storeGun(crew, variantFor(variant, rate), history, { found: { rarity: tier, perks } });
  crew.guns.at(-1)!['archetype'] = rate;
  return id;
}
export type Modification =
  | { kind: 'fit'; item: Part; tier: number }
  | { kind: 'remove'; slot: Slot }
  | { kind: 'skin'; skin: Skin }
  | { kind: 'upgrade' | 'push' | 'dismantle' };
export type WorkshopAction =
  ({ gun: string } & Modification) | { kind: 'move'; from: Address; to: Address; units?: number };
export type WorkshopOrder = WorkshopAction & { revision: string };
function address(raw: unknown) {
  if (!row(raw)) return;
  const { hold, cell } = raw;
  if (typeof hold === 'string' && typeof cell === 'number' && Number.isInteger(cell) && cell >= 0 && cell < 64)
    return { hold, cell };
  return;
}
export function workshopOrder(raw: Record<string, unknown>): WorkshopOrder | undefined {
  const { revision, kind, gun, slot, item, tier, skin } = raw;
  if (typeof revision !== 'string') return;
  if (kind === 'move') {
    const from = address(raw['from']),
      to = address(raw['to']);
    const units = raw['units'];
    if (units !== undefined && (typeof units !== 'number' || !Number.isSafeInteger(units) || units < 1)) return;
    if (from && to) return { revision, kind, from, to, ...(units !== undefined && { units }) };
    return;
  }
  if (typeof gun !== 'string' || !/^g[a-z0-9]+$/.test(gun)) return;
  if (kind === 'fit' && isPart(item) && typeof tier === 'number' && validStack(item, tier, 1))
    return { revision, kind, gun, item, tier };
  if (kind === 'remove' && (slot === 'under' || slot === 'sight' || slot === 'mag'))
    return { revision, kind, gun, slot };
  if (kind === 'skin' && isSkin(skin)) return { revision, kind, gun, skin };
  if (kind === 'upgrade' || kind === 'push' || kind === 'dismantle') return { revision, kind, gun };
  return;
}

export function upgradePlan({ level, xp, plus = 0, failures = 0 }: MarketWeapon): {
  kind: 'upgrade' | 'push';
  item: Material;
  cost: number;
  chance: number;
  ready: boolean;
  target: string;
} | null {
  if (level < gunLevels)
    return {
      kind: 'upgrade',
      item: level < 10 ? 'material' : 'highGrade',
      cost: level < 10 ? 2 + Math.floor(level / 3) : 1 + Math.floor((level - 10) / 3),
      chance: 100,
      ready: xp === gunXp,
      target: 'Level ' + (level + 1),
    };
  if (plus >= 10) return null;
  return {
    kind: 'push',
    item: 'anomalous',
    cost: 1 + Math.floor(plus / 4),
    chance: failures >= 4 ? 100 : Math.min(100, 90 - plus * 7 + failures * 10),
    ready: true,
    target: '+' + (plus + 1),
  };
}

function change(crew: Roster, order: WorkshopAction) {
  if (order.kind === 'move') return moveCargo(crew, order.from, order.to, order.units);
  const gun = crew.guns.find(
    (copy) =>
      copy.id === order.gun && copy['owner'] === crew.commander && !copy['lost'] && !copy['loan'] && !copy['loanTo'],
  );
  const weapon = gun && gunRecord(gun);
  if (!gun || !weapon || weapon.variant === undefined) throw Error('This serial is unavailable.');
  const parts = weapon.attachments ?? {};
  let note = '';
  switch (order.kind) {
    case 'dismantle': {
      if (crew.soldiers.some((person) => person.weapon === gun.id)) throw Error('Equip another weapon first.');
      for (const { item, tier } of Object.values(parts)) addCargo(crew, item, tier, 1);
      for (const [item, count] of yieldFor(weapon.tier)) addCargo(crew, item, 0, count);
      if (crew.market) crew.market.weapons = crew.market.weapons.filter((entry) => entry.gun !== gun.id);
      crew.guns.splice(crew.guns.indexOf(gun), 1);
      return;
    }
    case 'fit':
    case 'remove': {
      const slot = order.kind === 'fit' ? hardware[order.item][1] : order.slot;
      const old = parts[slot];
      if (order.kind === 'fit') {
        const { item, tier } = order;
        if (!compatible(weapon.variant, item)) throw Error('Long Range fits snipers only.');
        if (old?.item === item && old.tier === tier) throw Error('Already fitted.');
        takeCargo(crew, item, tier, 1);
        parts[slot] = { item, tier };
        note = 'Fitted ' + itemName(item) + '.';
      } else {
        if (!old) throw Error('Slot is empty.');
        delete parts[slot];
        note = 'Removed ' + itemName(old.item) + '.';
      }
      if (old) addCargo(crew, old.item, old.tier, 1);
      gun['attachments'] = parts;
      break;
    }
    case 'skin':
      if (weapon.skin === order.skin) throw Error('This finish is already applied.');
      takeCargo(crew, order.skin, 0, 1);
      gun['skin'] = order.skin;
      note = 'Applied ' + itemName(order.skin) + '.';
      break;
    case 'upgrade':
    case 'push': {
      const plan = upgradePlan(weapon);
      if (!plan || plan.kind !== order.kind || !plan.ready) throw Error('Weapon is not ready for this upgrade.');
      takeCargo(crew, plan.item, 0, plan.cost);
      if (order.kind === 'upgrade') {
        Object.assign(gun, { level: weapon.level + 1, xp: 0 });
        note = 'Upgraded to ' + plan.target + '.';
      } else {
        const { plus = 0, failures = 0 } = weapon;
        const success = roll(crew.seed, gun.id, 'push', plus, failures) * 100 < plan.chance;
        Object.assign(gun, success ? { plus: plus + 1, failures: 0 } : { failures: failures + 1 });
        note = success ? 'Reached ' + plan.target + '.' : 'Attempt at ' + plan.target + ' failed. Rank preserved.';
      }
    }
  }
  gun.history.unshift(note);
  gun.history.splice(20);
}

/** Read from the authoritative slot, never from a price, roll or item count sent by the client. */
export function workshopDesk(open: () => RecruitStore, commander: string, order: WorkshopOrder) {
  const file = recruitFile(open, commander);
  const { crew } = file;
  if (!crew || order.revision !== boardOf(crew).revision) throw Error(stale);
  const checked = workshopOrder(order);
  if (!checked) throw Error('Unknown armory order.');
  change(crew, checked);
  file.write(crew);
  return boardOf(crew);
}
