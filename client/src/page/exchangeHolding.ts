// A visible vessel slot is always selectable, including items the envoy cannot buy.
// Its detail sheet uses the same name, art, stats and fitted serial as the crew console.
import { weaponLabel } from '../../../shared/crew/weaponNames.ts';
import type { CargoSlot } from '../../../shared/cargo.ts';
import { isGoods, isReward, isSkin, itemInfo } from '../../../shared/crew/cargo.ts';
import { crateKey } from '../../../shared/crew/factionDesk.ts';
import type { MarketBoard } from '../../../shared/crew/marketDesk.ts';
import type { Foundry } from '../../../shared/armory.ts';
import { lootTier } from '../platform/loot.ts';
import { artwork, cargoName, facts } from './cargoArt.ts';
import { isGraded } from './cargoIcon.ts';
import type { Catalog } from './fieldArmory.ts';
import { inspector } from './marketPanel.ts';
import { full } from './quantity.ts';
import { rarityFrame } from './rarityFrame.ts';
import { inspectionTitle, plainText as text } from './starfarerCard.ts';
import { isMelee } from '../../../shared/crew/melee.ts';
import { meleeReadings } from './meleeView.ts';
import { mark } from './weaponInspection.ts';

function guidance(id: Foundry, slot: CargoSlot, needed?: Foundry) {
  const { kind } = slot;
  if (slot.locked) return 'Unlock this item in vessel storage at the crew console first.';
  if (needed)
    return needed === id ? 'Turn this item in under Daily requests.' : 'Take this item to the ' + needed + ' envoy.';
  if (isReward(kind))
    return kind === 'badge' || kind === crateKey(id)
      ? 'Use this item in Rewards.'
      : 'Visit the issuing faction’s envoy to open this crate.';
  if (kind === 'weapon') return 'Standard issue stays with the crew.';
  if (isSkin(kind)) return 'Apply this finish at the crew console.';
  return 'The envoy does not buy this item.';
}

export function heldItem(id: Foundry, board: MarketBoard, slot: CargoSlot, book?: Catalog) {
  const { kind, count, tier, weapon, variant, locked } = slot;
  const { pledge } = board;
  const data = { lockers: [], ...(book && { book }), ...(pledge && { foundry: pledge }) };
  const name = cargoName(data, slot);
  const needed = isGoods(kind) ? board.needed?.[kind] : undefined;
  const grade = isGraded(kind) ? lootTier(tier) + ' · ' : '';
  const about = isGoods(kind) ? itemInfo(kind, tier, slot.plus) : (facts(slot)?.summary ?? '');
  const help = guidance(id, slot, needed);
  const status = locked ? 'Locked' : needed ? 'Requested' : 'Not for sale';
  const image = artwork(data, slot);
  const bay = `<div class="mkBay" data-kind="${kind}">${kind === 'weapon' ? image : '<div class="mkCargo">' + image + '</div>'}${rarityFrame(isGraded(kind) ? tier : undefined)}</div>`;
  const serial = isGraded(kind) ? `<p>Serial ${text(slot.id)}</p>` : '';
  const factsOf = isMelee(kind) ? meleeReadings(kind, tier, slot.plus) : '<p>' + text(about) + '</p>';
  const terms = `${serial}${factsOf}<p class="fxWarning">${text(help)}</p>`;
  const gun =
    weapon && pledge && variant !== undefined && book
      ? inspector({ item: { kind: 'weapon', id: pledge, variant, name }, weapon, price: 0, owned: 1 }, book)
      : '';
  const prefix = gun ? 'sfGun' : 'sf';
  const sheet =
    gun ||
    `<dialog id="sfCard" class="mkInspect" aria-labelledby="sfTitle">${inspectionTitle('sf', text(weaponLabel(name, weapon)), mark('focus'))}<div class="mkSplit"><div>${bay}</div><section><h3>${grade}${status} · ×${full(count)}</h3>${terms}</section></div></dialog>`;
  const link = locked
    ? ''
    : needed === id
      ? '<button type="button" data-visit="requests">Daily requests</button>'
      : kind === 'badge' || kind === crateKey(id)
        ? '<button type="button" data-visit="rewards">Rewards</button>'
        : '';
  return `<section class="fxFocus"><div class="fxRail"><h2>On board</h2><small>${status}</small></div>
  <div class="fxRead"><div class="mkProduct">${bay}<div class="mkLine"><div><small>${grade}×${full(count)}</small>
  <h3>${text(weaponLabel(name, weapon))}</h3></div></div></div>${terms}</div>
  <div class="evActions"><button type="button" id="sfOpen" aria-haspopup="dialog" aria-controls="${prefix}Card">${mark('focus')} Inspect</button>${link}</div></section>${sheet}`;
}
