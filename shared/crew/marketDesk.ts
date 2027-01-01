// A crew owns a single balance of Credits and of Shards. The shop and Commander screens read that same record.
import type { CargoGrid } from '../cargo.ts';
import { factionBoard, factionOrder, type FactionBoard } from './factionDesk.ts';
import { bids, sell } from './marketSales.ts';
import { saveGrids, storageLimit, storageOf, type Storage } from './storage.ts';
import type { Foundry } from '../armory.ts';
import { addCargo, countCargo, spareCargo, STACK_MOST, takeCargo } from './cargo.ts';
import { marketDay, remaining, reserve } from './marketLimits.ts';
import { weaponMark } from './weaponNames.ts';
import { awardGun } from './workshop.ts';
import {
  districtMarket,
  marketNames,
  currencyOf,
  marketKey,
  priceOf,
  weaponLot,
  type MarketId,
  type MarketItem,
} from './market.ts';
import { rollTraits } from './weaponKit.ts';
import { gunRecord, type MarketWeapon } from './marketWeapon.ts';
import { requiredLevel, stockFor } from './marketStock.ts';
import { roll } from './recruitIdentity.ts';
import { hasGunSpace, newRoster, requireGunSpace, standardRoll, type Roster } from './recruitRoster.ts';
import { recruitFile, savedMarket, type RecruitStore } from './recruitSave.ts';
import { crewLabel } from './starfarer.ts';
import { issueOf, suppliesOf, utilityCount, type Supplies } from './supplies.ts';

export interface MarketOffer {
  item: MarketItem;
  price: number;
  owned: number;
  weapon?: MarketWeapon;
  /** Current stock in inventory. For exchanges, the number of lower-grade inputs available. */
  held?: number;
  /** For exchanges, how many more of those inputs are locked in storage. */
  locked?: number;
  /** The output has no room aboard, including any locked stack. */
  storageFull?: true;
  remaining?: number;
  level?: number;
}
export interface MarketBoard extends Partial<FactionBoard> {
  /** The same vessel grid and serial numbers as the crew console, including unavailable goods. */
  vessel?: CargoGrid;
  /** Weapon offers remain inspectable while no permanent slots are available. */
  armoryFull?: true;
  pledge: Foundry | null;
  credits: number;
  shards: number;
  items: readonly MarketOffer[];
  revision: string;
  resetsAt: number;
}
export interface MarketOrder {
  revision: string;
  key: string;
  quantity?: number;
}

const stale = 'Stock or funds changed. Review the current offer.';

export function localMarketGlyphs(crew: unknown, commander: string): readonly number[] {
  return savedMarket(crew, commander)?.glyphs.slice() ?? [];
}

const stockSeed = (crew: Roster, variant: number, now: number) =>
  [crew.seed, Math.floor(now / marketDay), variant].join('/');

type Holding = Pick<MarketOffer, 'owned' | 'weapon' | 'held' | 'locked' | 'storageFull'>;
function holding(crew: Roster, item: MarketItem, now: number, supplies: Supplies): Holding {
  const { pouch, patch } = supplies;
  switch (item.kind) {
    case 'throwable':
      return { owned: Number(pouch), held: issueOf({ ...supplies, pouch: true }).frags };
    case 'reserve':
      return {
        owned: Number(!!crew.market?.[item.id]),
        held:
          item.id === 'case'
            ? issueOf({ ...supplies, case: true }).patches
            : issueOf({ ...supplies, sling: true }).frags,
      };
    case 'grenade':
      // A better grade stands for the lesser ones here too.
      return { owned: Number((supplies[item.id] ?? -1) >= item.tier), held: issueOf(supplies).frags };
    case 'utility': {
      const tier = item.id === 'medkit' ? patch : supplies[item.id];
      return { owned: Number((tier ?? -1) >= item.tier), held: utilityCount(item.id, item.tier, supplies) };
    }
    case 'outfit':
    case 'glyph':
      return { owned: Number(item.owned === true) };
    case 'weapon': {
      const { tier: rarity, archetype } = weaponLot(item);
      const seed = stockSeed(crew, item.variant, now);
      const perks = rollTraits(seed, item.id, rarity);
      const weapon = gunRecord({
        id: '',
        history: [],
        f: item.id,
        type: item.variant,
        nameMark: weaponMark(item.id, item.variant, 'lot', seed),
        ...standardRoll(),
        rarity,
        archetype,
        perks,
        attachments: {},
      });
      return { owned: 0, ...(weapon && { weapon }) };
    }
    case 'sale': {
      const gun = item.id === 'weapon' && crew.guns.find((one) => one.id === item.serial);
      const weapon = gun && gunRecord(gun);
      return { owned: 0, held: item.count, ...(weapon && { weapon }) };
    }
    case 'exchange': {
      const held = spareCargo(crew, item.cost);
      const locked = countCargo(crew, item.cost) - held;
      return {
        owned: 0,
        held,
        ...(locked && { locked }),
        ...(countCargo(crew, item.id) >= STACK_MOST && { storageFull: true }),
      };
    }
    case 'part':
    case 'melee':
    case 'protection':
    case 'skin':
    case 'material': {
      const held = countCargo(crew, item.id, 'tier' in item ? item.tier : 0);
      return { owned: 0, held, ...(held >= STACK_MOST && { storageFull: true }) };
    }
  }
}

// The district's public shipment depends only on its UTC day and pledge. Never cache quotes, personal
// stock limits or Atelier unlocks. Keep one shipment per district for synchronous server-side choices.
const shipments = new Map<Foundry, ReturnType<typeof stockFor>>();
function offers(id: MarketId, now: number, crew: Roster, grids?: Storage, bind = true): MarketBoard {
  if (!Number.isSafeInteger(now) || now < 0 || now >= 8640000000000000) throw Error('Check the date on this device.');
  const { faction: pledge, credits, shards = 0, market } = crew;
  const shipment = !bind && districtMarket(id) && id === pledge;
  const cached = shipment && shipments.get(id);
  const stock =
    cached && cached.resetsAt - marketDay <= now && now < cached.resetsAt
      ? cached
      : stockFor(id, now, {
          pledge,
          ...(market && { earned: market.glyphs, outfits: market.outfits }),
        });
  if (shipment && stock !== cached) shipments.set(id, stock);
  const rack = [...stock.items];
  const district = districtMarket(id);
  // The Atelier sells cosmetics only. Carrying a spare weapon should never make it
  // wait for the armory catalog or invalidate its quote over an unrelated sale grid.
  const vessel = district ? (grids ?? storageOf(crew))['vessel']! : undefined;
  const services = district ? factionBoard(crew, id, now) : undefined;
  const full = services && services.gearCount >= storageLimit;
  if (vessel) rack.push(...bids(crew, vessel));
  const supplies = suppliesOf(market);
  const items: MarketOffer[] = rack.map((item) => {
    const left = remaining(market, id, item, now);
    return {
      item,
      price: priceOf(item),
      ...(district && { level: requiredLevel(item) }),
      ...holding(crew, item, now, supplies),
      ...(full &&
        (item.kind === 'weapon' || item.kind === 'protection' || item.kind === 'melee') && { storageFull: true }),
      ...(left !== undefined && { remaining: left }),
    };
  });
  const armoryFull = rack.some((item) => item.kind === 'weapon') && !hasGunSpace(crew);
  // Bind the confirmation to the owner, counter, rotation, costs and current
  // holdings. A purchase is reconstructed from fresh stock, never from UI text.
  const bound = [
    crew.commander,
    crew.seed,
    id,
    pledge,
    credits,
    shards,
    stock.resetsAt,
    market?.lastPurchase,
    armoryFull,
    items,
    services,
    vessel,
  ];
  // A synchronous choice on this private roster cannot outlive the quote. Bind every external order.
  const revision = bind ? String(roll(JSON.stringify(bound))) : '';
  return {
    pledge,
    credits,
    shards,
    items,
    revision,
    resetsAt: stock.resetsAt,
    ...services,
    ...(vessel && { vessel }),
    ...(armoryFull && { armoryFull: true }),
  };
}

export function marketDesk(
  open: () => RecruitStore,
  commander: string,
  id: MarketId,
  now = Date.now(),
  order?: MarketOrder,
): MarketBoard {
  if (!crewLabel(commander)) throw Error('Choose a commander.');
  const file = recruitFile(open, commander);
  const crew = file.crew ?? newRoster(commander.trim());
  if (order === undefined) return offers(id, now, crew);
  if (!order || typeof order !== 'object') throw Error(stale);
  visitMarket(crew, id, now, order);
  file.write(crew);
  return offers(id, now, crew);
}

/** One transaction on a private roster. Only a key on the current board can buy stock or release a serial. */
export function visitMarket(
  crew: Roster,
  id: MarketId,
  now: number,
  action: MarketOrder | ((board: MarketBoard) => MarketOrder | undefined),
) {
  // Cosmetics have no serial bids. A commander declining those offers needs no inventory grid.
  const grids = districtMarket(id) ? storageOf(crew) : undefined;
  const board = offers(id, now, crew, grids, typeof action !== 'function');
  const order = typeof action === 'function' ? action(board) : action;
  if (order === undefined) return false;
  if (!order || order.revision !== board.revision || now < (crew.market?.lastPurchase ?? 0)) throw Error(stale);
  // Pin loose neighbours before removing or receiving a serial, just as a console exchange does.
  saveGrids(crew, grids ?? storageOf(crew));
  const stores = (crew.market ??= { version: 1, patches: 0, outfits: [], glyphs: [], weapons: [], lastPurchase: now });
  const offer = board.items.find((entry) => marketKey(entry.item) === order.key);
  if (order.quantity !== undefined && offer?.item.kind !== 'sale')
    throw Error('Quantity applies only to a vessel sale.');
  if (!offer && districtMarket(id)) factionOrder(crew, stores, id, now, order.key);
  else if (offer) trade(crew, id, now, board, offer, order.quantity);
  else throw Error('That item is not available here.');
  stores.lastPurchase = now;
  return true;
}

function trade(crew: Roster, id: MarketId, now: number, board: MarketBoard, offer: MarketOffer, quantity?: number) {
  if ((offer.level ?? 1) > (board.standing?.level ?? 1))
    throw Error(`Reach faction level ${offer.level} to buy this item.`);
  const item = offer.item;
  if (item.kind === 'weapon' && item.id !== crew.faction) throw Error('Only crews pledged to this foundry can buy it.');
  if (offer.owned) throw Error('Already owned.');
  if (item.kind === 'weapon') requireGunSpace(crew);
  if (offer.storageFull) {
    if (item.kind === 'protection' || item.kind === 'melee') throw Error('Gear full: sell a spare first.');
    throw Error('Storage limit reached for this item.');
  }
  const purse = currencyOf(item),
    left = (crew[purse] ?? 0) - offer.price;
  if (left < 0) throw Error(`Not enough ${purse === 'shards' ? 'Shards' : 'Credits'}.`);
  const stores = crew.market!;
  reserve(stores, id, item, now);
  crew[purse] = left;
  switch (item.kind) {
    case 'throwable':
      stores.pouch = true;
      break;
    case 'reserve':
      stores[item.id] = true;
      break;
    case 'utility':
      if (item.id === 'medkit') stores.patch = item.tier;
      else if (item.id === 'ammoCrate') stores.ammoCrate = item.tier;
      else stores[item.id] = item.tier;
      break;
    case 'grenade':
      stores[item.id] = item.tier;
      break;
    case 'outfit':
      stores.outfits.push(item.id);
      break;
    case 'glyph':
      stores.glyphs.push(item.id);
      break;
    case 'weapon': {
      if (id !== item.id) throw Error('This weapon is unavailable for purchase.');
      const { tier, archetype } = weaponLot(item);
      const seed = stockSeed(crew, item.variant, now);
      awardGun(crew, item.variant, tier, seed, `Purchased from ${marketNames[id]}.`, archetype);
      crew.guns.at(-1)!['purchased'] = true;
      break;
    }
    case 'sale':
      return sell(crew, board.vessel!, item.serial, quantity);
    case 'exchange':
      takeCargo(crew, item.cost, 0, item.amount);
      addCargo(crew, item.id, 0, 1);
      break;
    case 'part':
    case 'melee':
    case 'protection':
    case 'skin':
    case 'material':
      addCargo(crew, item.id, 'tier' in item ? item.tier : 0, 1);
      break;
  }
}
