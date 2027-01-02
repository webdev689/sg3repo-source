// The crew console, the field pack and a container share the same cells and inspection.
import { weaponLabel } from '../../../shared/crew/weaponNames.ts';
import { archetypeName, archetypeOf, type Foundry } from '../../../shared/armory.ts';
import {
  bulkSalvage,
  cargoTier,
  type CargoGrid,
  type CargoSlot,
  footprint,
  isSupplyKind,
  materialLimit,
  splitBlocked,
  stackLimit,
  occupied,
  salvage,
  transferFit,
} from '../../../shared/cargo.ts';
import { moveAndStack } from '../../../shared/stackMove.ts';
import { fieldValue } from '../../../shared/fieldCargo.ts';
import { isCurrency } from '../../../shared/loot.ts';
import { full, pawnQuote, stackBadge } from './quantity.ts';
import { artwork, cargoName, facts } from './cargoArt.ts';
import { capacityOf, fitButtons, gearLevel, paired, plateDetails, type Loadout } from './cargoLoadout.ts';
import { isProtection, protectionSlot, type ProtectionSlot } from '../../../shared/crew/protection.ts';
import { isMelee } from '../../../shared/crew/melee.ts';
import { meleeReadings, meleeComparison } from './meleeView.ts';
import type { WeaponSlot } from '../../../shared/crew/gearDesk.ts';
export { cargoName };
import {
  isGoods,
  isPart,
  isReward,
  isScrap,
  isSkin,
  itemInfo,
  itemName,
  materials as kinds,
  resale,
} from '../../../shared/crew/cargo.ts';
import { type MarketWeapon, marketStats } from '../../../shared/crew/marketWeapon.ts';
import { goodsName } from '../platform/itemFacts.ts';
import { currencies, lootColor, lootIcon, lootName, lootTier } from '../platform/loot.ts';
import { cargoInk, isGraded } from './cargoIcon.ts';
import { type Catalog } from './fieldArmory.ts';
import { rarityFrame } from './rarityFrame.ts';
import { idIcon, inspectionTitle, plainText as text } from './starfarerCard.ts';
import { progress, weaponMeters, weaponReference } from './weaponInspection.ts';

export interface Locker {
  readonly key: string;
  readonly name: string;
  readonly grid: CargoGrid;
  readonly fixed?: boolean;
  readonly position?: WeaponSlot;
  readonly protection?: ProtectionSlot;
  readonly melee?: boolean;
}
export interface CargoPanel {
  readonly lockers: readonly Locker[];
  readonly kit?: Loadout;
  readonly foundry?: Foundry;
  /** The Materials aboard, for the vessel's storage; none for a pack in the field. */
  readonly materials?: number;
  readonly gearUsed?: number;
  readonly canTake?: boolean;
  readonly controls?: string;
  readonly notice?: string;
  readonly training?: boolean;
  readonly book?: Catalog;
}

export function cargoHint(data: CargoPanel) {
  if (data.notice) return data.notice;
  if (data.training) return 'Your pack and wallet stay unchanged in training.';
  if (data.materials === undefined) {
    const source = data.lockers.find((bay) => bay.key === 'source');
    if (!source) return 'Find Alloy in the Codex. Mine silver-veined rocks and pack the ore.';
    if (!source.grid.items.length) return 'Source empty. Check your pack before leaving.';
    if (data.canTake === false) return 'No room. Make space in your pack first.';
    return data.controls ?? 'Select a find and choose To pack, or use Take what fits.';
  }
  return data.kit
    ? 'Drag or select gear to equip. Worn and packed gear is at risk.'
    : 'Loaned gear is fixed. Packed gear is at risk.';
}

export function packCount(grid: CargoGrid) {
  return `${occupied(grid)} / ${grid.width * grid.height} cells`;
}
/** The grade written beside a thing's name. A common material has none. */
const gradeName = (item: CargoSlot, after: string) =>
  isGraded(item.kind) || cargoTier(item) ? lootTier(cargoTier(item)) + after : '';
const cadence = ({ weapon, variant = 0 }: CargoSlot) => archetypeName(weapon?.archetype ?? archetypeOf(variant));
const rank = ({ plus }: MarketWeapon) => (plus ? ' +' + plus : '');

/** The two grids have separate totals. Neither is a bank balance or a squad payout. */
function currencyRows(locker: Locker) {
  const held = fieldValue(locker.grid.items);
  const source = locker.key === 'source';
  const rows = currencies.map((kind) => {
    const item = { kind, tier: 0 };
    const label = lootName(item);
    const value = full(held[kind]);
    return `<div style="--ink:${lootColor(item)}" title="${label} · ${value}"><dt>${lootIcon(item)}<span>${label}</span></dt><dd>${value}</dd></div>`;
  });
  return `<dl class="cgMoney" data-funds="${source ? 'source' : 'pack'}" aria-label="${source ? 'Currency at source' : 'Currency in pack'}">${rows.join('')}</dl>`;
}

export function cells(data: CargoPanel, locker: Locker, index: number, mini = false) {
  if (locker.fixed) return '';
  const { grid } = locker;
  const used = occupied(grid);
  const total = grid.width * grid.height;
  const room = total - used;
  const meter = `<div class="cgCapacity" role="meter" aria-label="Occupied cells" aria-valuemin="0" aria-valuenow="${used}" aria-valuemax="${total}" aria-valuetext="${room} ${room === 1 ? 'cell' : 'cells'} free"${room === 0 ? ' data-full' : ''}><i style="width:${(100 * used) / total}%"></i></div>`;
  const shortcut = !mini && data.lockers.filter((bay) => !bay.fixed).length > 1;
  const items = grid.items
    .map((slot, n) => {
      const { width, height } = footprint(slot, slot.turned);
      const name = text(cargoName(data, slot));
      const caption =
        slot.kind === 'weapon' && width >= 3 ? `<span>${name}</span>` : slot.plus ? `<span>+${slot.plus}</span>` : '';
      const { weapon } = slot;
      const description = `${gradeName(slot, ' ')}${text(weaponLabel(cargoName(data, slot), weapon))}, ${width} by ${height}, quantity ${full(slot.count)}${slot.locked ? ', locked' : ''}${weapon ? `, ${cadence(slot)}, level ${weapon.level}${rank(weapon)}` : ''}`;
      const ready = weapon && weapon.xp >= weapon.perLevel && weapon.level < weapon.cap;
      return `<button type="button" class="cgSlot" data-kind="${slot.kind}" data-n="${n}"${ready ? ' data-ready' : ''} aria-label="Inspect ${description}" title="${description}${shortcut ? ' · Shift + click or Shift + Enter to transfer' : ''}"${shortcut ? ' aria-keyshortcuts="Shift+Enter"' : ''} aria-pressed="false"
      style="--grade:${cargoInk(slot.kind, slot.tier)};grid-column:${slot.x + 1}/span ${width};grid-row:${slot.y + 1}/span ${height}">
      ${slot.kind === 'weapon' || isMelee(slot.kind) ? rarityFrame(slot.tier) : ''}<i class="cgArt"${slot.turned && width < height ? ' data-turn' : ''}>${artwork(data, slot)}</i>${caption}
      ${stackBadge(slot.count)}${slot.locked ? '<i class="cgLock" aria-hidden="true"></i>' : ''}</button>`;
    })
    .join('');
  const money = !mini && data.materials === undefined ? currencyRows(locker) : '';
  const count = packCount(grid);
  return `<div class="cgBay"><div class="cgRail"><strong title="${text(locker.name)}">${text(locker.name)}</strong><small data-used="${used}/${total}">${count}</small></div>${meter}
  <div class="cgScroll"><div class="cgGrid"${!grid.items.length ? ' data-empty' : ''} data-grid="${index}" role="group" aria-label="${text(locker.name)}" style="--cols:${grid.width};--rows:${grid.height}">${items}</div></div>${money}</div>`;
}

/** What is on a gun: each part in its grade's colour, then its finish. */
function fittings({ attachments, skin }: MarketWeapon) {
  const fitted = Object.values(attachments ?? {}).map(
    ({ item, tier }) => `<span style="color:${cargoInk(item, tier)}">${lootTier(tier)} ${itemName(item)}</span>`,
  );
  if (skin) fitted.push(`<span style="color:${cargoInk(skin, 0)}">${itemName(skin)} finish</span>`);
  return fitted.length ? `<p>${fitted.join(' · ')}</p>` : '';
}
function weaponInfo(slot: CargoSlot, data: CargoPanel, equipped: boolean) {
  const gun = slot.weapon;
  const base = data.book?.types[slot.variant ?? 0];
  const stats = base && marketStats(base, gun);
  const crimson = data.foundry === 'Crimson';
  const capacity = stats && capacityOf(stats, crimson, equipped && paired(data));
  const readings =
    stats && data.book
      ? `<div class="cgStats">${weaponMeters(stats, weaponReference(data.book.types), crimson ? 'Vent' : 'Reload')}
    <div class="cgAmmo"><small>${crimson ? 'Heat limit' : 'Magazine'} <b>${stats.mag}</b></small><small>Capacity <b>${capacity}</b></small></div></div>`
      : '';
  if (!gun) return readings + '<p>Weapon history unavailable.</p>';
  const cap = gun.level >= gun.cap;
  const earned = cap ? 'Max level' : `${gun.xp} / ${gun.perLevel} XP`;
  const perks = gun.perks
    .map(
      (perk) =>
        `<details${perk.active ? ' open' : ''}><summary>${perk.active ? 'Active' : 'Level ' + perk.level} · ${text(perk.name)}</summary><p>${text(perk.text)}</p></details>`,
    )
    .join('');
  const unlock = gun.perks.find((perk) => !perk.active && perk.level === gun.level + 1);
  const next = unlock ? `<p class="cgUnlock">Next level unlocks ${text(unlock.name)}</p>` : '';
  const verb =
    gun.xp < gun.perLevel
      ? `${gun.perLevel - gun.xp} XP remaining`
      : data.materials === undefined
        ? 'Upgrade aboard'
        : 'Upgrade ready in the workshop';
  return `${fittings(gun)}<div class="cgRail"><b>Level ${gun.level} / ${gun.cap}${rank(gun)}</b><small>${earned}</small></div>
  ${progress('Weapon XP', cap ? gun.perLevel : gun.xp, gun.perLevel, earned)}
  ${cap ? '' : `<p>${verb}</p>`}
  ${next}${readings}${perks || '<p>No perks</p>'}`;
}

/** Preview the desk's quick transfer, including multi-stack fills and bulk splits. */
export function cargoTransfer(data: CargoPanel, from: Locker, slot: CargoSlot) {
  const destination = !from.fixed && data.lockers.find((bay) => bay !== from && !bay.fixed);
  if (!destination || (slot.locked && destination.key === 'source')) return;
  const to = destination.key;
  const target = transferFit(destination.grid, slot, to);
  if (!target) return;
  const { x, y, turned } = target;
  const move = { item: slot.id, from: from.key, to, x, y, turned: !!turned };
  const result = moveAndStack({ [from.key]: from.grid, [to]: destination.grid }, move, undefined, data.gearUsed);
  if (!result) return;
  const left = result[from.key]!.items.find(({ id }) => id === slot.id)?.count ?? 0;
  return { move, destination, result, left };
}

/** The projected total counts the selected kind and grade, including units on locked stacks.
 * It must match the total the destination will show on the next authoritative refresh. */
function previewTotal(slot: CargoSlot, plan: NonNullable<ReturnType<typeof cargoTransfer>>) {
  const { destination, result, left } = plan;
  const label =
    destination.key === 'source'
      ? 'New source total'
      : destination.key === 'vessel'
        ? 'New vessel total'
        : 'New pack total';
  const total = result[destination.key]!.items.reduce(
    (sum, item) => (item.kind === slot.kind && item.tier === slot.tier ? sum + item.count : sum),
    0,
  );
  const remaining =
    destination.key === 'pack'
      ? 'Left at source'
      : destination.key === 'source' || destination.key === 'vessel'
        ? 'Left in pack'
        : 'Left aboard';
  const partial = left
    ? `<div class="cgRail" id="cgSplit"><small>Moves now</small><b>${full(slot.count - left)} of ${full(slot.count)}</b></div><div class="cgRail"><small>${remaining}</small><b>${full(left)}</b></div>`
    : '';
  return `<div class="cgPlan">${partial}<div class="cgRail" id="cgAfter"><small>${label}</small><b>${full(total)}</b></div></div>`;
}

function categoryOf(slot: CargoSlot, supply?: string) {
  const { kind } = slot;
  if (isCurrency(kind)) return 'Currency';
  if (kind === 'weapon') return '';
  if (isMelee(kind)) return 'Melee';
  if (isSupplyKind(kind)) return supply;
  if (isProtection(kind)) return protectionSlot(kind) === 'armor' ? 'Armor' : 'Headgear';
  if (isReward(kind)) return 'Faction reward';
  if (isPart(kind)) return 'Attachment';
  if (isSkin(kind)) return 'Finish';
  if (isScrap(kind)) return 'Scrap';
  return materialLimit(slot) ? 'Material' : 'Trade goods';
}

export function inspectCargo(
  data: CargoPanel,
  from: Locker,
  slot: CargoSlot,
  confirm = false,
  transfer: ReturnType<typeof cargoTransfer> | null = cargoTransfer(data, from, slot),
) {
  const { width, height } = footprint(slot, slot.turned);
  const { kind, locked } = slot;
  const destination = !from.fixed && !isReward(kind) && data.lockers.find((bay) => bay !== from && !bay.fixed);
  const gear = kind === 'weapon' || isProtection(kind) || isMelee(kind);
  const limit = gear || isCurrency(kind) ? undefined : stackLimit(slot);
  const stack = isReward(kind)
    ? 'Vessel only'
    : !limit
      ? ''
      : from.key === 'vessel'
        ? 'Pack limit ' + limit
        : limit === 1
          ? 'No stacking'
          : 'Stack ' + slot.count + ' / ' + limit;
  const name = weaponLabel(cargoName(data, slot), slot.weapon);
  const gains = salvage(slot);
  const materials = gains
    .flatMap((count, n) => (count ? [full(count) + ' ' + goodsName(kinds[n]!, count)] : []))
    .join(', ')
    .replace(/, ([^,]+)$/, ' and $1');
  const them = gains.reduce((sum, count) => sum + count, 0) === 1 ? 'it' : 'them';
  const breaks = !from.fixed && materials;
  const inField = data.materials === undefined;
  const bulk = inField && bulkSalvage(slot);
  const leavingLocked = locked && destination && destination.key === 'source';
  const source = from.key === 'source';
  const split = !confirm && transfer && transfer.left > 0;
  const plan =
    confirm || !destination || leavingLocked
      ? ''
      : !transfer
        ? splitBlocked(slot, destination.key, data.gearUsed)
          ? '<p class="cgNoSpace">Gear full. Merge stacks or sell a spare item before splitting this stack.</p>'
          : '<p class="cgNoSpace">No space for this item. Move another item first.</p>'
        : gear
          ? ''
          : previewTotal(slot, transfer);
  const { attachments = {}, skin } = slot.weapon ?? {};
  const parts = Object.keys(attachments).length > 0;
  // A gun's parts are not broken down with it, and its finish is.
  const terms = data.training
    ? 'This only affects this training run.'
    : (skin ? 'Its finish is lost. ' : '') +
      (inField
        ? `${source ? `Collect ${them} here and extract` : `Extract with ${them}`} to keep ${them}${parts ? ' and its parts' : ''}.`
        : (parts ? 'Its parts go back to storage. ' : '') + 'This is permanent.');
  const details = facts(slot);
  const stats =
    details?.stats
      .slice(0, kind === 'medkit' ? 1 : 3)
      .map((row) => `<div class="cgRail"><small>${text(row.label)}</small><b>${text(row.value)}</b></div>`)
      .join('') ?? '';
  const quote = isGoods(kind) && resale(kind);
  const destinationText = data.training
    ? 'Training finds stay here.'
    : isCurrency(kind)
      ? (source ? 'Move it to your pack first. ' : '') +
        (kind === 'credits'
          ? 'Extract to add Credits to your wallet.'
          : 'If anyone extracts, the squad shares the packed amount.')
      : inField
        ? 'Extract with this stack to store it aboard.'
        : from.key !== 'vessel' && !isScrap(kind)
          ? quote
            ? 'Stow aboard to sell at a faction desk.'
            : 'Stow aboard to use this item at a shop or workshop.'
          : '';
  const info = isMelee(kind)
    ? `<small>Serial ${text(slot.id)}</small>${meleeReadings(kind, slot.tier, slot.plus)}${meleeComparison(data, kind, slot.tier, slot.plus)}${gearLevel(data, slot)}`
    : isProtection(kind)
      ? plateDetails(data, from, slot)
      : isReward(kind)
        ? `<p>${itemInfo(kind)}</p><p>Choose Rewards at ${kind === 'badge' ? 'any faction desk' : 'the issuing faction desk'} in Sol Court.</p>`
        : kind === 'weapon'
          ? weaponInfo(slot, data, !!from.fixed)
          : isSupplyKind(kind)
            ? `<p>${text(details?.summary ?? '')}</p>${stats}<p>${kind === 'repairTool' ? (data.kit ? 'Issuing a tool leaves this spare in storage.' : 'Equip a Repair Tool at the crew console.') : 'Used after issued supplies run out.'}</p>`
            : isCurrency(kind) && details
              ? `<p>${destinationText}</p><details class="cgUses"><summary>${text(details.purpose)}</summary><p>${text(details.summary)}</p></details>`
              : `<p>${isGoods(kind) ? itemInfo(kind, slot.tier, slot.plus) : text(details?.summary ?? '')}</p>${quote ? '<p>' + pawnQuote(quote, slot.count) + '</p>' : ''}${destinationText ? '<p>' + destinationText + '</p>' : ''}`;
  const spare = isPart(kind) && slot.count > 1;
  const dismantle = spare ? 'Dismantle one' : 'Dismantle';
  const cost = spare
    ? `one ${text(name)}`
    : isCurrency(kind) && slot.count > 1
      ? `all ${full(slot.count)} ${text(name)}`
      : text(name) + (slot.count > 1 ? ' × ' + full(slot.count) : '');
  const action = (key: string, label: string, disabled = false) =>
    `<button type="button" data-do="${key}"${key === 'transfer' && split ? ' aria-describedby="cgSplit"' : ''}${disabled ? ' disabled' : ''}>${label}</button>`;
  const buttons = confirm
    ? `<p>Dismantle ${cost} for ${materials}? ${terms}</p>
   ${action('cancel', 'Keep item')}${action('confirm', dismantle)}`
    : fitButtons(data, from, slot) +
      (destination
        ? action(
            'transfer',
            leavingLocked
              ? 'Unlock to return'
              : transfer
                ? destination.key === 'vessel'
                  ? 'Stow aboard'
                  : destination.key === 'source'
                    ? 'Put back'
                    : 'To pack'
                : 'No room',
            !transfer || !!leavingLocked,
          )
        : '') +
      (!from.fixed && width !== height ? action('rotate', 'Rotate') : '') +
      // Dismantle stands where Keep item will, so a second tap on it breaks nothing down.
      (breaks
        ? `<p>Breaks down to ${materials}</p>${action('dismantle', bulk ? 'Dismantle aboard' : dismantle, bulk || !!locked)}`
        : '') +
      action('lock', locked ? 'Unlock' : 'Lock');
  const guidance =
    inField && source
      ? 'At source · Not packed'
      : data.training
        ? 'In pack · Training only'
        : inField
          ? kind === 'alloy' || kind === 'shards'
            ? 'In pack · Shared haul'
            : 'In pack · Extract to keep'
          : from.fixed
            ? from.protection || from.melee
              ? 'Equipped · ' + from.name
              : from.position === 'secondary'
                ? 'Equipped · Secondary'
                : 'Equipped · Primary'
            : from.key === 'vessel'
              ? 'Stored aboard'
              : 'Packed · Lost if you do not extract';
  const ink = cargoInk(kind, slot.tier);
  const category = categoryOf(slot, details?.category);
  const lockAdvice = data.training
    ? 'Unlock before putting this item back or dismantling it.'
    : isMelee(kind) && inField
      ? 'Unlock to put this blade back. Extract to keep it.'
      : inField
        ? 'Locks prevent spending, dropping and dismantling. Locked gear can still be lost on a mission.'
        : isProtection(kind) || isMelee(kind)
          ? 'Unlock to upgrade or sell. A lock cannot prevent loss in the field.'
          : isReward(kind)
            ? 'Unlock this reward to use it.'
            : 'Unlock to spend or dismantle this item.';
  return `<div class="cgReading"><div class="cgLocation">${guidance}</div><div class="cgPhoto" data-kind="${kind}" style="--grade:${ink}">${artwork(data, slot)}${category ? `<span aria-hidden="true">${text(category)}</span>` : ''}</div>
    <small style="color:${ink}">${gradeName(slot, ' · ')}${from.fixed ? 'Equipped' : width + ' × ' + height}${stack ? ` <span style="white-space:nowrap">· ${stack}</span>` : ''}${locked ? ' · Locked' : ''}</small>
    <h3>${text(name)}${slot.count > 1 ? '<b> × ' + full(slot.count) + '</b>' : ''}</h3>
    ${transfer ? '' : plan}${kind === 'weapon' ? `<small>${text([data.foundry, cadence(slot)].filter(Boolean).join(' · '))}</small>` : ''}
    ${transfer ? plan : ''}${info}${locked ? `<p class="cgLockNote">${lockAdvice}</p>` : ''}</div><div class="cgActions"${confirm ? ' data-confirm' : ''}>${buttons}</div>`;
}

export function cargoDialog(aboard: boolean) {
  return `<dialog id="cgCard" aria-labelledby="cgTitle">
    ${inspectionTitle('cg', aboard ? 'Vessel storage' : 'Field inventory', idIcon)}
    <div class="cgBody"></div>
    <div class="cgBar"><span role="status"></span><b></b></div></dialog>`;
}
