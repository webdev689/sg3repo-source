// A crew owns a single balance of Credits and of Shards. The shop and Commander screens read that same record.
import { addCurrency } from '../loot.ts';
import type { Foundry } from '../armory.ts';
import { addCargo, countCargo, itemName, sellable, spareCargo, STACK_MOST, takeCargo } from './cargo.ts';
import { marketDay, remaining, reserve } from './marketLimits.ts';
import { awardGun } from './workshop.ts';
import { currencyOf, marketKey, priceOf, weaponLot, type MarketId, type MarketItem } from './market.ts';
import { rollTraits } from './weaponKit.ts';
import { gunRecord, type MarketWeapon } from './marketWeapon.ts';
import { stockFor } from './marketStock.ts';
import { roll } from './recruitIdentity.ts';
import { armorySize, GUNS_MOST, newRoster, requireGunSpace, standardRoll, type Roster } from './recruitRoster.ts';
import { recruitFile, savedMarket, type RecruitStore } from './recruitSave.ts';
import { crewLabel } from './starfarer.ts';
import { issueOf, suppliesOf } from './supplies.ts';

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
}
export interface MarketBoard {
  /** Weapon offers remain inspectable while no permanent slots are available. */
  armoryFull?: true;
  pledge: Foundry | null;
  credits: number;
  shards: number;
  items: readonly MarketOffer[];
  revision: string;
  resetsAt: number | null;
}
export interface MarketOrder {
  revision: string;
  key: string;
}

const stale = 'Stock or funds changed. Review the current offer.';

export function localMarketGlyphs(crew: unknown, commander: string): readonly number[] {
  return savedMarket(crew, commander)?.glyphs.slice() ?? [];
}

const stockSeed = (crew: Roster, variant: number, now: number) =>
  [crew.seed, Math.floor(now / marketDay), variant].join('/');

type Holding = Pick<MarketOffer, 'owned' | 'weapon' | 'held' | 'locked' | 'storageFull'>;
function holding(crew: Roster, item: MarketItem, now: number): Holding {
  const supplies = suppliesOf(crew.market);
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
    case 'utility':
      // A better grade is issued in place of a lesser one, which is then no use to buy.
      return { owned: Number(patch >= item.tier), held: issueOf(supplies).patches };
    case 'outfit':
    case 'glyph':
      return { owned: Number(item.owned === true) };
    case 'weapon': {
      const { tier: rarity, archetype } = weaponLot(item);
      const perks = rollTraits(stockSeed(crew, item.variant, now), item.id, rarity);
      const weapon = gunRecord({
        id: '',
        history: [],
        f: item.id,
        type: item.variant,
        ...standardRoll(),
        rarity,
        archetype,
        perks,
        attachments: {},
      });
      return { owned: 0, ...(weapon && { weapon }) };
    }
    case 'sale':
      return { owned: 0, held: item.count };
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
    case 'skin':
    case 'material': {
      const held = countCargo(crew, item.id, item.kind === 'part' ? item.tier : 0);
      return { owned: 0, held, ...(held >= STACK_MOST && { storageFull: true }) };
    }
  }
}

function offers(id: MarketId, now: number, crew: Roster): MarketBoard {
  if (!Number.isSafeInteger(now) || now < 0 || now >= 8640000000000000) throw Error('Check the date on this device.');
  const { faction: pledge, credits, shards = 0, market } = crew;
  const stock = stockFor(id, now, {
    pledge,
    ...(market && { earned: market.glyphs, outfits: market.outfits }),
  });
  const rack = [...stock.items];
  if (id === 'tailor') {
    for (const { item, count, credits, tier } of sellable(crew)) {
      rack.push({ kind: 'sale', id: item, count, credits, tier, name: itemName(item) });
    }
  }
  const items: MarketOffer[] = rack.map((item) => {
    const left = remaining(market, item, now);
    return { item, price: priceOf(item), ...holding(crew, item, now), ...(left !== undefined && { remaining: left }) };
  });
  const armoryFull = rack.some((item) => item.kind === 'weapon') && armorySize(crew) >= GUNS_MOST;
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
  ];
  const revision = String(roll(JSON.stringify(bound)));
  return {
    pledge,
    credits,
    shards,
    items,
    revision,
    resetsAt: stock.resetsAt,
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
  const board = offers(id, now, crew);
  if (order === undefined) return board;
  if (!order || order.revision !== board.revision || now < (crew.market?.lastPurchase ?? 0)) throw Error(stale);
  const offer = board.items.find((entry) => marketKey(entry.item) === order.key);
  if (!offer) throw Error('That item is not available here.');
  const item = offer.item;
  if (item.kind === 'weapon' && item.id !== crew.faction) throw Error('Only crews pledged to this foundry can buy it.');
  if (offer.owned) throw Error('Already owned.');
  if (item.kind === 'weapon') requireGunSpace(crew);
  const purse = currencyOf(item),
    left = (crew[purse] ?? 0) - offer.price;
  if (left < 0) throw Error(`Not enough ${purse === 'shards' ? 'Shards' : 'Credits'}.`);
  const stores = (crew.market ??= { version: 1, patches: 0, outfits: [], glyphs: [], weapons: [], lastPurchase: now });
  reserve(stores, item, now);
  crew[purse] = left;
  switch (item.kind) {
    case 'throwable':
      stores.pouch = true;
      break;
    case 'reserve':
      stores[item.id] = true;
      break;
    case 'utility':
      stores.patch = item.tier;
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
      if (id !== 'black') throw Error('This weapon is unavailable for purchase.');
      const { tier, archetype } = weaponLot(item);
      const seed = stockSeed(crew, item.variant, now);
      awardGun(crew, item.variant, tier, seed, 'Bought at the Black Market.', archetype);
      crew.guns.at(-1)!['purchased'] = true;
      break;
    }
    case 'sale': {
      const credits = addCurrency(crew.credits, item.credits * item.count);
      takeCargo(crew, item.id, item.tier, item.count);
      crew.credits = credits;
      break;
    }
    case 'exchange':
      takeCargo(crew, item.cost, 0, item.amount);
      addCargo(crew, item.id, 0, 1);
      break;
    case 'part':
    case 'skin':
    case 'material':
      addCargo(crew, item.id, item.kind === 'part' ? item.tier : 0, 1);
      break;
  }
  stores.lastPurchase = now;
  file.write(crew);
  return offers(id, now, crew);
}
