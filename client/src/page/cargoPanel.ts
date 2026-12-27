// The crew console, the field pack and a container share the same cells and inspection.
import { FOUNDRY_MODELS, type Foundry } from '../../../shared/armory.ts';
import {
  bulkSalvage,
  cargoTier,
  type CargoGrid,
  type CargoSlot,
  materialLimit,
  transferFit,
  footprint,
  occupied,
  salvage,
} from '../../../shared/cargo.ts';
import { isGoods, itemInfo, itemName, materials as kinds } from '../../../shared/crew/cargo.ts';
import { marketStats } from '../../../shared/crew/marketWeapon.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { lootIcon, lootTier } from '../platform/loot.ts';
import { cargoIcon } from './cargoIcon.ts';
import type { Catalog } from './fieldArmory.ts';
import { fittedArt } from './fittedArt.ts';
import { gradeInk, rarityFrame } from './rarityFrame.ts';
import { idIcon, inspectionTitle, plainText as text } from './starfarerCard.ts';
import { progress, weaponMeters, weaponReference } from './weaponInspection.ts';

export interface Locker {
  readonly key: string;
  readonly name: string;
  readonly grid: CargoGrid;
  readonly fixed?: boolean;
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
const facts = (item: CargoSlot) =>
  itemFacts(item.kind === 'frag' ? 'Frag' : item.kind === 'repairTool' ? 'Repair Tool' : item.kind, item.tier);
export function cargoName({ foundry }: CargoPanel, item: CargoSlot) {
  if (item.kind === 'weapon') return (foundry && FOUNDRY_MODELS[foundry]?.[(item.variant ?? 0) >> 1]) || 'Weapon';
  if (isGoods(item.kind)) return itemName(item.kind);
  return facts(item)?.name ?? item.kind;
}

function artwork(data: CargoPanel, item: CargoSlot) {
  const { kind, tier } = item;
  if (kind === 'weapon') {
    const fallback = `<strong>${text(cargoName(data, item))}</strong>`;
    if (!data.book || !data.foundry || item.variant === undefined) return fallback;
    return fittedArt(data.book, data.foundry, item.variant, item.weapon, fallback);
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
      const grade = cargoTier(slot);
      const compact = slot.count >= 1000 ? ' data-compact="' + Math.floor(slot.count / 1000) + 'k"' : '';
      const description = `${lootTier(grade)} ${name}, ${width} by ${height}, quantity ${slot.count}${slot.locked ? ', locked' : ''}${slot.weapon ? ', level ' + slot.weapon.level : ''}`;
      const ready = slot.weapon && slot.weapon.xp >= slot.weapon.perLevel && slot.weapon.level < slot.weapon.cap;
      return `<button type="button" class="cgSlot" data-kind="${slot.kind}" data-n="${n}"${ready ? ' data-ready' : ''} aria-label="Inspect ${description}" title="${description}" aria-pressed="false"
      style="--grade:${gradeInk[grade]};grid-column:${slot.x + 1}/span ${width};grid-row:${slot.y + 1}/span ${height}">
      ${slot.kind === 'weapon' ? rarityFrame(slot.tier) : ''}<i class="cgArt"${slot.turned && width < height ? ' data-turn' : ''}>${artwork(data, slot)}</i>${caption}
      ${slot.count > 1 ? `<b${compact}>${slot.count}</b>` : ''}${slot.locked ? '<i class="cgLock" aria-hidden="true"></i>' : ''}</button>`;
    })
    .join('');
  return `<div class="cgBay"${fixed ? ' data-fixed' : ''}><div class="cgRail"><strong>${text(locker.name)}</strong><small>${fixed ? 'Primary' : packCount(grid)}</small></div>${meter}
  <div class="cgScroll"><div class="cgGrid"${!grid.items.length ? ' data-empty' : ''} data-grid="${index}" role="group" aria-label="${text(locker.name)}" style="--cols:${grid.width};--rows:${grid.height}">${items}</div></div></div>`;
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
  return `<div class="cgRail"><b>Level ${gun.level} / ${gun.cap}</b><small>${earned}</small></div>
  ${progress('Weapon XP', cap ? gun.perLevel : gun.xp, gun.perLevel, earned)}
  ${cap ? '' : `<p>${verb}</p>`}
  ${next}${readings}${perks || '<p>No rolled perks</p>'}`;
}
const uses = {
  credits: 'Spend at Sol Court or claim weapon mastery aboard.',
  alloy: 'Upgrade vessel modules and ordnance.',
  shards: 'Trade at the Tailor for outfits and banner glyphs.',
};

export function inspectCargo(data: CargoPanel, from: Locker, slot: CargoSlot, confirm = false) {
  const { width, height } = footprint(slot, slot.turned);
  const action = (key: string, label: string, disabled = false) =>
    `<button type="button" data-do="${key}"${disabled ? ' disabled' : ''}>${label}</button>`;
  const { kind, locked } = slot;
  const destination = !from.fixed && data.lockers.find((bay) => bay !== from && !bay.fixed);
  const transfer = destination && transferFit(destination.grid, slot, destination.key);
  const grade = cargoTier(slot);
  const limit = materialLimit(slot);
  const stack = limit ? (from.key === 'vessel' ? 'Pack limit ' + limit : 'Stack ' + slot.count + ' / ' + limit) : '';
  const name = cargoName(data, slot);
  const materials = salvage(slot)
    .flatMap((count, n) => {
      const label = itemName(kinds[n]!);
      return count ? [count + ' ' + (count === 1 ? label.replace(/s$/, '') : label)] : [];
    })
    .join(' and ');
  const inField = data.materials === undefined;
  const bulk = inField && bulkSalvage(slot);
  const leavingLocked = locked && destination && destination.key === 'source';
  const source = from.key === 'source';
  const details = facts(slot);
  const stats =
    details?.stats
      .slice(0, kind === 'medkit' ? 1 : 3)
      .map((row) => `<div class="cgRail"><small>${text(row.label)}</small><b>${text(row.value)}</b></div>`)
      .join('') ?? '';
  const info =
    kind === 'weapon'
      ? weaponInfo(slot, data)
      : kind === 'medkit' || kind === 'frag' || kind === 'repairTool'
        ? `<p>${text(details?.summary ?? '')}</p>${stats}<p>${kind === 'repairTool' ? 'Equip a Repair Tool at the crew console.' : 'Used after issued supplies run out. Lock to reserve this stack.'}</p>`
        : `<p>${isGoods(kind) ? itemInfo(kind, slot.tier) : uses[kind]}</p><p>${
            inField
              ? 'Extract with this stack to bank it.'
              : isGoods(kind) && from.key !== 'vessel'
                ? 'Stow it aboard before the workshop or a shop can use it.'
                : ''
          }</p>`;
  const buttons = confirm
    ? `<p>Dismantle ${text(name)}${slot.count > 1 ? ' × ' + slot.count : ''} for ${materials}? ${inField ? (source ? 'Collect them here and extract to keep them.' : 'Extract with them to keep them.') : 'This is permanent.'}</p>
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
                : 'No space',
            !transfer || !!leavingLocked,
          )
        : '') +
      (!from.fixed && width !== height ? action('rotate', 'Rotate') : '') +
      action('lock', locked ? 'Unlock' : 'Lock') +
      (!from.fixed && materials
        ? action('dismantle', bulk ? 'Dismantle aboard' : 'Dismantle · ' + materials, bulk || !!locked)
        : '');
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
  return `<div class="cgReading"><div class="cgLocation">${guidance}</div><div class="cgPhoto" data-kind="${kind}" style="--grade:${gradeInk[grade]}">${artwork(data, slot)}</div>
    <small style="color:${gradeInk[grade]}">${lootTier(grade)} · ${width} × ${height}${stack ? ` <span style="white-space:nowrap">· ${stack}</span>` : ''}${locked ? ' · Locked' : ''}</small>
    <h3>${text(name)}${slot.count > 1 ? ' × ' + slot.count : ''}</h3>
    ${kind === 'weapon' ? `<small>${text([data.foundry, data.book?.types[slot.variant ?? 0]?.name].filter(Boolean).join(' · '))}</small>` : ''}
    ${info}${locked ? '<p class="cgLockNote">Lock prevents dismantling. Gear in a lost pack is still lost.</p>' : ''}</div><div class="cgActions">${buttons}</div>`;
}

export function cargoDialog(aboard: boolean) {
  return `<dialog id="cgCard" aria-labelledby="cgTitle">
    ${inspectionTitle('cg', aboard ? 'Vessel storage' : 'Field inventory', idIcon)}
    <div class="cgBody"></div>
    <div class="cgBar"><span role="status"></span><b></b></div></dialog>`;
}
