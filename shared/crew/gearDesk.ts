import { dressFor } from '../union/uniform.ts';
// The vessel's armory as the crew console hands it out: every gun the crew owns and who carries it. A gun moves with
// its own level, perks and upgrades, for nothing. Model mastery costs Credits.
import { bladeOf, isMelee, meleeSlot, type MeleeId } from './melee.ts';
import type { CargoOrder } from '../cargo.ts';
import { type Cargo, takeCargo, vessel } from './cargo.ts';
import { isProtection, protectionSlot, protectionCost } from './protection.ts';
import {
  exchange,
  handleCargo,
  type Organization,
  organizeGear,
  saveGrids,
  stacksOf,
  type Storage,
  storageOf,
  type WeaponSlot,
} from './storage.ts';
import { gunRecord, type MarketWeapon } from './marketWeapon.ts';
import { type Mastery, masteryOf, raiseMastery } from './mastery.ts';
import { roll } from './recruitIdentity.ts';
import { aboard, armory, reservedGear, type RecruitFaction, type Roster } from './recruitRoster.ts';
import { recruitFile, type RecruitStore } from './recruitSave.ts';
import { crossTrained, starfarerRecord, type Starfarer } from './starfarer.ts';
import {
  gradeOf,
  isDrone,
  issuedUtility,
  suppliesOf,
  type Supplies,
  throwables,
  type Throwable,
  utilities,
  type Utility,
  utilityGrade,
} from './supplies.ts';

export { crossTrained, type WeaponSlot };

/** The Starfarer to equip, and the gun they are to carry or what one of their slots is to hold. */
export type GearOrder = { readonly revision: string } & GearAction;
export type GearAction = { readonly id: string } & (
  | { readonly gun: string; readonly slot?: WeaponSlot }
  | { readonly gun: null; readonly slot: 'secondary' }
  | { readonly melee: MeleeId; readonly item?: string }
  | { readonly utility: Utility }
  | { readonly throwable: Throwable }
  | { readonly cargo: CargoOrder }
  | { readonly organize: Organization }
  | { readonly protection: 'equip' | 'remove' | 'upgrade'; readonly item: string }
);
export interface CrewGun {
  readonly id: string;
  readonly variant: number;
  /** The Starfarer who carries it, or none. */
  readonly carrier: string | null;
  /** Absent on a spare. Older boards represented only primary assignments. */
  readonly slot?: WeaponSlot;
  readonly weapon?: MarketWeapon;
  /** How well the commander knows its model. */
  readonly mastery: Mastery;
}
export interface MasteryOrder {
  readonly revision: string;
  /** The model whose next level to claim. */
  readonly variant: number;
}
export interface GearBoard {
  readonly pledge: RecruitFaction | null;
  readonly berths: number;
  /** Those aboard, the squad first. */
  readonly crew: readonly Starfarer[];
  readonly guns: readonly CrewGun[];
  readonly storage: Storage;
  /** Includes paid legacy receipts awaiting their serial. */
  readonly gearUsed?: number;
  readonly supplies: Supplies;
  /** What the workshop can use of it. */
  readonly cargo: Cargo;
  readonly revision: string;
}
/** The lines a gun's history keeps, the newest first: every one it changed hands would fill the crew's file. */
const HISTORY_MOST = 20;
export const stale = 'The crew’s gear changed. Review it and choose again.';

/** The rarest first, then the highest level. A gun keeps its place whoever carries it. */
const rankOf = ({ weapon }: CrewGun) => (weapon ? weapon.tier * 1000 + weapon.level * 11 + (weapon.plus ?? 0) : 0);

/** Those aboard, the squad first. */
export function squadFirst(crew: Roster): readonly Starfarer[] {
  const supplies = suppliesOf(crew.market);
  const place = ({ id }: { id: string }) => (crew.squad.indexOf(id) + 5) % 5;
  return aboard(crew)
    .sort((first, second) => place(first) - place(second))
    .flatMap((person) => {
      const blade = crew.goods?.find((item) => item.where === meleeSlot(person.id));
      const record = starfarerRecord(blade ? { ...person, ...bladeOf(blade) } : person, crew.commander);
      if (!record) return [];
      const uniform = dressFor(crew.unionKit, person.serial);
      if (uniform) record.uniform = uniform;
      // Resolve purchases on every muster so the crew's latest grade follows every equipped soldier.
      const { kind, tier } = issuedUtility(record, supplies);
      if (kind === 'ammoCrate' || isDrone(kind)) record.utilityTier = tier;
      return record;
    });
}

/** The board for `crew`, whose revision is every desk's of the console: an order names the one it was given on. */
export function boardOf(crew: Roster): GearBoard {
  const people = aboard(crew);
  const storage = storageOf(crew);
  return {
    pledge: crew.faction,
    berths: crew.berths,
    crew: squadFirst(crew),
    guns: armory(crew)
      .map((gun) => {
        const weapon = gunRecord(gun);
        const owner = people.find((person) => person.weapon === gun.id || person.secondary === gun.id);
        const slot: WeaponSlot = owner?.secondary === gun.id ? 'secondary' : 'primary';
        const variant = gun['type'] as number;
        return {
          id: gun.id,
          variant,
          carrier: owner?.id ?? null,
          ...(owner && { slot }),
          mastery: masteryOf(crew, variant),
          ...(weapon && { weapon }),
        };
      })
      .sort((one, other) => rankOf(other) - rankOf(one)),
    storage,
    gearUsed: reservedGear(crew),
    cargo: stacksOf(storage),
    supplies: suppliesOf(crew.market),
    revision: String(
      roll(
        JSON.stringify([
          crew.guns,
          crew.goods,
          people,
          crew.squad,
          crew.market,
          crew.mastery,
          crew.mastered,
          crew.memorial,
        ]),
      ),
    ),
  };
}

// Pin unpositioned finds before a swap. Equipment always returns to the vessel, even when the pack is full.
function suit(crew: Roster, shown: Storage, { id, item, protection }: Extract<GearAction, { protection: string }>) {
  saveGrids(crew, shown);
  const piece = crew.goods?.find((one) => one.id === item);
  const blade = piece && protection === 'upgrade' && isMelee(piece.kind);
  if (!piece || !(blade || isProtection(piece.kind))) throw Error('Choose armor or headgear.');
  const slot = isProtection(piece.kind) ? protectionSlot(piece.kind) + '-' + id : meleeSlot(id);
  const worn = piece.where === slot;
  if (!worn && piece.where !== id && piece.where !== vessel) throw Error('Select the Starfarer who holds this item.');
  if (protection === 'upgrade') {
    if (piece.locked) throw Error('Unlock this piece before upgrading.');
    const cost = protectionCost(piece.tier, piece.plus);
    if (!cost) throw Error('Already at +10.');
    takeCargo(crew, cost.item, 0, cost.count);
    piece.plus = (piece.plus ?? 0) + 1;
    return;
  }
  if (protection === 'remove' ? !worn : worn) throw Error(stale);
  const previous = crew.goods?.find((one) => one.where === slot);
  if (previous) {
    delete previous.where;
    delete previous.x;
    delete previous.y;
    delete previous.turned;
  }
  if (protection === 'equip') {
    Object.assign(piece, { where: slot, x: 0, y: 0 });
    delete piece.turned;
  }
  saveGrids(crew, storageOf(crew));
}

/** What the commander's crew has aboard, or null for one with no crew, after `order` where one is given: the gun goes
 *  to its Starfarer, and whoever carried it takes the one they had. Each utility is issued to any number of crew. */
export function gearDesk(open: () => RecruitStore, commander: string, order?: GearOrder): GearBoard | null {
  const file = recruitFile(open, commander);
  const { crew } = file;
  if (!crew) return null;
  const shown = boardOf(crew);
  if (!order) return shown;
  if (order.revision !== shown.revision) throw Error(stale);
  if (!assignGear(crew, order, shown.storage)) return shown;
  file.write(crew);
  return boardOf(crew);
}

/** Apply the same physical transfers to a private roster. The desk already has the grid at this revision. */
export function assignGear(crew: Roster, order: GearAction, storage?: Storage) {
  const handlingCargo = 'cargo' in order || 'organize' in order;
  const person = crew.soldiers.find(
    ({ id, status }) => id === order.id && (status === 'active' || (handlingCargo && status === 'loan')),
  );
  if (!person) throw Error('Only your own Starfarers can be equipped.');
  if ('organize' in order) {
    return organizeGear(crew, storage ?? storageOf(crew), person.id, order.organize).moved > 0;
  }
  if ('protection' in order) {
    suit(crew, storage ?? storageOf(crew), order);
    return true;
  }
  if ('cargo' in order) {
    handleCargo(crew, storage ?? storageOf(crew), person.id, order.cargo);
    return true;
  }
  if ('melee' in order) {
    if (!isMelee(order.melee)) throw Error('Unknown melee weapon.');
    saveGrids(crew, storage ?? storageOf(crew));
    const slot = meleeSlot(person.id);
    const piece = crew.goods?.find((one) => one.id === order.item);
    if (order.item === undefined) {
      if (order.melee !== 'honorblade') throw Error('Choose an owned melee weapon.');
    } else if (!piece || piece.kind !== order.melee || !(piece.where === person.id || piece.where === vessel))
      throw Error('Select a melee weapon in this pack or vessel storage.');
    const previous = crew.goods?.find((one) => one.where === slot);
    if (previous) {
      delete previous.where;
      delete previous.x;
      delete previous.y;
      delete previous.turned;
    }
    if (piece) {
      Object.assign(piece, { where: slot, x: 0, y: 0 });
      delete piece.turned;
    }
    saveGrids(crew, storageOf(crew));
    return true;
  }
  if ('utility' in order) {
    if (utilityGrade(person, suppliesOf(crew.market), order.utility) === undefined)
      throw Error('Buy it at a faction desk before you give it to them.');
    person.utility = utilities[order.utility];
    return true;
  }
  if ('throwable' in order) {
    if (gradeOf(person, suppliesOf(crew.market), order.throwable) === undefined)
      throw Error('Buy it at a faction desk before you give it to them.');
    person.throwable = throwables[order.throwable];
    return true;
  }
  const target = order.slot === 'secondary' ? 'secondary' : 'weapon';
  if (target === 'secondary') {
    if (person.handling !== 'H7') throw Error('A second weapon requires Cross-Trained.');
    if (!person.weapon) throw Error('Equip a primary weapon first.');
    if (order.gun === null) {
      if (!person.secondary) return false;
      // Fix the displayed positions first so stowing one rifle cannot displace an unpositioned spare.
      saveGrids(crew, storage ?? storageOf(crew));
      delete person.secondary;
      return true;
    }
  }
  const gun = armory(crew).find(({ id }) => id === order.gun);
  if (!gun) throw Error('That weapon is not in your armory.');
  if (person[target] === gun.id) return false;
  const grids = storage ?? storageOf(crew);
  const other = crew.soldiers.find(({ weapon, secondary }) => weapon === gun.id || secondary === gun.id);
  const former = crew.guns.find(({ id }) => id === person[target]);
  const issue = (copy: typeof gun, to: typeof person, where: 'weapon' | 'secondary') => {
    to[where] = copy.id;
    copy.history.unshift('Assigned to ' + to.name + ' “' + to.call + '”.');
    copy.history.splice(HISTORY_MOST);
  };
  if (other) {
    const source = other.weapon === gun.id ? 'weapon' : 'secondary';
    if (former) issue(former, other, source);
    else if (source === 'secondary') delete other.secondary;
    else throw Error('Choose a spare or replace the primary weapon first.');
  }
  issue(gun, person, target);
  exchange(crew, grids, gun, former);
  return true;
}

/** Claims the next level of mastery for a model aboard, for its Credits. */
export function claimMastery(open: () => RecruitStore, commander: string, { revision, variant }: MasteryOrder) {
  const file = recruitFile(open, commander);
  const { crew } = file;
  if (!crew) return null;
  if (revision !== boardOf(crew).revision) throw Error(stale);
  if (!armory(crew).some((gun) => gun['type'] === variant)) throw Error('That weapon is not in your armory.');
  raiseMastery(crew, variant);
  file.write(crew);
  return boardOf(crew);
}
