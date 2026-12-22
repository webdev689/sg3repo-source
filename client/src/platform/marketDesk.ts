// Sol Court's local crew owns a single Credit balance. The shop and Commander
// screens read that same record. Hosted browsing never opens a local save.
import type { Foundry } from './armory.ts';
import { counters, marketKey, stackable, type MarketCollection, type MarketId, type MarketItem } from './market.ts';
import { weaponHolding, type MarketWeapon } from './marketWeapon.ts';
import { stockFor } from './marketStock.ts';
import { newRoster, type Roster } from './recruitRoster.ts';
import { recruitFile, savedMarket, type RecruitStore } from './recruitSave.ts';
import { crewLabel } from './starfarer.ts';

export interface MarketOffer {
  item: MarketItem;
  price: number;
  owned: number;
  weapon?: MarketWeapon;
}
export interface MarketBoard {
  pledge: Foundry | null;
  credits: number;
  items: readonly MarketOffer[];
  revision: string;
  resetsAt: number | null;
}
export interface MarketOrder {
  revision: string;
  key: string;
}

const price: Record<MarketItem['kind'], number> = { weapon: 100, outfit: 75, glyph: 50, utility: 15, throwable: 15 };
const stale = 'Stock or Credits changed. Review the current offer.';

export function localMarketGlyphs(crew: unknown, commander: string): readonly number[] {
  return savedMarket(crew, commander)?.glyphs.slice() ?? [];
}

function holding(crew: Roster, item: MarketItem): Pick<MarketOffer, 'owned' | 'weapon'> {
  const stores = crew.market;
  switch (item.kind) {
    case 'throwable':
      return { owned: stores?.frags ?? 0 };
    case 'utility':
      return { owned: stores?.patches ?? 0 };
    case 'outfit':
    case 'glyph':
      return { owned: Number(item.owned === true) };
    case 'weapon':
      return weaponHolding(crew, item);
  }
}

function offers(id: MarketId, models: MarketCollection['models'], now: number, crew?: Roster): MarketBoard {
  if (!counters.includes(id)) throw Error('Choose a Sol Court vendor.');
  if (!Number.isSafeInteger(now) || now < 0 || now >= 8640000000000000) throw Error('Check the date on this device.');
  const pledge = crew?.faction ?? null;
  const credits = crew?.credits ?? 0;
  const stock = stockFor(id, now, {
    pledge,
    ...(models && { models }),
    ...(crew?.market && { earned: crew.market.glyphs, outfits: crew.market.outfits }),
  });
  const items: MarketOffer[] = stock.items.map((item) => ({
    item,
    price: price[item.kind],
    ...(crew ? holding(crew, item) : { owned: 0 }),
  }));
  // Bind the confirmation to the owner, counter, rotation, costs and current
  // holdings. A purchase is reconstructed from fresh stock, never from UI text.
  const revision = JSON.stringify([
    crew?.commander,
    crew?.seed,
    id,
    pledge,
    credits,
    stock.resetsAt,
    crew?.market?.lastPurchase,
    items.map((offer) => [marketKey(offer.item), offer.item.name, offer.price, offer.owned, offer.weapon]),
  ]);
  return { pledge, credits, items, revision, resetsAt: stock.resetsAt };
}

export function browseMarket(id: MarketId, models: MarketCollection['models'], now = Date.now()): MarketBoard {
  return offers(id, models, now);
}

export function marketDesk(
  open: () => RecruitStore,
  commander: string,
  id: MarketId,
  models: MarketCollection['models'],
  now = Date.now(),
  order?: MarketOrder,
): MarketBoard {
  if (!crewLabel(commander)) throw Error('Choose a commander.');
  const file = recruitFile(open, commander);
  const crew = file.crew ?? newRoster(commander.trim());
  const board = offers(id, models, now, crew);
  if (order === undefined) return board;
  if (!order || order.revision !== board.revision || now < (crew.market?.lastPurchase ?? 0)) throw Error(stale);
  const offer = board.items.find((entry) => marketKey(entry.item) === order.key);
  if (!offer) throw Error('That item is not available here.');
  const item = offer.item;
  if (id === 'armory' && (item.kind !== 'weapon' || item.id !== crew.faction))
    throw Error('Only crews pledged to this foundry can buy it.');
  if (!stackable(item) && offer.owned) throw Error('Already owned.');
  if (crew.credits < offer.price) throw Error('Not enough Credits.');
  const stores = (crew.market ??= {
    version: 1,
    patches: 0,
    outfits: [],
    glyphs: [],
    weapons: [],
    lastPurchase: now,
  });
  switch (item.kind) {
    case 'throwable':
      stores.frags = (stores.frags ?? 0) + 1;
      break;
    case 'utility':
      stores.patches++;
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
  crew.credits -= offer.price;
  file.write(crew);
  return offers(id, models, now, crew);
}
