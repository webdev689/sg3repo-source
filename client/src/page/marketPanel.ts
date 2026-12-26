import { archetypeName, archetypeOf, archetypesFor, weaponStats, type Foundry } from '../../../shared/armory.ts';
import { fittedArt, partIcon } from './fittedArt.ts';
import { glassNames } from '../platform/armory.ts';
import { compatible } from '../../../shared/crew/weaponKit.ts';
import { cargoIcon } from './cargoIcon.ts';
import {
  category,
  reading,
  isTrade,
  tradeDetails,
  tradeDialog,
  payment,
  proceeds,
  tierOf,
  tradeFacts,
  tradeSummary,
} from './marketTrade.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { marketStats, type MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { itemArt, itemDialog } from './itemInspection.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { currencyOf, isSupply, marketNames, type MarketId, type MarketItem } from '../../../shared/crew/market.ts';
import type { MarketBoard, MarketOffer } from '../../../shared/crew/marketDesk.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { issueOf } from '../../../shared/crew/supplies.ts';
import { fabric } from './commanderBanner.ts';
import { lootIcon, lootName, lootTier } from '../platform/loot.ts';
import { medpatchPercent } from '../platform/supplyGrades.ts';
import { clock, tick } from './envoyPanel.ts';
import type { Catalog } from './fieldArmory.ts';
import { rarityFrame } from './rarityFrame.ts';
import { factionGlyph } from './starfarerArt.ts';
import { inspectionTitle, plainText as text } from './starfarerCard.ts';
import { mark, weaponMeters, weaponDossier, weaponReference } from './weaponInspection.ts';

const racks = {
  black: 'Daily shipment',
  armory: 'Daily weapons',
  convenience: 'Supply counter',
  tailor: 'Trading post',
};
const reference = weaponReference(
  [0, 2, 4, 6, 8].flatMap((variant) => archetypesFor(variant).map((rate) => weaponStats(variant, rate))),
);
const heading: Partial<Record<MarketItem['kind'], string>> = {
  weapon: 'Weapon',
  outfit: 'Commander outfit',
  glyph: 'Banner glyph',
  utility: 'Field utility',
  throwable: 'Throwable',
};

/** The mark and the name of what `item` is paid for with. */
const money = (item: MarketItem) => {
  const one = { kind: currencyOf(item), tier: 0 } as const;
  return { icon: lootIcon(one), name: lootName(one) };
};
/** What a soldier goes down with once `item` is bought: how many, and what of. */
const packed = (item: MarketItem, held?: number) => {
  const { frags, patches } = issueOf({ pouch: true, patch: 0 });
  if (item.kind === 'reserve' && item.id === 'case') return `${held ?? patches + 1} Medpatches`;
  return item.kind === 'utility' ? `${held ?? patches} ${item.name}es` : `${held ?? frags} Frags`;
};

export function vendorLabel(id: MarketId, board: MarketBoard) {
  if (id === 'armory') return board.pledge ? tick + board.pledge + ' access' : 'Foundry weapons';
  return {
    black: 'Weapons, parts &amp; skins',
    tailor: 'Materials &amp; salvage',
    convenience: 'Supplies &amp; cosmetics',
  }[id];
}
function sealed() {
  const wards = districts
    .map(
      (ward, i) =>
        `<li style="--light:${ward.light}">${factionGlyph(factions[i]!)}<div><strong>${ward.faction}</strong><small>${ward.name}</small></div></li>`,
    )
    .join('');
  return `<section class="mkSealed">
 <h3>Foundry record required</h3>
 <p>Your commander’s foundry determines which weapons Tal can issue. This crew has no foundry on file.</p>
 <div class="evRail"><h3>Recruiting halls</h3><i></i></div>
 <ul>${wards}</ul>
 </section>`;
}

export function art(item: MarketItem, book?: Catalog, weapon?: MarketWeapon, pledge?: Foundry | null) {
  switch (item.kind) {
    case 'weapon':
      return fittedArt(book!, item.id, item.variant, weapon);
    case 'outfit':
      return `<canvas width="48" height="64" data-fitting="${item.id}" aria-label="${text(item.name)}"></canvas>`;
    case 'glyph':
      return `<div class="mkFabric">${fabric(item.id)}</div>`;
    case 'reserve':
      return `<div class="mkSupply">${itemArt(itemFacts(item.id === 'case' ? 'medkit' : 'Frag')!)}<b>+1</b></div>`;
    case 'part': {
      const model = book && pledge && book.founders[pledge].arms[item.id === 'scope' ? 2 : 0];
      const icon = book && model ? partIcon(book, model, item.id, item.tier) : cargoIcon(item.id, item.tier);
      return `<div class="mkCargo">${icon}</div>`;
    }
    case 'material':
    case 'exchange':
    case 'sale':
    case 'skin':
      return `<div class="mkCargo">${cargoIcon(item.id, 0)}</div>`;
    case 'throwable':
      return `<div class="mkSupply">${itemArt(itemFacts(item.id)!)}</div>`;
    case 'utility':
      return `<div class="mkSupply">${itemArt(itemFacts(item.id)!, item.tier)}</div>`;
  }
}
function values(offer: MarketOffer, book?: Catalog) {
  const { item, owned, weapon } = offer;
  const facts = tradeFacts(offer);
  if (facts) return `<div class="mkFacts">${facts.join('')}</div>`;
  if (item.kind === 'weapon' && book) {
    const base = marketStats(book.types[item.variant]!, weapon);
    const heat = item.id === 'Crimson';
    return `<div class="sfNumbers">${weaponMeters(base, reference, heat ? 'Vent' : 'Reload')}<div class="sfAmmo">
  ${reading(heat ? 'Heat limit' : 'Magazine', base.mag)}${reading(heat ? 'Charge' : 'Capacity', base.capacity)}</div></div>`;
  }
  const { frags, patches } = issueOf({ pouch: true, patch: 0 });
  const stat = [
    item.kind === 'utility'
      ? reading('Heals', `${medpatchPercent(item.tier)}%`)
      : reading('Type', heading[item.kind] ?? ''),
    isSupply(item)
      ? reading('Each soldier', `× ${offer.held ?? (item.kind === 'utility' ? patches : frags)}`)
      : reading('Slot', item.kind === 'glyph' ? 'Banner' : 'Outfit'),
    reading('Collection', owned ? 'Owned' : 'Available'),
  ];
  return `<div class="mkFacts">${stat.join('')}</div>`;
}
function description(item: MarketItem) {
  if (isTrade(item)) return `<h3>${text(tradeSummary(item))}</h3><p>${text(tradeDetails(item))}</p>`;
  if (item.kind === 'outfit')
    return '<h3>Commander outfit</h3><p>Previewed on your commander. Change clothes from your Commander ID. Your current outfit stays equipped.</p>';
  return '<h3>Banner glyph</h3><p>Select this design from your Commander ID. The emblem, colors and background stay together across all tabs.</p>';
}
function summary({ item, weapon }: MarketOffer, book?: Catalog) {
  if (isTrade(item)) return text(tradeSummary(item));
  switch (item.kind) {
    case 'weapon':
      if (item.roll)
        return text(
          [lootTier(item.roll.tier), book!.types[item.variant]!.family, archetypeName(item.roll.archetype)].join(' · '),
        );
      return text([weapon?.rarity, item.id, book!.types[item.variant]!.family].filter(Boolean).join(' · '));
    case 'throwable':
    case 'utility':
      return 'Bought once, for every mission';
    case 'glyph':
      return 'Commander banner';
    case 'outfit':
      return 'Commander outfit';
  }
}
function artBox(offer: MarketOffer, book?: Catalog, pledge?: Foundry | null) {
  const { item } = offer;
  const crest = item.kind === 'weapon' ? factionGlyph(item.id) : '';
  return `<div class="mkBay" data-kind="${item.kind}"><div class="mkEmblem">${crest}</div>${art(item, book, offer.weapon, pledge)}${rarityFrame(tierOf(offer))}</div>`;
}
export function inspectorPrefix(item: MarketItem) {
  return item.kind === 'weapon' ? 'sfGun' : item.kind === 'utility' || item.kind === 'throwable' ? 'sfItem' : 'sf';
}
export function inspector(offer: MarketOffer, book?: Catalog, pledge?: Foundry | null) {
  const { item, owned, price, weapon } = offer;
  if (item.kind === 'weapon' && book) {
    const frame = book.types[item.variant]!,
      maker = book.founders[item.id];
    return weaponDossier({
      name: item.name,
      family: frame.family,
      faction: item.id,
      intrinsic: maker.intrinsic,
      rule: maker.rule,
      artwork: art(item, book, weapon),
      numbers: values(offer, book),
      progress: weapon ?? null,
      frame: {
        name: archetypeName(weapon?.archetype ?? item.roll?.archetype ?? archetypeOf(item.variant)),
        note: item.roll ? 'One serial per shipment. Traits stay with this weapon.' : frame.note,
        sights: compatible(item.variant, 'scope') ? glassNames : glassNames.slice(0, 3),
        status: item.roll
          ? lootTier(item.roll.tier)
          : weapon?.source === 'owned'
            ? 'Owned · ' + weapon.id
            : owned
              ? 'Owned'
              : weapon
                ? 'New issue'
                : 'Collection',
      },
    });
  }
  if (item.kind === 'utility') return itemDialog({ facts: itemFacts(item.id, item.tier)!, tier: item.tier, price });
  if (item.kind === 'throwable') return itemDialog({ facts: itemFacts(item.id)!, price });
  return `<dialog id="sfCard" class="mkInspect" aria-labelledby="sfTitle">
 ${inspectionTitle('sf', text(item.name), mark('focus'))}
 <div class="mkSplit"><div>${artBox(offer, book, pledge)}${values(offer, book)}</div>
 <section>${description(item)}</section></div></dialog>`;
}
function actions(offer: MarketOffer, wearing: boolean, blocked: boolean) {
  const { item, price, owned } = offer;
  const details = `<button type="button" id="sfOpen" aria-haspopup="dialog" aria-controls="${inspectorPrefix(item)}Card">${mark('focus')} Inspect</button>`;
  if (owned || wearing) return details + `<b class="mkOwned">${tick} ${wearing ? 'Equipped' : 'Owned'}</b>`;
  if (offer.remaining === 0) return details + '<b class="mkOwned">Sold out today</b>';
  const label =
    item.kind === 'sale'
      ? `Sell stack <span>${payment(item)}</span>`
      : item.kind === 'exchange'
        ? blocked
          ? 'Need more materials'
          : 'Trade'
        : `${blocked ? 'Need' : 'Buy'}<span>${money(item).icon} ${price}</span>`;
  return (
    details +
    `<button type="button" id="mkBuy" class="evPrimary" aria-haspopup="dialog"${blocked ? ' disabled' : ''}>${label}</button>`
  );
}
export function shelves(data: EnvoyMenu, board: MarketBoard, selected: number, book?: Catalog) {
  const id = data.market!.id;
  if (id === 'armory' && !board.pledge) return sealed();
  const offer = board.items[selected];
  if (!offer) return '<p class="evProblem">Stock unavailable.</p>';
  const { item, price, owned } = offer;
  const worn = item.kind === 'outfit' && data.market!.worn === item.id;
  const purse = money(item);
  const held = board[currencyOf(item)];
  const blocked = item.kind === 'exchange' ? item.amount > (offer.held ?? 0) : price > held && !worn && !owned;
  const { tabs, same } = category(id, board, item);
  const paired = id === 'armory';
  const maker = board.pledge ?? 'Unpledged';
  const manifest = `<div class="evManifest"><span class="mkOwner">${board.pledge ? factionGlyph(maker) : ''}${maker}</span>
 <span class="evFunds">${purse.icon}<b>${held.toLocaleString('en-US')}</b> ${purse.name}</span></div>`;
  const cards = board.items
    .map((each, index) => {
      const { item: entry } = each;
      if (!same(entry) || (paired && index % 2)) return '';
      const active = paired ? Math.floor(index / 2) === Math.floor(selected / 2) : index === selected;
      return `<button class="mkTile" type="button" data-item="${index}" aria-pressed="${active}" tabindex="${active ? 0 : -1}">${rarityFrame(tierOf(active ? offer : each))}${art(entry, book, (active ? offer : each).weapon, board.pledge)}<b>${text(entry.kind === 'utility' ? lootTier(entry.tier) : entry.name)}</b></button>`;
    })
    .join('');
  const variants = paired
    ? board.items
        .map(({ item: entry, weapon }, index) => {
          if (entry.kind !== 'weapon' || Math.floor(index / 2) !== Math.floor(selected / 2)) return '';
          return `<button type="button" data-frame="${index}" aria-pressed="${selected === index}">${text(weapon?.archetype ? archetypeName(weapon.archetype) : book!.types[entry.variant]!.name)}</button>`;
        })
        .join('')
    : '';
  return `${manifest}${tabs}<div class="evRail${isSupply(item) ? ' mkPermanent' : ''}"><h3>${racks[id]}</h3><i></i>
 ${board.resetsAt && !isSupply(item) ? `<div>${clock}Refresh <time></time></div>` : `<div>In stock</div>`}</div>
 ${board.items.length > 1 ? `<div class="mkStrip" role="group" aria-label="Stock">${cards}</div>` : ''}
 <section class="mkProduct">
 <div class="mkLine"><div><h3>${text(item.name)}</h3><small>${summary(offer, book)}</small></div>
 ${variants ? `<div class="mkFrames" role="group" aria-label="Weapon variant">${variants}</div>` : ''}</div>
 ${artBox(offer, book, board.pledge)}${values(offer, book)}
 </section>
 <div class="evActions">${actions(offer, worn, blocked)}</div>
 ${inspector(offer, book, board.pledge)}`;
}

function collection(item: MarketItem) {
  if (item.kind === 'weapon') return 'crew armory';
  if (item.kind === 'glyph') return 'banner collection';
  if (item.kind === 'outfit') return 'wardrobe';
  return 'vessel storage';
}
/** What the counter says once `item` is paid for. A room opens an outfit as it loads the commander, not before. */
export function bought(item: MarketItem, held?: number) {
  if (item.kind === 'sale') return `Sold ${item.count} × ${item.name} for ${proceeds(item)}.`;
  if (isSupply(item)) return `Your crew now goes down with ${packed(item, held)} each.`;
  const worn = item.kind === 'outfit' ? ' You can wear it the next time you play.' : '';
  return `${item.name} added to your ${collection(item)}.${worn}`;
}
export function orderSummary(id: MarketId, offer: MarketOffer, board: MarketBoard, book?: Catalog) {
  const { item, price } = offer;
  const label =
    item.kind === 'weapon'
      ? item.name + ' · ' + (item.roll ? archetypeName(item.roll.archetype) : book!.types[item.variant]!.name)
      : item.name;
  const gives = isSupply(item)
    ? `Every soldier of yours goes down with ${packed(item, offer.held)} from now on.`
    : `This goes to your ${collection(item)}.`;
  const purse = money(item);
  const trade = tradeDialog(item, board);
  return `<dialog class="evConfirm" aria-labelledby="evQuestion">
 <div class="evLabel">${marketNames[id]}</div><h3 id="evQuestion">${trade?.title ?? `Buy ${text(label)}?`}</h3>
 <p>${trade?.body ?? `${gives} You’ll have ${(board[currencyOf(item)] - price).toLocaleString('en-US')} ${purse.name} left.`}</p>
 <div class="evChoices"><button type="button" id="evCancel" autofocus>Cancel</button>
 <button type="button" data-pay="buy">${trade?.action ?? `Confirm ${purse.icon} ${price}`}</button></div></dialog>`;
}
