// The crew console, the field pack and a container share the same cells and inspection.
import { FOUNDRY_MODELS, type Foundry } from '../../../shared/armory.ts';
import { type CargoGrid, type CargoSlot, firstFit, footprint, occupied, salvage } from '../../../shared/cargo.ts';
import { rankCost } from '../../../shared/crew/cargo.ts';
import { marketStats } from '../../../shared/crew/marketWeapon.ts';
import { itemFacts } from '../platform/itemFacts.ts';
import { lootIcon, lootTier, partsIcon } from '../platform/loot.ts';
import { type Catalog, picture } from './fieldArmory.ts';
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
  readonly parts?: number;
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
  if (item.kind === 'parts') return 'Parts';
  return facts(item)?.name ?? item.kind;
}

function artwork(data: CargoPanel, item: CargoSlot) {
  const { kind, tier } = item;
  if (kind === 'weapon') {
    const icon = data.book && picture(data.book, cargoName(data, item), 0);
    return icon && icon !== 'none'
      ? `<i class="cgGun" style="background-image:${icon}" aria-hidden="true"></i>`
      : `<strong>${text(cargoName(data, item))}</strong>`;
  }
  if (kind === 'parts') return partsIcon;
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
      const description = `${lootTier(slot.tier)} ${name}, ${width} by ${height}, quantity ${slot.count}${slot.locked ? ', locked' : ''}${slot.weapon ? ', rank ' + slot.weapon.level : ''}`;
      const ready = slot.weapon && slot.weapon.xp >= slot.weapon.perLevel && slot.weapon.level < slot.weapon.cap;
      return `<button type="button" class="cgSlot" data-n="${n}"${ready ? ' data-ready' : ''} aria-label="Inspect ${description}" title="${description}" aria-pressed="false"
      style="--grade:${gradeInk[slot.tier]};grid-column:${slot.x + 1}/span ${width};grid-row:${slot.y + 1}/span ${height}">
      ${slot.kind === 'weapon' ? rarityFrame(slot.tier) : ''}<i class="cgArt"${slot.turned && width < height ? ' data-turn' : ''}>${artwork(data, slot)}</i>${caption}
      ${slot.count > 1 ? `<b>${slot.count}</b>` : ''}${slot.locked ? '<i class="cgLock" aria-hidden="true"></i>' : ''}</button>`;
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
  const earned = cap ? 'Max rank' : `${gun.xp} / ${gun.perLevel} XP`;
  const perks = gun.perks
    .map(
      (perk) =>
        `<details${perk.active ? ' open' : ''}><summary>${perk.active ? 'Active' : 'Rank ' + perk.level} · ${text(perk.name)}</summary><p>${text(perk.text)}</p></details>`,
    )
    .join('');
  const cost = rankCost(gun.level);
  const unlock = gun.perks.find((perk) => !perk.active && perk.level === gun.level + 1);
  const next = unlock ? `<p class="cgUnlock">Next rank unlocks ${text(unlock.name)}</p>` : '';
  const verb =
    data.parts === undefined
      ? 'Rank up aboard'
      : gun.xp < gun.perLevel
        ? `${gun.perLevel - gun.xp} XP remaining`
        : data.parts < cost
          ? `Need ${cost - data.parts} more parts`
          : 'Ready to rank up';
  return `<div class="cgRail"><b>Rank ${gun.level} / ${gun.cap}</b><small>${earned}</small></div>
  ${progress('Weapon XP', cap ? gun.perLevel : gun.xp, gun.perLevel, earned)}
  ${cap ? '' : `<p>${verb} · ${cost} part${cost === 1 ? '' : 's'}${gun.banked ? ' · ' + gun.banked + ' XP saved' : ''}</p>`}
  ${next}${readings}${perks || '<p>No rolled perks</p>'}`;
}
const uses = {
  credits: 'Spend at Sol Court or claim weapon mastery aboard.',
  alloy: 'Upgrade vessel modules and ordnance.',
  shards: 'Trade at the Tailor for outfits and banner glyphs.',
  parts: 'Spend at the crew console to rank up a weapon once it has enough XP.',
};

export function inspectCargo(data: CargoPanel, from: Locker, slot: CargoSlot, confirm = false) {
  const { width, height } = footprint(slot, slot.turned);
  const action = (key: string, label: string, disabled = false) =>
    `<button type="button" data-do="${key}"${disabled ? ' disabled' : ''}>${label}</button>`;
  const { kind, weapon, locked } = slot;
  const destination = !from.fixed && data.lockers.find((bay) => bay !== from && !bay.fixed);
  const transfer = destination && firstFit(destination.grid, slot);
  const name = cargoName(data, slot);
  const partCount = salvage(slot);
  const materials = partCount + ' part' + (partCount === 1 ? '' : 's');
  const inField = data.parts === undefined;
  const leavingLocked = locked && destination && destination.key === 'source';
  const rank = weapon && !inField && weapon.level < weapon.cap;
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
        : `<p>${uses[kind]}</p><p>Extract with this stack to bank it.</p>`;
  const buttons = confirm
    ? `<p>Dismantle ${text(name)}${slot.count > 1 ? ' × ' + slot.count : ''} for ${materials}? ${inField ? (source ? 'Collect the Parts here and extract to keep them.' : 'Extract with the Parts to keep them.') : 'This is permanent.'}</p>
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
      (rank ? action('rank', 'Rank up', weapon.xp < weapon.perLevel || data.parts < rankCost(weapon.level)) : '') +
      (!from.fixed && partCount ? action('dismantle', 'Dismantle · ' + materials, !!locked) : '');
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
  return `<div class="cgReading"><div class="cgLocation">${guidance}</div><div class="cgPhoto" style="--grade:${gradeInk[slot.tier]}">${artwork(data, slot)}</div>
    <small style="color:${gradeInk[slot.tier]}">${lootTier(slot.tier)} · ${width} × ${height}${locked ? ' · Locked' : ''}</small>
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
