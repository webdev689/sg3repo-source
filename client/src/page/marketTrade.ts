// A category points to the original stock index so every input method selects the same offer.
import { hardware, itemInfo, slots } from '../../../shared/crew/cargo.ts';
import type { MarketId, MarketItem } from '../../../shared/crew/market.ts';
import type { MarketBoard, MarketOffer } from '../../../shared/crew/marketDesk.ts';
import { goodsName } from '../platform/itemFacts.ts';
import { lootIcon, lootTier } from '../platform/loot.ts';
import { plainText as text } from './starfarerCard.ts';

const sections = {
  convenience: ['Utilities', 'Throwables', 'Cosmetics'],
  black: ['Weapons', 'Attachments', 'Skins'],
  tailor: ['Materials', 'Trade', 'Sell loot'],
};

function group(item: MarketItem) {
  switch (item.kind) {
    case 'reserve':
      return item.id === 'sling' ? 'Throwables' : 'Utilities';
    case 'throwable':
      return 'Throwables';
    case 'utility':
      return 'Utilities';
    case 'outfit':
    case 'glyph':
      return 'Cosmetics';
    case 'weapon':
      return 'Weapons';
    case 'part':
      return 'Attachments';
    case 'skin':
      return 'Skins';
    case 'material':
      return 'Materials';
    case 'exchange':
      return 'Trade';
    case 'sale':
      return 'Sell loot';
  }
}

export function category(id: MarketId, board: MarketBoard, current: MarketItem) {
  const active = group(current);
  const tabs = sections[id].map((label) => {
    const index = board.items.findIndex((row) => group(row.item) === label);
    const empty = index === -1;
    const why =
      label === 'Sell loot'
        ? 'No unlocked salvage in vessel storage'
        : label === 'Weapons'
          ? 'Requires a foundry'
          : 'No skins today';
    const state = empty ? `disabled title="${why}"` : `data-section="${index}"`;
    return `<button type="button" aria-pressed="${label === active}" ${state}>${label}${empty ? ' · 0' : ''}</button>`;
  });
  return {
    same: (item: MarketItem) => group(item) === active,
    tabs: tabs.length ? `<div class="mkTabs" role="group" aria-label="Stock categories">${tabs.join('')}</div>` : '',
  };
}

export function tierOf({ item, weapon }: MarketOffer) {
  if (item.kind === 'part') return item.tier;
  if (item.kind === 'weapon') return item.roll?.tier ?? weapon?.tier;
  return;
}

export const reading = (key: string, value: string | number) => `<div><small>${key}</small><b>${value}</b></div>`;
const credit = lootIcon({ kind: 'credits', tier: 0 });
const shard = lootIcon({ kind: 'shards', tier: 0 });
const count = (n: number) => n.toLocaleString('en-US');

type Sale = Extract<MarketItem, { kind: 'sale' }>;
export function payment(item: Sale) {
  const shards = item.shards * item.count;
  return `${credit} ${count(item.credits * item.count)}${shards ? ' + ' + shard + ' ' + count(shards) : ''}`;
}
export function proceeds(item: Sale) {
  const shards = item.shards * item.count;
  return `${count(item.credits * item.count)} Credits${shards ? ' and ' + count(shards) + ' Shards' : ''}`;
}

type TradeItem = Extract<MarketItem, { kind: 'part' | 'skin' | 'material' | 'exchange' | 'sale' | 'reserve' }>;
export function isTrade(item: MarketItem): item is TradeItem {
  return (
    item.kind === 'part' ||
    item.kind === 'skin' ||
    item.kind === 'material' ||
    item.kind === 'exchange' ||
    item.kind === 'sale' ||
    item.kind === 'reserve'
  );
}

export function tradeFacts({ item, held = 0, remaining }: MarketOffer) {
  if (!isTrade(item)) return;
  const owned = reading('In storage', count(held));
  const stock = reading('Left today', remaining ?? 0);
  switch (item.kind) {
    case 'part':
      return [reading('Mount', slots[hardware[item.id][1]]), reading('Grade', lootTier(item.tier)), owned];
    case 'skin':
      return [reading('Type', 'Weapon skin'), reading('Uses', 1), owned];
    case 'material':
      return [reading('Per order', '× 1'), owned, stock];
    case 'exchange':
      return [
        reading('Trade in', item.amount + ' × ' + goodsName(item.cost, item.amount)),
        reading('Available', count(held)),
        stock,
      ];
    case 'sale':
      return [
        reading('Sell stack', count(item.count)),
        reading('Credits each', item.credits),
        reading('Shards each', item.shards),
      ];
    case 'reserve':
      return [
        reading('Increase', item.id === 'case' ? '+1 Medpatch' : '+1 Frag'),
        reading('Capacity', held),
        reading('Issue', 'Every mission'),
      ];
  }
}

export function tradeSummary(item: TradeItem) {
  switch (item.kind) {
    case 'reserve':
      return 'Bought once, for every mission';
    case 'part':
      return itemInfo(item.id, item.tier);
    case 'skin':
    case 'material':
      return itemInfo(item.id);
    case 'exchange':
      return 'Receive 1 unit per trade';
    case 'sale':
      return 'Sell all ' + count(item.count) + ' for ' + proceeds(item);
  }
}

export function tradeDetails(item: TradeItem) {
  switch (item.kind) {
    case 'reserve':
      return item.id === 'case'
        ? 'One extra Medpatch at the best grade you own. Soldiers carrying a Repair Tool still bring the tool instead.'
        : 'One extra Frag on every deployment. The sling and Frag pouch work together.';
    case 'part':
      return 'Fit this part in Workshop & storage at the crew console. Removing it returns it to vessel storage.';
    case 'skin':
      return 'Apply this finish in Workshop & storage at the crew console. It replaces the weapon’s current finish and consumes the skin.';
    case 'material':
      return 'Each order adds one unit to vessel storage. Stock resets at midnight UTC.';
    case 'exchange':
      return itemInfo(item.id) + ' Trades reset at midnight UTC.';
    case 'sale':
      return itemInfo(item.id) + ' Only the selected stack in vessel storage is sold. Recruits keep what they carry.';
  }
}

export function tradeDialog(offer: MarketOffer, board: MarketBoard) {
  const { item } = offer;
  if (item.kind === 'sale') {
    const credits = count(board.credits + item.credits * item.count);
    const shards = count(board.shards + item.shards * item.count);
    return {
      title: `Sell ${count(item.count)} × ${text(item.name)}?`,
      body: `You’ll receive ${proceeds(item)}. Your balance will be ${credits} Credits and ${shards} Shards.`,
      action: 'Sell ' + payment(item),
    };
  }
  if (item.kind === 'exchange') {
    const balance = (offer.held ?? 0) - item.amount;
    const left = (offer.remaining ?? 1) - 1;
    const stock =
      left > 0 ? `${count(left)} more ${left === 1 ? 'trade' : 'trades'} today.` : 'This is the last trade today.';
    const terms =
      balance < 0
        ? (offer.locked ?? 0) < -balance
          ? `Need ${count(-balance)} more ${goodsName(item.cost, -balance)}.`
          : `Unlock your ${goodsName(item.cost, 2)} in storage first.`
        : `You’ll have ${count(balance)} × ${goodsName(item.cost, balance)} left. ${stock}`;
    return {
      title: 'Trade for ' + text(item.name) + '?',
      body: `Give up ${item.amount} × ${goodsName(item.cost, item.amount)} from vessel storage for 1 × ${text(item.name)}. ${terms}`,
      action: 'Confirm trade',
    };
  }
  return;
}
