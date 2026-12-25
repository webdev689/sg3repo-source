// A crew owns a single balance of Credits and of Shards. The shop and Commander screens read that same record.
import type { Foundry } from '../armory.ts';
import { counters, currencyOf, marketKey, priceOf, type MarketId, type MarketItem } from './market.ts';
import { weaponHolding, type MarketWeapon } from './marketWeapon.ts';
import { stockFor } from './marketStock.ts';
import { roll } from './recruitIdentity.ts';
import { newRoster, type Roster } from './recruitRoster.ts';
import { recruitFile, savedMarket, type RecruitStore } from './recruitSave.ts';
import { crewLabel } from './starfarer.ts';
import { suppliesOf } from './supplies.ts';

export interface MarketOffer {
  item: MarketItem;
  price: number;
  owned: number;
  weapon?: MarketWeapon;
}
export interface MarketBoard {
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

function holding(crew: Roster, item: MarketItem): Pick<MarketOffer, 'owned' | 'weapon'> {
  const { pouch, patch } = suppliesOf(crew.market);
  switch (item.kind) {
    case 'throwable':
      return { owned: Number(pouch) };
    case 'utility':
      // A better grade is issued in place of a lesser one, which is then no use to buy.
      return { owned: Number(patch >= item.tier) };
    case 'outfit':
    case 'glyph':
      return { owned: Number(item.owned === true) };
    case 'weapon':
      return weaponHolding(crew, item);
  }
}

function offers(id: MarketId, now: number, crew: Roster): MarketBoard {
  if (!counters.includes(id)) throw Error('Choose a Sol Court vendor.');
  if (!Number.isSafeInteger(now) || now < 0 || now >= 8640000000000000) throw Error('Check the date on this device.');
  const { faction: pledge, credits, shards = 0, market } = crew;
  const stock = stockFor(id, now, {
    pledge,
    ...(market && { earned: market.glyphs, outfits: market.outfits }),
  });
  const items: MarketOffer[] = stock.items.map((item) => ({
    item,
    price: priceOf(item),
    ...holding(crew, item),
  }));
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
    items.map((offer) => [marketKey(offer.item), offer.item.name, offer.price, offer.owned, offer.weapon]),
  ];
  const revision = String(roll(JSON.stringify(bound)));
  return { pledge, credits, shards, items, revision, resetsAt: stock.resetsAt };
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
  if (id === 'armory' && (item.kind !== 'weapon' || item.id !== crew.faction))
    throw Error('Only crews pledged to this foundry can buy it.');
  if (offer.owned) throw Error('Already owned.');
  const purse = currencyOf(item),
    left = (crew[purse] ?? 0) - offer.price;
  if (left < 0) throw Error(`Not enough ${purse === 'shards' ? 'Shards' : 'Credits'}.`);
  const stores = (crew.market ??= { version: 1, patches: 0, outfits: [], glyphs: [], weapons: [], lastPurchase: now });
  switch (item.kind) {
    case 'throwable':
      stores.pouch = true;
      break;
    case 'utility':
      stores.patch = item.tier;
      break;
    case 'outfit':
      stores.outfits.push(item.id);
      break;
    case 'glyph':
      stores.glyphs.push(item.id);
      break;
    case 'weapon':
      stores.weapons.push({ foundry: item.id, variant: item.variant });
      break;
  }
  stores.lastPurchase = now;
  crew[purse] = left;
  file.write(crew);
  return offers(id, now, crew);
}
