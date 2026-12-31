import { weaponLabel } from '../../../shared/crew/weaponNames.ts';
import type { Foundry } from '../../../shared/armory.ts';
import { type CargoSlot, gearLimit } from '../../../shared/cargo.ts';
import { heldItem } from './exchangeHolding.ts';
import { itemInfo, itemName, isPart } from '../../../shared/crew/cargo.ts';
import { badgeXP, crateKey } from '../../../shared/crew/factionDesk.ts';
import { thresholds } from '../../../shared/crew/marketLimits.ts';
import type { MarketBoard, MarketOffer } from '../../../shared/crew/marketDesk.ts';
import type { MarketItem } from '../../../shared/crew/market.ts';
import { isProtection } from '../../../shared/crew/protection.ts';
import { rankForService, rankNames, serviceThresholds, serviceProgress } from '../../../shared/crew/serviceRank.ts';
import { gradeInk, lootTier } from '../platform/loot.ts';
import { cargoIcon } from './cargoIcon.ts';
import { cells, type Locker } from './cargoPanel.ts';
import { plainText as text } from './starfarerCard.ts';
import { actions, art, artBox, inspector, summary, values } from './marketPanel.ts';
import { tierOf } from './marketTrade.ts';
import { progress } from './weaponInspection.ts';
import { chevron, clock, coin, tick } from './envoyPanel.ts';
import type { Catalog } from './fieldArmory.ts';
import { full } from './quantity.ts';

export type Department = 'trade' | 'requests' | 'rewards';
const groups = ['All', 'Arms', 'Protection', 'Supplies', 'Materials', 'Melee'];
function category({ kind }: MarketItem) {
  if (kind === 'melee') return 5;
  if (kind === 'weapon' || kind === 'part') return 1;
  if (kind === 'protection') return 2;
  if (kind === 'material' || kind === 'exchange') return 4;
  return 3;
}
export function standing(board: MarketBoard) {
  const { level, points, floor, next } = board.standing!;
  const progress = next ? (100 * (points - floor)) / (next - floor) : 100;
  return `<div class="fxLevel"><div>Faction level ${level}<b>${points}${next ? ' / ' + next : ' · MAX'}</b></div><i role="progressbar" aria-label="Faction standing" aria-valuemin="${next ? floor : 0}" aria-valuenow="${points}" aria-valuemax="${next ?? points}"><u style="width:${progress}%"></u></i></div>
 <span class="evFunds">${coin}<b>${full(board.credits)}</b><span>Credits</span></span>`;
}
function nav(board: MarketBoard, tab: Department) {
  const ready = board.tasks!.filter((task) => !task.done && !task.blocked && task.held >= task.count).length;
  const button = (id: Department | 'recruits', title: string, n = 0) => {
    const note =
      id === 'rewards'
        ? `${full(board.crates!)} ${board.crates === 1 ? 'crate' : 'crates'} · ${full(board.badges!)} ${board.badges === 1 ? 'badge' : 'badges'}`
        : ready + ' ready';
    return `<button type="button" data-tab="${id}" aria-pressed="${tab === id}" ${n ? 'aria-label="' + title + ' · ' + note + '"' : ''}>${title}${n ? '<b>' + full(n) + '</b>' : ''}</button>`;
  };
  return `<nav aria-label="Faction services">${button('trade', 'Trade')}${button('requests', 'Daily requests', ready)}${button('rewards', 'Rewards', board.crates! + board.badges!)}${button('recruits', 'Recruits')}<span>${clock}<span>Refresh</span><time aria-label="Time to midnight UTC"></time></span></nav>`;
}
function racks(board: MarketBoard, index: number, group: number, book?: Catalog) {
  const tabs = groups
    .map((name, i) => {
      const first = board.items.findIndex(({ item }) => item.kind !== 'sale' && (!i || category(item) === i));
      return `<button type="button" data-group="${i}" data-section="${first}" aria-pressed="${i === group}">${name}</button>`;
    })
    .join('');
  const tiles = board.items
    .map((each, i) => {
      const { item, level, price } = each;
      if (item.kind === 'sale' || (group !== 0 && group !== category(item))) return '';
      const locked = (level ?? 1) > board.standing!.level;
      const tier = tierOf(each);
      const state = each.owned
        ? 'Owned'
        : each.remaining === 0
          ? 'Sold'
          : locked
            ? 'LV ' + level
            : 'surplus' in item && item.surplus
              ? '−20%'
              : '';
      const name =
        item.kind === 'utility' || item.kind === 'grenade'
          ? item.name.replace(lootTier(item.tier) + ' ', '')
          : item.name;
      const title = (tier === undefined ? '' : lootTier(tier) + ' ') + weaponLabel(name, each.weapon);
      const grade = tier === undefined ? '' : `<b>${lootTier(tier)}</b>`;
      const cost = item.kind === 'exchange' ? '×' + item.amount + ' ' + itemName(item.cost) : full(price) + ' Cr';
      return `<button class="fxTile" type="button" data-item="${i}" aria-pressed="${i === index}" aria-label="${text(title)} · ${cost} ${state}" title="${text(title)} · ${cost} ${state}" style="--grade:${tier === undefined ? '#899eaf' : gradeInk[tier]}" ${state ? 'data-state="' + state + '"' : ''} ${item.kind === 'weapon' || item.kind === 'melee' ? 'data-wide' : ''} tabindex="${i === index ? 0 : -1}"><i>${art(item, book, each.weapon, board.pledge)}</i>${grade}<strong>${text(name)}</strong><small>${item.kind === 'exchange' ? 'Barter' : cost}</small></button>`;
    })
    .join('');
  return `<section class="fxStock"><div class="fxRail"><h2>Vendor stock</h2><small>${board.items.filter(({ item, level }) => item.kind !== 'sale' && (level ?? 1) <= board.standing!.level).length} unlocked</small></div><div class="fxTypes">${tabs}</div><div class="fxGrid" data-section-name="${groups[group]}">${tiles}</div></section>`;
}
export function saleQuote(offer: MarketOffer, quantity?: number): MarketOffer {
  if (offer.item.kind !== 'sale' || quantity === undefined) return offer;
  return { ...offer, item: { ...offer.item, count: quantity } };
}
function product(board: MarketBoard, original: MarketOffer, book?: Catalog, quantity?: number) {
  const offer = saleQuote(original, quantity);
  const { item, level = 1 } = offer;
  const sale = item.kind === 'sale';
  const required = thresholds[level - 1] ?? 0;
  const locked = level > board.standing!.level;
  const tier = tierOf(offer);
  const sub = (summary(offer, book) ?? '').replace(item.kind === 'weapon' ? lootTier(tier!) + ' · ' : '', '');
  const name =
    item.kind === 'utility' || item.kind === 'grenade' ? item.name.replace(lootTier(item.tier) + ' ', '') : item.name;
  const needed = sale && item.id !== 'weapon' && board.needed?.[item.id];
  const maximum = original.item.kind === 'sale' ? original.item.count : 1;
  const rank = sale && (item.plus || offer.weapon?.plus);
  const serial =
    sale && tier !== undefined && item.serial
      ? `<p>Serial ${text(item.serial)}${offer.weapon ? ' · Level ' + offer.weapon.level + ' · ' + offer.weapon.xp + ' XP' : ''}</p>`
      : '';
  const load =
    item.kind === 'protection' || item.kind === 'weapon' || item.kind === 'melee' ? board.gearCount : undefined;
  const pick =
    sale && maximum > 1
      ? `<div class="fxQuantity" aria-label="Quantity to sell" role="group">${[
          ['One', 1, 'Select one'],
          ['−', Math.max(1, item.count - 1), 'Decrease quantity'],
          ['+', Math.min(maximum, item.count + 1), 'Increase quantity'],
          ['All', maximum, 'Select entire stack'],
        ]
          .map(
            ([label, n, help], i) =>
              `${i === 2 ? '<output>×' + full(item.count) + '</output>' : ''}<button type="button" aria-label="${help}" data-quantity="${n}" data-key="${i}" ${n === item.count ? 'disabled' : ''}>${label}</button>`,
          )
          .join('')}</div>`
      : '';

  const note = locked
    ? `${required - board.standing!.points} more standing needed. Complete daily requests.`
    : sale
      ? item.id === 'weapon'
        ? 'The weapon and finish will be lost. Parts return to storage.'
        : 'Only the selected quantity leaves your vessel.'
      : item.kind === 'melee' || item.kind === 'protection'
        ? 'Equip at the crew console. Upgrade with materials to +10. Worn gear is at risk on deployment.'
        : item.kind === 'weapon'
          ? offer.weapon?.perks.map((perk) => text(perk.name) + ' · Lv ' + perk.level).join(' / ')
          : '';
  return `<section class="fxFocus"><div class="fxRail"><h2>${sale ? 'Sell to vendor' : item.kind === 'exchange' ? 'Exchange' : 'Purchase'}</h2>${sale ? '' : '<small>Level ' + level + '</small>'}</div>
  <div class="fxRead"><div class="mkProduct">
  ${artBox(offer, book, board.pledge)}
  <div class="mkLine" id="mkOffer"><div>${tier === undefined ? '' : `<small style="color:${gradeInk[tier]}">${lootTier(tier)}</small>`}<h3>${text(weaponLabel(name, offer.weapon))}${rank ? ' +' + rank : ''}</h3><small>${sub}</small></div></div>
  ${values(offer, book)}</div>
  ${serial}${load !== undefined ? `<p>Gear in service and storage · ${load} / ${gearLimit}</p>` : ''}
  ${sale && item.id !== 'weapon' && isProtection(item.id) ? `<p>${text(itemInfo(item.id, item.tier, item.plus))}</p>` : ''}
  ${needed ? `<p class="fxWarning">${needed} needs this item today.</p>` : ''}
  ${note ? `<p>${note}</p>` : ''}
  ${offer.remaining !== undefined && !sale && item.kind !== 'material' && item.kind !== 'exchange' ? `<p>${offer.remaining} left today</p>` : ''}</div>
  ${pick}<div class="evActions">${actions(offer, false, board)}</div></section>
  ${inspector(offer, book, board.pledge)}`;
}
function warehouse(board: MarketBoard, book?: Catalog) {
  const locker: Locker = { name: 'Vessel storage', key: 'vessel', grid: board.vessel! };
  return `<section class="fxHold">${cells({ lockers: [locker], ...(book && { book }), ...(board.pledge && { foundry: board.pledge }) }, locker, 0, true)}
 <p>Select an unlocked item to sell. ◆ Daily request</p></section>`;
}
const delivery = (board: MarketBoard) =>
  board
    .tasks!.map((task, i) => {
      const { held, count, locked, done, item, title, points, blocked } = task;
      const ready = held >= count;
      const amount = done
        ? full(count) + ' delivered'
        : full(held) + ' available · ' + full(count) + ' needed' + (locked ? ' · ' + full(locked) + ' locked' : '');
      const action = done
        ? tick + ' Delivered'
        : blocked
          ? text(blocked)
          : ready
            ? 'Hand in ×' + count
            : locked
              ? 'Unlock aboard'
              : 'Find in the field';
      return `<article class="fxJob"${done ? ' data-complete' : ready && !blocked ? ' data-ready' : ''}><div class="fxJobIcon">${cargoIcon(item, task.tier)}</div>
  <div><small>${text(title)}</small><h3>${text(itemName(item))}</h3><p>${amount}</p></div>
  <div><b>${done ? 'Received' : board.standing!.next ? '+' + Math.min(points, thresholds.at(-1)! - board.standing!.points) + ' standing' : 'Max standing'}</b><p>1 faction crate</p></div>
  <button type="button" data-job="${i}" aria-label="${text(itemName(item))} · ${done ? 'Delivered' : action}" ${done || !ready || blocked ? 'disabled' : ''}>${action}</button></article>`;
    })
    .join('');
function jobs(board: MarketBoard) {
  const { level, next, points: earned } = board.standing!;
  const done = board.tasks!.filter((task) => task.done).length;
  return `<div class="fxTasks"><section><h2>Supply requests <b>${done} / ${board.tasks!.length}</b></h2><p>${done === board.tasks!.length ? 'All requests delivered. New orders arrive at midnight UTC.' : 'Extract the requested items and stow them aboard. Deliver each order once per day.'}</p>${delivery(board)}</section>
 <section><h2>Faction standing</h2><p>${next ? full(next - earned) + ' standing to level ' + (level + 1) : 'All levels unlocked'} · Select a level to preview stock.</p>${thresholds
   .map((points, i) => {
     const goods = board.items.filter(({ item, level }) => level === i + 1 && item.kind !== 'sale');
     const offer = goods.find(({ item }) => item.kind === 'protection') ?? goods[0];
     if (!offer) return '';
     const sample = offer.item;
     const icon = sample.kind === 'protection' ? cargoIcon(sample.id, sample.tier) : '';
     return `<button type="button" class="fxStep" data-lot="${board.items.indexOf(offer)}" ${i < level ? 'data-earned' : ''}${i === level ? ' data-next' : ''}><b>LV ${i + 1}</b><div>${i < level ? 'Unlocked' : points + ' standing'}<small>${goods.length} offers · ${text(sample.name)}</small></div><i>${icon}</i>${chevron}</button>`;
   })
   .join('')}</section></div>`;
}
function receipts(board: MarketBoard) {
  return board
    .contents!.map(
      ({ item, count, tier }) =>
        `<li>${cargoIcon(item, tier)}<span${isPart(item) || isProtection(item) ? ` style="color:${gradeInk[tier]}"` : ''}>${isPart(item) || isProtection(item) ? lootTier(tier) + ' ' : ''}${text(itemName(item))}</span><b>×${count}</b></li>`,
    )
    .join('');
}
const gain = (n: number) => Math.max(0, Math.min(badgeXP, serviceThresholds.at(-1)! - n));
function rewards(id: Foundry, board: MarketBoard) {
  const crate = crateKey(id);
  const people = board
    .recipients!.map((person, i) => {
      const serviceGain = gain(person.points);
      const { target: next, earned, remaining, span, next: rank } = serviceProgress(person.points);
      const advancement = next ? full(remaining) + ' XP to ' + rank : 'Highest rank';
      const forecast = next && board.badges && serviceGain >= remaining;
      const change = serviceGain > 0 ? 'Give +' + serviceGain : 'Max';
      return `<button type="button" data-recipient="${i}" data-person="${text(person.id)}" ${serviceGain <= 0 || !board.badges ? 'disabled' : ''}><canvas data-honor="${i}" aria-hidden="true"></canvas><div><strong>${text(person.call)}</strong><small>${text(person.name)} · ${text(person.rank)}</small></div><div class="fxService"><b>${person.points}${next ? ' / ' + next : ''} XP</b>${progress('Service XP', earned, span, advancement)}<small>${advancement}</small></div><span>${change}${forecast ? '<small>Promotion</small>' : ''}</span></button>`;
    })
    .join('');
  const locked = (total?: number) =>
    total ? `<p class="fxWarning">${full(total)} locked. Unlock at the crew console.</p>` : '';
  return `<div class="fxTasks fxRewards"><section><h2>${itemName(crate)} <b>×${full(board.crates!)}</b></h2>${locked(board.lockedCrates)}
 <div class="fxContents">${cargoIcon(crate, 0)}<div><small>Next crate</small><ul>${receipts(board)}</ul></div></div>
 ${board.crateBlocked ? `<p class="fxWarning">${text(board.crateBlocked)}</p>` : ''}
 <button type="button" data-unseal ${board.crates && !board.crateBlocked ? '' : 'disabled'}>${board.crates ? 'Open one crate' : board.lockedCrates ? 'No unlocked crates' : 'Complete a request to earn a crate'}</button></section>
 <section><h2>${cargoIcon('badge', 0)} Badge of Honor <b>×${full(board.badges!)}</b></h2>${locked(board.lockedBadges)}<p>${board.badges ? 'Award up to ' + badgeXP + ' service XP to one recruit. Veteran is the highest rank.' : 'Open a faction crate to earn a badge.'}</p>${people || '<p>No permanent recruits available.</p>'}</section></div>`;
}
export function exchange(
  id: Foundry,
  board: MarketBoard,
  index: number,
  tab: Department,
  group: number,
  book?: Catalog,
  quantity?: number,
  kept?: CargoSlot,
  reviewTrade = false,
) {
  const body =
    tab === 'requests'
      ? jobs(board)
      : tab === 'rewards'
        ? rewards(id, board)
        : `<div class="fxTrade">${racks(board, kept ? -1 : index, group, book)}${kept ? heldItem(id, board, kept, book) : product(board, board.items[index]!, book, quantity)}${warehouse(board, book)}</div>`;
  const header = nav(board, tab);
  if (!reviewTrade) return header + body;
  const tip =
    tab === 'requests'
      ? 'Deliver items from vessel storage for standing and crates.'
      : tab === 'rewards'
        ? 'Open crates here. Give a Badge of Honor to a recruit for XP.'
        : !board.credits
          ? 'Earn Credits on missions or sell spare items from vessel storage.'
          : 'Select stock to buy or a stored item to sell. Daily requests earn standing.';
  return header + '<p class="fxWatch"><b>First Watch</b> ' + tip + '</p>' + body;
}
export function servicePrompt(id: Foundry, board: MarketBoard, request: number, recipient: number) {
  const job = board.tasks?.[request];
  const person = board.recipients?.[recipient];
  const serviceGain = person ? gain(person.points) : 0;
  const promoted = person && rankForService(person.points + serviceGain) > rankForService(person.points);
  const reward = job ? Math.min(job.points, thresholds.at(-1)! - board.standing!.points) : 0;
  const title = job
    ? 'Deliver ' + job.count + ' × ' + itemName(job.item) + '?'
    : person
      ? 'Honor ' + person.call + '?'
      : 'Open ' + itemName(crateKey(id)) + '?';
  const body = job
    ? `Remove the requested goods from vessel storage for 1 ${itemName(crateKey(id))}${reward ? ' and +' + reward + ' standing' : ''}.`
    : person
      ? `Use one Badge of Honor for ${text(person.name)}. Service XP ${person.points} → ${person.points + serviceGain}. ${promoted ? 'Promotion to ' + rankNames[rankForService(person.points + serviceGain)] + '.' : ''}`
      : `<ul>${receipts(board)}</ul>These items will go to vessel storage.`;
  const action = job ? 'Deliver' : person ? 'Award badge' : 'Open crate';
  const key = job?.key ?? (person ? 'badge/' + person.id : 'open');
  const message = job
    ? 'Delivered. Open your crate in Rewards.'
    : person
      ? `${person.call} gained ${serviceGain} service XP.${promoted ? ' Promoted to ' + rankNames[rankForService(person.points + serviceGain)] + '.' : ''}`
      : board.contents!.map(({ item, count }) => count + ' × ' + itemName(item)).join(' · ');
  const html = `<dialog class="evConfirm" aria-labelledby="evQuestion"><div class="evLabel">${id}</div><h3 id="evQuestion">${text(title)}</h3><div class="fxTerms">${body}</div><div class="evChoices"><button type="button" id="evCancel" autofocus>Cancel</button><button type="button" data-pay="confirm">${action}</button></div></dialog>`;
  return { key, message, html };
}
