// The crew console, the field pack and a container share the same cells and inspection.
import type { CargoView } from '../platform/messages.ts';
import { archetypeName, archetypeOf, FOUNDRY_MODELS, type Foundry } from '../../../shared/armory.ts';
import {
  bulkSalvage,
  cargoTier,
  type CargoGrid,
  type CargoSlot,
  footprint,
  isSupplyKind,
  materialLimit,
  occupied,
  salvage,
  transferFit,
} from '../../../shared/cargo.ts';
import { utilities } from '../../../shared/crew/supplies.ts';
import { isGoods, itemInfo, itemName, materials as kinds } from '../../../shared/crew/cargo.ts';
import { type MarketWeapon, marketStats } from '../../../shared/crew/marketWeapon.ts';
import { goodsName, itemFacts } from '../platform/itemFacts.ts';
import { lootIcon, lootTier } from '../platform/loot.ts';
import { cargoIcon, cargoInk, isGraded } from './cargoIcon.ts';
import { type Catalog, picture } from './fieldArmory.ts';
import { fittedArt } from './fittedArt.ts';
import { rarityFrame } from './rarityFrame.ts';
import { idIcon, inspectionTitle, plainText as text } from './starfarerCard.ts';
import { progress, weaponMeters, weaponReference } from './weaponInspection.ts';

export interface Locker {
  readonly key: string;
  readonly name: string;
  readonly grid: CargoGrid;
  readonly fixed?: boolean;
  readonly paper?: CargoView['paper'];
}
export interface CargoPanel {
  readonly lockers: readonly Locker[];
  readonly foundry?: Foundry;
  /** The Materials aboard, for the vessel's storage; none for a pack in the field. */
  readonly materials?: number;
  readonly notice?: string;
  readonly book?: Catalog;
}

export function packCount(grid: CargoGrid) {
  return `${occupied(grid)} / ${grid.width * grid.height} cells`;
}
const facts = (item: CargoSlot) => itemFacts(item.kind === 'repairTool' ? utilities.repairTool : item.kind, item.tier);
export function cargoName({ foundry }: CargoPanel, item: CargoSlot) {
  if (item.kind === 'weapon') return (foundry && FOUNDRY_MODELS[foundry]?.[(item.variant ?? 0) >> 1]) || 'Weapon';
  if (isGoods(item.kind)) return goodsName(item.kind, item.count);
  return facts(item)?.name ?? item.kind;
}
/** The grade written beside a thing's name. A common material has none. */
const gradeName = (item: CargoSlot, after: string) =>
  isGraded(item.kind) || cargoTier(item) ? lootTier(cargoTier(item)) + after : '';
const cadence = ({ weapon, variant = 0 }: CargoSlot) => archetypeName(weapon?.archetype ?? archetypeOf(variant));
const rank = ({ plus }: MarketWeapon) => (plus ? ' +' + plus : '');

function artwork(data: CargoPanel, item: CargoSlot) {
  const { kind, tier } = item;
  if (kind === 'weapon') {
    const { book, foundry } = data;
    const name = cargoName(data, item);
    return book && foundry && picture(book, name, 0) !== 'none'
      ? fittedArt(book, foundry, item.variant ?? 0, item.weapon)
      : `<strong>${text(name)}</strong>`;
  }
  if (isGoods(kind)) return cargoIcon(kind, tier);
  return lootIcon({ kind: kind === 'repairTool' ? 'repair' : kind, tier });
}

export function cells(data: CargoPanel, locker: Locker, index: number) {
  const { grid, fixed } = locker;
  const used = occupied(grid);
  const total = grid.width * grid.height;
  const room = total - used;
  const meter = fixed
    ? ''
    : `<div class="cgCapacity" role="meter" aria-label="Occupied cells" aria-valuemin="0" aria-valuenow="${used}" aria-valuemax="${total}" aria-valuetext="${room} cells free"${room === 0 ? ' data-full' : ''}><i style="width:${(100 * used) / total}%"></i></div>`;
  const items = grid.items
    .map((slot, n) => {
      const { width, height } = footprint(slot, slot.turned);
      const name = text(cargoName(data, slot));
      const caption = slot.kind === 'weapon' && width >= 3 ? `<span>${name}</span>` : '';
      const { weapon } = slot;
      const compact = slot.count >= 1000 ? ' data-compact="' + Math.floor(slot.count / 1000) + 'k"' : '';
      const description = `${gradeName(slot, ' ')}${name}, ${width} by ${height}, quantity ${slot.count}${slot.locked ? ', locked' : ''}${weapon ? `, ${cadence(slot)}, level ${weapon.level}${rank(weapon)}` : ''}`;
      const ready = weapon && weapon.xp >= weapon.perLevel && weapon.level < weapon.cap;
      return `<button type="button" class="cgSlot" data-kind="${slot.kind}" data-n="${n}"${ready ? ' data-ready' : ''} aria-label="Inspect ${description}" title="${description}" aria-pressed="false"
      style="--grade:${cargoInk(slot.kind, slot.tier)};grid-column:${slot.x + 1}/span ${width};grid-row:${slot.y + 1}/span ${height}">
      ${slot.kind === 'weapon' ? rarityFrame(slot.tier) : ''}<i class="cgArt"${slot.turned && width < height ? ' data-turn' : ''}>${artwork(data, slot)}</i>${caption}
      ${slot.count > 1 ? `<b${compact}>${slot.count}</b>` : ''}${slot.locked ? '<i class="cgLock" aria-hidden="true"></i>' : ''}</button>`;
    })
    .join('');
  const paper = locker.paper
    ? `<p class="cgPaper"><strong>${text(locker.paper[0])}</strong>${text(locker.paper[1])}</p>`
    : '';
  return `<div class="cgBay"${fixed ? ' data-fixed' : ''}><div class="cgRail"><strong>${text(locker.name)}</strong><small>${fixed ? 'Primary' : packCount(grid)}</small></div>${meter}
  <div class="cgScroll">${paper}<div class="cgGrid"${!grid.items.length ? ' data-empty' : ''} data-grid="${index}" role="group" aria-label="${text(locker.name)}" style="--cols:${grid.width};--rows:${grid.height}">${items}</div></div></div>`;
}

/** What is on a gun: each part in its grade's colour, then its finish. */
function fittings({ attachments, skin }: MarketWeapon) {
  const fitted = Object.values(attachments ?? {}).map(
    ({ item, tier }) => `<span style="color:${cargoInk(item, tier)}">${lootTier(tier)} ${itemName(item)}</span>`,
  );
  if (skin) fitted.push(`<span style="color:${cargoInk(skin, 0)}">${itemName(skin)} finish</span>`);
  return fitted.length ? `<p>${fitted.join(' · ')}</p>` : '';
}
function weaponInfo(slot: CargoSlot, data: CargoPanel) {
  const gun = slot.weapon;
  const base = data.book?.types[slot.variant ?? 0];
  const stats = base && marketStats(base, gun);
  const crimson = data.foundry === 'Crimson';
  const readings =
    stats && data.book
      ? `<div class="cgStats">${weaponMeters(stats, weaponReference(data.book.types), crimson ? 'Vent' : 'Reload')}
    <div class="cgAmmo"><small>${crimson ? 'Heat limit' : 'Magazine'} <b>${stats.mag}</b></small><small>Capacity <b>${stats.capacity}</b></small></div></div>`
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
  ${next}${readings}${perks || '<p>No rolled perks</p>'}`;
}

export function inspectCargo(data: CargoPanel, from: Locker, slot: CargoSlot, confirm = false) {
  const { width, height } = footprint(slot, slot.turned);
  const action = (key: string, label: string, disabled = false) =>
    `<button type="button" data-do="${key}"${disabled ? ' disabled' : ''}>${label}</button>`;
  const { kind, locked } = slot;
  const destination = !from.fixed && data.lockers.find((bay) => bay !== from && !bay.fixed);
  const transfer = destination && transferFit(destination.grid, slot, destination.key);
  const limit = materialLimit(slot);
  const stack = limit ? (from.key === 'vessel' ? 'Pack limit ' + limit : 'Stack ' + slot.count + ' / ' + limit) : '';
  const name = cargoName(data, slot);
  const gains = salvage(slot);
  const materials = gains
    .flatMap((count, n) => (count ? [count + ' ' + goodsName(kinds[n]!, count)] : []))
    .join(', ')
    .replace(/, ([^,]+)$/, ' and $1');
  const them = gains.reduce((sum, count) => sum + count, 0) === 1 ? 'it' : 'them';
  const breaks = !from.fixed && materials;
  const inField = data.materials === undefined;
  const bulk = inField && bulkSalvage(slot);
  const leavingLocked = locked && destination && destination.key === 'source';
  const source = from.key === 'source';
  const { attachments = {}, skin } = slot.weapon ?? {};
  const parts = Object.keys(attachments).length > 0;
  // A gun's parts are not broken down with it, and its finish is.
  const terms =
    (skin ? 'Its finish is lost. ' : '') +
    (inField
      ? `${source ? `Collect ${them} here and extract` : `Extract with ${them}`} to keep ${them}${parts ? ' and its parts' : ''}.`
      : (parts ? 'Its parts go back to storage. ' : '') + 'This is permanent.');
  const details = facts(slot);
  const stats =
    details?.stats
      .slice(0, kind === 'medkit' ? 1 : 3)
      .map((row) => `<div class="cgRail"><small>${text(row.label)}</small><b>${text(row.value)}</b></div>`)
      .join('') ?? '';
  const info =
    kind === 'weapon'
      ? weaponInfo(slot, data)
      : isSupplyKind(kind)
        ? `<p>${text(details?.summary ?? '')}</p>${stats}<p>${kind === 'repairTool' ? 'Equip a Repair Tool at the crew console.' : 'Used after issued supplies run out. Lock to reserve this stack.'}</p>`
        : `<p>${isGoods(kind) ? itemInfo(kind, slot.tier) : text(details?.summary ?? '')}</p><p>${
            inField
              ? 'Extract with this stack to bank it.'
              : isGoods(kind) && from.key !== 'vessel'
                ? 'Stow it aboard before the workshop or a shop can use it.'
                : ''
          }</p>`;
  const buttons = confirm
    ? `<p>Dismantle ${text(name)}${slot.count > 1 ? ' × ' + slot.count : ''} for ${materials}? ${terms}</p>
   ${action('cancel', 'Keep item')}${action('confirm', 'Dismantle')}`
    : (destination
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
        ? `<p>Breaks down to ${materials}</p>${action('dismantle', bulk ? 'Dismantle aboard' : 'Dismantle', bulk || !!locked)}`
        : '') +
      action('lock', locked ? 'Unlock' : 'Lock');
  const guidance =
    inField && source
      ? 'At source · Move to your pack'
      : inField
        ? 'In pack · Extract to keep'
        : from.fixed
          ? 'Equipped · Primary'
          : from.key === 'vessel'
            ? 'Stored aboard'
            : 'Packed · At risk on deployment';
  const ink = cargoInk(kind, slot.tier);
  return `<div class="cgReading"><div class="cgLocation">${guidance}</div><div class="cgPhoto" data-kind="${kind}" style="--grade:${ink}">${artwork(data, slot)}</div>
    <small style="color:${ink}">${gradeName(slot, ' · ')}${width} × ${height}${stack ? ` <span style="white-space:nowrap">· ${stack}</span>` : ''}${locked ? ' · Locked' : ''}</small>
    <h3>${text(name)}${slot.count > 1 ? ' × ' + slot.count : ''}</h3>
    ${kind === 'weapon' ? `<small>${text([data.foundry, cadence(slot)].filter(Boolean).join(' · '))}</small>` : ''}
    ${info}${locked ? '<p class="cgLockNote">Locks prevent spending, dropping and dismantling. Gear in a lost pack is still lost.</p>' : ''}</div><div class="cgActions">${buttons}</div>`;
}

export function cargoDialog(aboard: boolean) {
  return `<dialog id="cgCard" aria-labelledby="cgTitle">
    ${inspectionTitle('cg', aboard ? 'Vessel storage' : 'Field inventory', idIcon)}
    <div class="cgBody"></div>
    <div class="cgBar"><span role="status"></span><b></b></div></dialog>`;
}
