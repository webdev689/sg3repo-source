import { weaponLabel } from '../../../shared/crew/weaponNames.ts';
import { archetypeName, archetypeOf, type Foundry } from '../../../shared/armory.ts';
import { sampleControls } from './finishPreview.ts';
import { outfitDescription } from '../../../shared/crew/look.ts';
import { itemInfo, itemName } from '../../../shared/crew/cargo.ts';
import { fittedArt, partIcon } from './fittedArt.ts';
import { glassNames } from '../platform/armory.ts';
import { compatible } from '../../../shared/crew/weaponKit.ts';
import { capacityOf } from './cargoLoadout.ts';
import { cargoIcon } from './cargoIcon.ts';
import {
  reading,
  isTrade,
  tradeDetails,
  tradeDialog,
  payment,
  proceeds,
  saleBalance,
  tierOf,
  tradeFacts,
  tradeSummary,
} from './marketTrade.ts';
import { full } from './quantity.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { marketStats, type MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { itemArt, itemDialog } from './itemInspection.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import { protectionInfo, protectionSlot } from '../../../shared/crew/protection.ts';
import { isMelee, meleeOf } from '../../../shared/crew/melee.ts';
import { meleeArt } from '../platform/meleeArt.ts';
import { meleeReadings } from './meleeView.ts';
import {
  districtMarket,
  currencyOf,
  isSupply,
  marketNames,
  type MarketId,
  type MarketItem,
} from '../../../shared/crew/market.ts';
import type { MarketBoard, MarketOffer } from '../../../shared/crew/marketDesk.ts';
import { issueOf, isDrone, utilityCount } from '../../../shared/crew/supplies.ts';
import { fabric } from './commanderBanner.ts';
import { lootIcon, lootName, lootTier } from '../platform/loot.ts';
import { medpatchPercent } from '../platform/supplyGrades.ts';
import { clock, tick } from './envoyPanel.ts';
import type { Catalog } from './fieldArmory.ts';
import { gradeInk, rarityFrame } from './rarityFrame.ts';
import { factionGlyph } from './starfarerArt.ts';
import { inspectionTitle, plainText as text } from './starfarerCard.ts';
import { mark, weaponMeters, weaponDossier, baseReference } from './weaponInspection.ts';

const heading: Partial<Record<MarketItem['kind'], string>> = {
  outfit: 'Commander outfit',
  glyph: 'Banner glyph',
};

/** The mark and the name of what `item` is paid for with. */
const money = (item: MarketItem) => {
  const one = { kind: currencyOf(item), tier: 0 } as const;
  return { icon: lootIcon(one), name: lootName(one) };
};
/** What a soldier goes down with once `item` is bought: how many, and what of. */
const packed = (item: MarketItem, held?: number) => {
  const { frags, patches } = issueOf({ pouch: true, patch: 0 });
  if (item.kind === 'utility' && item.id !== 'medkit') return utilityCount(item.id, item.tier) + ' × ' + item.name;
  if (item.kind === 'reserve' && item.id === 'case') return `${held ?? patches + 1} Medpatches`;
  return item.kind === 'utility' ? `${held ?? patches} ${item.name}es` : `${held ?? frags} Frags`;
};

export function vendorLabel(id: MarketId) {
  return districtMarket(id) ? 'Faction exchange' : 'Outfits, banner glyphs &amp; finishes';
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
    case 'melee':
    case 'sale':
      if (isMelee(item.id))
        return `<div class="mkCargo mlBlade">${meleeArt(item.id, pledge ?? undefined, item.tier)}</div>`;
      if (item.id === 'weapon')
        return book && weapon && pledge && weapon.variant !== undefined
          ? fittedArt(book, pledge, weapon.variant, weapon)
          : '';
      return `<div class="mkCargo">${cargoIcon(item.id, item.tier)}</div>`;
    case 'protection':
      return `<div class="mkCargo">${cargoIcon(item.id, item.tier)}</div>`;
    case 'material':
    case 'exchange':
    case 'skin':
      return `<div class="mkCargo">${cargoIcon(item.id, 0)}</div>`;
    case 'throwable':
      return `<div class="mkSupply">${itemArt(itemFacts(item.id)!)}</div>`;
    case 'grenade':
    case 'utility':
      return `<div class="mkSupply">${itemArt(itemFacts(item.id)!, item.tier)}</div>`;
  }
}
export function values(offer: MarketOffer, book?: Catalog, paired = false) {
  const { item, owned, weapon } = offer;
  if ((item.kind === 'melee' || item.kind === 'sale') && isMelee(item.id))
    return meleeReadings(item.id, item.tier, item.kind === 'sale' ? item.plus : 0);
  if (item.kind === 'protection')
    return `<div class="mkFacts">${reading('Slot', protectionSlot(item.id) === 'armor' ? 'Armor' : 'Headgear')}${reading('Grade', lootTier(item.tier))}${reading('Upgrade', '+0 / +10')}</div>`;
  const facts = tradeFacts(offer);
  if (facts) return `<div class="mkFacts">${facts.join('')}</div>`;
  if (item.kind === 'weapon' && book) {
    const base = marketStats(book.types[item.variant]!, weapon);
    const heat = item.id === 'Crimson';
    return `<div class="sfNumbers">${weaponMeters(base, baseReference, heat ? 'Vent' : 'Reload')}<div class="sfAmmo">
  ${reading(heat ? 'Heat limit' : 'Magazine', base.mag)}${reading(heat ? 'Charge' : 'Capacity', capacityOf(base, heat, paired))}</div></div>`;
  }
  const { frags, patches } = issueOf({ pouch: true, patch: 0 });
  if (item.kind === 'utility' && item.id !== 'medkit') {
    const stat = itemFacts(item.id, item.tier)!.stats[0]!;
    return `<div class="mkFacts">${reading(stat.label, stat.value)}${reading('If equipped', '× ' + utilityCount(item.id, item.tier))}${reading('Collection', owned ? 'Owned' : 'Available')}</div>`;
  }
  const stat = [
    item.kind === 'utility'
      ? reading('Heals', `${medpatchPercent(item.tier)}%`)
      : item.kind === 'grenade'
        ? reading('Reach', itemFacts(item.id, item.tier)!.stats[0]!.value)
        : reading('Type', heading[item.kind] ?? ''),
    isSupply(item)
      ? reading('Each soldier', `× ${offer.held ?? (item.kind === 'utility' ? patches : frags)}`)
      : reading('Slot', item.kind === 'glyph' ? 'Banner' : 'Outfit'),
    reading('Collection', owned ? 'Owned' : 'Available'),
  ];
  return `<div class="mkFacts">${stat.join('')}</div>`;
}
function description(item: MarketItem) {
  if (item.kind === 'melee')
    return `<h3 style="color:${gradeInk[item.tier]}">${lootTier(item.tier)} · Melee</h3>
    <p>${text(meleeOf(item.id, item.tier).description)}</p><p>Equip at the crew console. Upgrade with materials to +10.</p>`;
  if (item.kind === 'protection')
    return `<h3>${protectionInfo(item.id, item.tier)}</h3><p>Equip at the crew console. Upgrade with materials to +10. Appearance stays the same. Worn and packed gear is lost on failed extraction.</p>`;
  if (isTrade(item)) return `<h3>${text(tradeSummary(item))}</h3><p>${text(tradeDetails(item))}</p>`;
  if (item.kind === 'outfit')
    return `<h3>Commander outfit</h3><p>${text(outfitDescription(item.id))}</p><p>Permanent unlock. Equip from your Commander ID the next time you play.</p>`;
  return '<h3>Banner glyph</h3><p>Select this design from your Commander ID. The emblem, colors and background stay together across all tabs.</p>';
}
export function summary({ item, weapon }: MarketOffer, book?: Catalog) {
  if (item.kind === 'melee') return text(meleeOf(item.id, item.tier).description);
  if (item.kind === 'protection') return text(protectionInfo(item.id, item.tier));
  if (isTrade(item)) return text(tradeSummary(item));
  switch (item.kind) {
    case 'weapon':
      if (item.roll)
        return text(
          [lootTier(item.roll.tier), book!.types[item.variant]!.family, archetypeName(item.roll.archetype)].join(' · '),
        );
      return text(
        [
          weapon?.rarity,
          book!.types[item.variant]!.family,
          archetypeName(weapon?.archetype ?? archetypeOf(item.variant)),
        ]
          .filter(Boolean)
          .join(' · '),
      );
    case 'throwable':
    case 'grenade':
    case 'utility':
      return 'Bought once, for every mission';
    case 'glyph':
      return 'Commander banner';
    case 'outfit':
      return 'Commander outfit';
  }
}
export function artBox(offer: MarketOffer, book?: Catalog, pledge?: Foundry | null) {
  const { item } = offer;
  const crest = item.kind === 'weapon' ? factionGlyph(item.id) : '';
  const preview = item.kind === 'skin' ? ` data-sample="${item.id}"` : '';
  return `<div class="mkBay" data-kind="${item.kind}"${preview}><div class="mkEmblem">${crest}</div>${art(item, book, offer.weapon, pledge)}${rarityFrame(tierOf(offer))}</div>`;
}
export function inspectorPrefix(item: MarketItem) {
  return item.kind === 'weapon' ? 'sfGun' : ['utility', 'throwable', 'grenade'].includes(item.kind) ? 'sfItem' : 'sf';
}
export function inspector(
  offer: MarketOffer & { paired?: boolean },
  book?: Catalog,
  pledge?: Foundry | null,
  worn?: number,
): string {
  const { item, price, weapon, paired = false } = offer;
  if (item.kind === 'sale' && item.id === 'weapon' && weapon?.variant !== undefined && pledge)
    return inspector(
      { item: { kind: 'weapon', id: pledge, variant: weapon.variant, name: item.name }, weapon, price: 0, owned: 1 },
      book,
    );
  if (item.kind === 'weapon' && book) {
    const frame = book.types[item.variant]!,
      maker = book.founders[item.id];
    const fitted = Object.values(weapon?.attachments ?? {}).map(
      ({ item, tier }) => lootTier(tier) + ' ' + itemName(item) + ' · ' + itemInfo(item, tier),
    );
    if (weapon?.skin) fitted.push(itemName(weapon.skin) + ' finish');
    // An owned serial may use the same art as a different cadence or magazine.
    // The original catalog note can describe a shot count it no longer has.
    const note = item.roll
      ? 'One serial per shipment. Traits stay with this weapon.'
      : weapon?.source === 'owned'
        ? 'Values include permanent upgrades and fitted parts.'
        : frame.note;
    return weaponDossier({
      name: weaponLabel(item.name, weapon),
      family: frame.family,
      faction: item.id,
      intrinsic: maker.intrinsic,
      rule: maker.rule,
      artwork: art(item, book, weapon),
      numbers: values(offer, book, paired),
      progress: weapon ?? null,
      frame: {
        name: archetypeName(weapon?.archetype ?? item.roll?.archetype ?? archetypeOf(item.variant)),
        note: paired ? note + ' Cross-Trained reduces reserves by 25% per weapon.' : note,
        fitted,
        sights: compatible(item.variant, 'scope') ? glassNames(item.variant) : glassNames(item.variant).slice(0, 3),
        status: item.roll ? lootTier(item.roll.tier) : weapon?.source === 'owned' ? 'Owned · ' + weapon.id : 'Owned',
      },
    });
  }
  if (item.kind === 'utility' || item.kind === 'grenade')
    return itemDialog({ facts: itemFacts(item.id, item.tier)!, tier: item.tier, price });
  if (item.kind === 'throwable') return itemDialog({ facts: itemFacts(item.id)!, price });
  const comparison =
    item.kind === 'outfit' && worn !== undefined && worn !== item.id
      ? `<div class="mkCompare"><figure><canvas width="48" height="64" data-fitting="${worn}" aria-label="Current uniform"></canvas><figcaption>Wearing</figcaption></figure><figure>${art(item)}<figcaption>Try on</figcaption></figure></div>`
      : artBox(offer, book, pledge);
  return `<dialog id="sfCard" class="mkInspect" aria-labelledby="sfTitle">
 ${inspectionTitle('sf', text(item.name), mark('focus'))}
 <div class="mkSplit"><div>${comparison}${values(offer, book)}</div>
 <section>${description(item)}${item.kind === 'skin' ? sampleControls : ''}</section></div></dialog>`;
}
export function actions(offer: MarketOffer, wearing: boolean, board: MarketBoard) {
  const { item, price, owned } = offer;
  const prefix =
    item.kind === 'sale' && item.id === 'weapon' && offer.weapon?.variant !== undefined && board.pledge
      ? 'sfGun'
      : inspectorPrefix(item);
  const details = `<button type="button" id="sfOpen" aria-haspopup="dialog" aria-controls="${prefix}Card">${mark('focus')} Inspect</button>`;
  if ((offer.level ?? 1) > (board.standing?.level ?? 1))
    return details + `<b class="mkOwned">Unlock at faction level ${offer.level}</b>`;
  if (owned || wearing) return details + `<b class="mkOwned">${tick} ${wearing ? 'Equipped' : 'Owned'}</b>`;
  if (offer.remaining === 0) return details + '<b class="mkOwned">Sold out today</b>';
  if (offer.storageFull && (item.kind === 'weapon' || item.kind === 'protection' || item.kind === 'melee'))
    return details + '<b class="mkOwned">Gear full · Sell or dismantle a spare</b>';
  if (offer.storageFull) return details + '<b class="mkOwned">Storage limit reached for this item</b>';
  if (item.kind === 'weapon' && board.armoryFull)
    return details + '<b class="mkOwned">Armory full · Sell or dismantle a spare</b>';
  const short = item.kind === 'exchange' ? item.amount - (offer.held ?? 0) : price - board[currencyOf(item)];
  const blocked = item.kind === 'sale' ? saleBalance(item, board) === null : short > 0;
  const label =
    item.kind === 'sale'
      ? blocked
        ? 'Wallet full'
        : `Sell <span>${payment(item)}</span>`
      : item.kind === 'exchange'
        ? !blocked
          ? 'Trade'
          : (offer.locked ?? 0) < short
            ? 'Need more materials · ' + full(short)
            : 'Unlock materials first'
        : `${blocked ? 'Need' : 'Buy'}<span>${money(item).icon} ${blocked ? full(short) + ' more' : full(price)}</span>`;
  return (
    details +
    `<button type="button" id="mkBuy" class="evPrimary" aria-haspopup="dialog" aria-describedby="mkOffer"${blocked ? ' disabled' : ''}>${label}</button>`
  );
}
export function shelves(data: EnvoyMenu, board: MarketBoard, selected: number, book?: Catalog) {
  const offer = board.items[selected];
  if (!offer) return '<p class="evProblem">Stock unavailable.</p>';
  const { item } = offer;
  const worn = item.kind === 'outfit' && data.market!.worn === item.id;
  const purse = money(item);
  const held = board[currencyOf(item)];
  const maker = board.pledge ?? 'Unpledged';
  const manifest = `<div class="evManifest"><span class="mkOwner">${board.pledge ? factionGlyph(maker) : ''}${maker}</span>
 <span class="evFunds">${purse.icon}<b>${full(held)}</b> ${purse.name}</span></div>`;
  const cards = board.items
    .map((each, index) => {
      const { item: entry } = each;
      const active = index === selected;
      const title =
        text(weaponLabel(each.item.name, each.weapon)) +
        ' · ' +
        summary(each, book) +
        (each.owned
          ? ' · Owned'
          : each.remaining === 0
            ? ' · Sold out today'
            : each.price
              ? ' · ' + full(each.price) + ' ' + money(entry).name
              : '');
      const quote =
        !each.owned && each.remaining !== 0 ? `<span class="mkShardPrice">${purse.icon}${full(each.price)}</span>` : '';
      return `<button class="mkTile" type="button" data-item="${index}" aria-pressed="${active}"${each.owned || each.remaining === 0 ? ' data-stock="' + (each.owned ? 'Owned' : 'Sold out') + '"' : 'surplus' in entry && entry.surplus ? ' data-stock="Surplus"' : ''} aria-label="${title}" title="${title}" tabindex="${active ? 0 : -1}">${rarityFrame(tierOf(each))}${art(each.item, book, each.weapon, board.pledge)}${quote}<b>${text(entry.name)}</b></button>`;
    })
    .join('');
  return `${manifest}<div class="evRail"><h3>Daily cosmetics</h3><i></i>
 <div>${clock}Refresh <time></time></div></div>
 ${board.items.length > 1 ? `<div class="mkStrip" role="group" aria-label="Stock">${cards}</div>` : ''}
 <section class="mkProduct">
 <div class="mkLine" id="mkOffer"><div><h3>${text(weaponLabel(item.name, offer.weapon))}</h3><small>${summary(offer, book)}</small></div>
 ${offer.price && !offer.owned ? `<b class="mkPrice">${full(offer.price)} ${purse.name}</b>` : ''}</div>
 ${artBox(offer, book, board.pledge)}${values(offer, book)}
 </section>
 <div class="evActions">${actions(offer, worn, board)}</div>
 ${inspector(offer, book, board.pledge, data.market!.worn)}`;
}

function collection(item: MarketItem) {
  if (item.kind === 'weapon') return 'crew armory';
  if (item.kind === 'glyph') return 'banner collection';
  if (item.kind === 'outfit') return 'wardrobe';
  return 'vessel storage';
}
/** What the counter says once `item` is paid for. A room opens an outfit as it loads the commander, not before. */
export function bought(item: MarketItem, held?: number) {
  if (item.kind === 'melee') return `${lootTier(item.tier)} ${item.name} added to vessel storage.`;
  if (item.kind === 'sale') return `Sold ${full(item.count)} × ${item.name} for ${proceeds(item)}.`;
  if (item.kind === 'grenade') return `${item.name} is yours to give out. Choose who throws it at the crew console.`;
  if (item.kind === 'utility' && item.id !== 'medkit') return `${item.name} unlocked. Equip it at the crew console.`;
  if (isSupply(item)) return `Your crew now goes down with ${packed(item, held)} each.`;
  const worn = item.kind === 'outfit' ? ' You can wear it the next time you play.' : '';
  return `${item.name} added to your ${collection(item)}.${worn}`;
}
export function orderSummary(id: MarketId, offer: MarketOffer, board: MarketBoard) {
  if (offer.storageFull || (offer.level ?? 1) > (board.standing?.level ?? 1)) return '';
  const { item, price } = offer;
  let label = item.name;
  let gives = `This goes to your ${collection(item)}.`;
  if (item.kind === 'weapon') {
    if (!item.roll) return '';
    label = weaponLabel(
      [item.name, lootTier(item.roll.tier), archetypeName(item.roll.archetype)].join(' · '),
      offer.weapon,
    );
    gives = 'This is today’s only copy of this roll. ' + gives;
  } else if (item.kind === 'melee') {
    label = lootTier(item.tier) + ' ' + label;
    gives = text(itemInfo(item.id, item.tier)) + '. ' + gives;
  } else if (item.kind === 'protection') {
    label = lootTier(item.tier) + ' ' + label;
    gives = protectionInfo(item.id, item.tier) + '. ' + gives;
  } else if (item.kind === 'grenade') {
    gives = `Any Starfarer can take ${offer.held} down in place of Frags. Choose who at the crew console.`;
  } else if (item.kind === 'utility' && item.id !== 'medkit') {
    const capacity = isDrone(item.id) ? itemFacts(item.id, item.tier)!.stats[0]!.value : undefined;
    gives = `Equip at the crew console in place of Medpatches. Each mission gives the wearer ${packed(item)}${capacity ? ' (' + capacity + ')' : ''}.`;
  } else if (isSupply(item)) {
    const medkit = item.kind === 'utility' || (item.kind === 'reserve' && item.id === 'case');
    gives = (medkit ? 'Medpatch users carry ' : 'Every soldier carries ') + packed(item, offer.held) + ' from now on.';
  } else if (item.kind === 'part' || item.kind === 'skin' || item.kind === 'material') {
    if (item.kind === 'part') label = lootTier(item.tier) + ' ' + label;
    const detail = itemInfo(item.id, item.kind === 'part' ? item.tier : 0);
    gives = text(detail) + ' · ' + full(offer.held ?? 0) + ' → ' + full((offer.held ?? 0) + 1) + ' in vessel storage.';
  }
  if (item.kind === 'skin') gives += ' One tin coats one weapon. Applying it removes the old finish.';
  if (item.kind === 'outfit') gives = 'Permanent unlock. Equip it on Commander ID the next time you play.';
  const purse = money(item);
  const trade = tradeDialog(offer, board);
  const balance = board[currencyOf(item)] - price;
  const missing = item.kind === 'exchange' ? item.amount > (offer.held ?? 0) : balance < 0;
  const blocked =
    offer.owned || offer.remaining === 0 || (board.armoryFull && item.kind === 'weapon') || missing || trade?.blocked;
  const funds =
    balance < 0 ? `Need ${full(-balance)} more ${purse.name}.` : `You’ll have ${full(balance)} ${purse.name} left.`;
  const perks =
    item.kind === 'weapon' &&
    offer.weapon?.perks.map((perk) => text(perk.name) + ' (Lv ' + perk.level + ')').join(' · ');
  const summary = perks ? `<div class="evIssue">Weapon traits · ${perks}</div>` : '';
  return `<dialog class="evConfirm" aria-labelledby="evQuestion">
 <div class="evLabel">${marketNames[id]}</div><h3 id="evQuestion">${trade?.title ?? `Buy ${text(label)}?`}</h3>
 ${summary}<p>${trade?.body ?? `${gives} ${funds}`}</p>
 <div class="evChoices"><button type="button" id="evCancel" autofocus>Cancel</button>
 <button type="button" data-pay="buy"${blocked ? ' disabled' : ''}>${trade?.action ?? `Confirm ${purse.icon} ${full(price)} ${purse.name}`}</button></div></dialog>`;
}
