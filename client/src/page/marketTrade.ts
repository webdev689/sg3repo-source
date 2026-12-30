import { isMovingSkin } from '../../../shared/armory.ts';
import { weaponLabel } from '../../../shared/crew/weaponNames.ts';
import { addCurrency } from '../../../shared/loot.ts';
import { hardware, itemInfo, slots } from '../../../shared/crew/cargo.ts';
import type { MarketItem } from '../../../shared/crew/market.ts';
import type { MarketBoard, MarketOffer } from '../../../shared/crew/marketDesk.ts';
import { isGraded } from './cargoIcon.ts';
import { goodsName } from '../platform/itemFacts.ts';
import { lootIcon, lootTier } from '../platform/loot.ts';
import { creditValue, full as count } from './quantity.ts';
import { plainText as text } from './starfarerCard.ts';

export function tierOf({ item, weapon }: MarketOffer) {
  if (item.kind === 'sale') return isGraded(item.id) ? item.tier : undefined;
  if (item.kind === 'part' || item.kind === 'grenade' || item.kind === 'protection' || item.kind === 'utility')
    return item.tier;
  if (item.kind === 'weapon') return item.roll?.tier ?? weapon?.tier;
  return;
}

export const reading = (key: string, value: string | number) => {
  const numeric = typeof value === 'number' || /^[×+ ]*\d/.test(value);
  return `<div${numeric ? ' class="mkNumber"' : ''}><small>${key}</small><b>${value}</b></div>`;
};
const credit = lootIcon({ kind: 'credits', tier: 0 });

type Sale = Extract<MarketItem, { kind: 'sale' }>;
/** Use the same arithmetic as the vendor before the crew gives up its salvage. */
export function saleBalance(item: Sale, board: MarketBoard) {
  try {
    return addCurrency(board.credits, item.credits * item.count);
  } catch {
    return null;
  }
}

export function payment(item: Sale) {
  return `${credit} ${count(item.credits * item.count)}`;
}
export function proceeds(item: Sale) {
  return creditValue(item.credits * item.count);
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
      return [reading('Type', isMovingSkin(item.id) ? 'Animated skin' : 'Weapon skin'), reading('Uses', 1), owned];
    case 'material':
      return [reading('Per order', '× 1'), owned, stock];
    case 'exchange':
      return [
        reading('Trade in', item.amount + ' × ' + goodsName(item.cost, item.amount)),
        reading('Available', count(held)),
        stock,
      ];
    case 'sale':
      return [reading('Unlocked', count(held || item.count)), reading('Credits each', item.credits)];
    case 'reserve':
      return [
        reading('Increase', item.id === 'case' ? '+1 Medpatch' : '+1 grenade'),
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
      return item.surplus ? 'Military surplus · 20% off · One per shipment' : itemInfo(item.id, item.tier);
    case 'skin':
      return item.surplus ? 'Military surplus · 20% off · One per shipment' : itemInfo(item.id);
    case 'material':
      return itemInfo(item.id);
    case 'exchange':
      return 'Receive 1 unit per trade';
    case 'sale':
      return 'Sell ×' + count(item.count) + ' for ' + proceeds(item);
  }
}

export function tradeDetails(item: TradeItem) {
  switch (item.kind) {
    case 'reserve':
      return item.id === 'case'
        ? 'One extra Medpatch at the best grade you own. Soldiers carrying a Repair Tool still bring the tool instead.'
        : 'One extra grenade of any kind on every mission. The sling and Frag pouch work together.';
    case 'part':
      return (
        (item.surplus ? itemInfo(item.id, item.tier) + '. ' : '') +
        'Fit this part in Workshop & storage at the crew console. Removing it returns it to vessel storage.'
      );
    case 'skin':
      return 'Apply this finish in Workshop & storage at the crew console. It replaces the weapon’s current finish and consumes the skin.';
    case 'material':
      return 'Each order adds one unit to vessel storage. Stock resets at midnight UTC.';
    case 'exchange':
      return itemInfo(item.id) + ' Trades reset at midnight UTC.';
    case 'sale':
      if (item.id === 'weapon') return 'This serial and its finish leave your armory. Fitted parts return to storage.';
      return itemInfo(item.id, item.tier, item.plus) + ' Only the selected quantity will be sold.';
  }
}

export function tradeDialog(offer: MarketOffer, board: MarketBoard) {
  const { item } = offer;
  if (item.kind === 'sale') {
    const balance = saleBalance(item, board);
    if (balance === null)
      return {
        title: 'Wallet full',
        body: 'Spend Credits before selling these items. Your salvage stays in vessel storage.',
        action: 'Sell all',
        blocked: true,
      };
    const credits = creditValue(balance);
    const tier = tierOf(offer);
    const grade = tier === undefined ? '' : lootTier(tier) + ' ';
    const rank = item.plus || offer.weapon?.plus;
    const exact = grade + text(weaponLabel(item.name, offer.weapon)) + (rank ? ' +' + rank : '');
    const record =
      tier !== undefined
        ? 'Serial ' +
          text(item.serial) +
          (offer.weapon ? ' · Level ' + offer.weapon.level + ' · ' + offer.weapon.xp + ' XP' : '') +
          '. '
        : '';
    const needed = item.id !== 'weapon' && board.needed?.[item.id];
    return {
      title: `Sell ${count(item.count)} × ${exact}?`,
      body: `${record}${needed ? needed + ' needs this item today. ' : ''}You’ll receive ${proceeds(item)}. ${item.id === 'weapon' ? 'You lose this serial and its finish. Fitted parts return to storage.' : 'Locked and packed items stay with you.'} Your balance will be ${credits}.`,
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
