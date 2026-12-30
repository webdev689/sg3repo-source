// Aboard and in the field, a common scale compares quick and heavy strikes across every grade.
import type { Foundry } from '../../../shared/armory.ts';
import { isMelee, meleeIds, meleeOf, type MeleeId } from '../../../shared/crew/melee.ts';
import { meleeArt } from '../platform/meleeArt.ts';
import { gradeInk, lootTier } from '../platform/loot.ts';
import type { CargoPanel } from './cargoPanel.ts';
import { rarityFrame } from './rarityFrame.ts';
import { plainText as text } from './starfarerCard.ts';
import { mark, meter } from './weaponInspection.ts';

export function meleeReadings(id: MeleeId, tier: number) {
  const all = meleeIds.flatMap((other) => {
    const { quick, heavy } = meleeOf(other, 4);
    return [quick, heavy];
  });
  const power = Math.max(...all.map((hit) => hit.damage));
  const range = Math.max(...all.map((hit) => hit.reach));
  const time = Math.min(...all.map((hit) => hit.ms));
  const blade = meleeOf(id, tier);
  const column = (key: 'quick' | 'heavy', title: string) => {
    const { damage, reach, ms: duration } = blade[key];
    return `<section><h4>${title}</h4>
      ${meter('Damage', String(damage), damage / power, 'Base damage before target effects')}
      ${meter('Reach', reach + ' m', reach / range, 'Strike reach in meters')}
      ${meter('Swing', duration + ' ms', time / duration, 'Full swing time. A longer bar means a faster swing.')}</section>`;
  };
  return `<div class="mlStats">${column('quick', 'Quick cut')}${column('heavy', 'Heavy')}</div>`;
}

export interface MeleePick {
  melee: MeleeId;
  tier: number;
  item?: string;
}
const mountOf = (data: CargoPanel) => data.lockers.find((bay) => bay.melee);
const worn = (data: CargoPanel) => mountOf(data)?.grid.items[0];
const standard = { melee: 'honorblade', tier: 0 } as const;

/** The rack shows only the chosen recruit's pack and blade, plus spares in the vessel. Never issue a neighbour. */
function pieces(data: CargoPanel, id: MeleeId): MeleePick[] {
  const copies: MeleePick[] = data.lockers.flatMap((bay) =>
    bay.fixed && !bay.melee
      ? []
      : bay.grid.items.flatMap((slot) => (slot.kind === id ? [{ melee: id, tier: slot.tier, item: slot.id }] : [])),
  );
  // Never put an identical field find at risk when the recruit can carry the permanent issue.
  if (id === standard.melee) copies.unshift(standard);
  copies.sort((a, b) => b.tier - a.tier);
  return copies;
}
function same(a: MeleePick, b: MeleePick) {
  return a.melee === b.melee && a.item === b.item && a.tier === b.tier;
}
export function meleePick(data: CargoPanel, id?: MeleeId, serial?: string): MeleePick {
  const slot = worn(data);
  const held = slot && isMelee(slot.kind) ? { melee: slot.kind, tier: slot.tier, item: slot.id } : standard;
  if (!id || (id === held.melee && serial === undefined)) return held;
  const options = pieces(data, id);
  return (
    (serial === undefined ? options[0] : options.find((one) => (one.item ?? '') === serial)) ?? {
      melee: id,
      tier: 0,
      ...(serial && { item: serial }),
    }
  );
}
export function meleeOrder(data: CargoPanel, pick: MeleePick) {
  if (same(pick, meleePick(data)) || !pieces(data, pick.melee).some((piece) => same(piece, pick))) return;
  return pick.item ? { melee: pick.melee, item: pick.item } : { melee: pick.melee };
}
export function meleeMount(data: CargoPanel) {
  const slot = worn(data);
  const { melee, tier } = meleePick(data);
  const blade = meleeOf(melee, tier);
  const source = slot ? `data-grid="${data.lockers.indexOf(mountOf(data)!)}" data-n="0" data-kind="${melee}"` : '';
  const title = `Change melee · ${lootTier(tier)} ${text(blade.name)} · ${slot ? 'Serial ' + text(slot.id) : 'Standard issue'}${slot?.locked ? ' · Locked' : ''}`;
  return `<button type="button" data-mount="melee" class="cgMount${slot ? ' cgSlot' : ''}" ${source} aria-pressed="false" aria-label="${title}" title="${title}" style="--grade:${gradeInk[tier]}">
    ${rarityFrame(tier)}<small>Melee</small><span class="cgProfile">${meleeArt(melee, data.foundry, tier)}</span><strong>${text(blade.name)}</strong>${slot?.locked ? '<i class="cgLock" aria-hidden="true"></i>' : ''}</button>`;
}

export function meleeComparison(data: CargoPanel, id: MeleeId, tier: number) {
  if (!data.kit) return '';
  const worn = meleePick(data);
  if (worn.melee === id && worn.tier === tier) return '';
  const blade = meleeOf(id, tier);
  const current = meleeOf(worn.melee, worn.tier);
  const delta = (value: number) => (value > 0 ? '+' + value : String(value));
  return `<div class="mlVs">Damage vs ${lootTier(worn.tier)} ${text(current.name)}
    <b>Quick ${delta(blade.quick.damage - current.quick.damage)} · Heavy ${delta(blade.heavy.damage - current.heavy.damage)}</b></div>`;
}

export function meleeChoices(data: CargoPanel, selected: MeleePick) {
  const held = meleePick(data);
  const { melee, tier } = selected;
  const blade = meleeOf(melee, tier);
  const current = same(held, selected);
  const stock = pieces(data, melee);
  const available = stock.some((piece) => same(piece, selected));
  const options = meleeIds.map((id) => {
    const pick = id === melee ? selected : meleePick(data, id);
    const name = text(meleeOf(id).name);
    const equipped = same(pick, held);
    const owned = id === melee ? available : !!pick.item || id === standard.melee;
    const label = owned ? lootTier(pick.tier) + ' ' + name : name + ', not owned';
    return `<button class="cgIssue" type="button" data-preview="${id}" ${owned ? '' : 'data-missing'} title="${label}" aria-label="${label}${equipped ? ', equipped' : ''}" aria-pressed="${id === melee}" style="--grade:${gradeInk[pick.tier]}">
      ${meleeArt(id, data.foundry, pick.tier)}<strong>${name}</strong>${equipped ? '<span aria-hidden="true">✓</span>' : ''}</button>`;
  });
  const locations = new Map(
    data.lockers.flatMap((bay) => bay.grid.items.map((slot) => [slot.id, { bay, slot }] as const)),
  );
  const copies = stock.map((piece, index) => {
    const { bay, slot } = locations.get(piece.item ?? '') ?? {};
    const place = !bay ? 'Standard issue' : bay.melee ? 'Worn' : bay.key === 'vessel' ? 'Vessel' : 'Pack';
    const label = lootTier(piece.tier) + ' · ' + place;
    const serial = piece.item ? ' · ' + text(piece.item) : '';
    const duplicate = stock[index - 1]?.tier === piece.tier || stock[index + 1]?.tier === piece.tier;
    const title = label + serial + (slot?.locked ? ' · Locked' : '');
    return `<button type="button" data-copy="${text(piece.item ?? '')}" data-pattern="${melee}" aria-pressed="${same(piece, selected)}" aria-label="${title}" title="${title}" style="--grade:${gradeInk[piece.tier]}">${label}${duplicate ? serial : ''}${slot?.locked ? '<i class="cgLock" aria-hidden="true"></i>' : ''}</button>`;
  });
  const help = stock.length ? 'That copy moved. Select a blade.' : 'Common preview · Mission loot or Sol Court.';
  const note = selected.item ? 'Extract to keep this blade.' : 'Standard issue is always available.';
  const action = !available
    ? stock.length
      ? 'Select a copy'
      : 'Not owned'
    : current
      ? 'Equipped'
      : selected.item
        ? 'Equip ' + text(blade.name)
        : 'Use standard issue';
  const comparison = available && meleeComparison(data, melee, tier);
  const inspect =
    current && selected.item
      ? `<button type="button" data-manage data-grid="${data.lockers.indexOf(mountOf(data)!)}" data-n="0">Inspect</button>`
      : '';
  return `<div class="cgReading cgMelee">
    <div class="cgLocation">${text(data.kit!.person.call)} · Melee</div>
    <div class="mlRack" role="group" aria-label="Compare melee weapons">${options.join('')}</div>
    <div class="mlCopies" role="group" aria-label="Available copies">${copies.join('')}</div>
    ${available ? '<small>' + note + '</small>' : '<div class="mlMissing">' + help + '</div>'}
    <div class="cgPhoto" style="--grade:${gradeInk[tier]}">${meleeArt(melee, data.foundry, tier)}</div>
    <h3>${text(blade.name)}</h3>${meleeReadings(melee, tier)}
    ${comparison || '<p>' + text(blade.description) + '</p>'}</div>
    <div class="cgActions">${inspect}<button type="button" data-issue="${melee}"${current || !available ? ' disabled' : ''}>${action}</button></div>`;
}

/** The room's equipped blade can only be inspected here. Keep the item dialog's focus and dismiss controls. */
export function meleeContents(id: MeleeId, foundry?: Foundry, tier = 0) {
  const blade = meleeOf(id, tier);
  return `<div class="sfDossier siSheet" style="--grade:${gradeInk[tier]}">
    <section class="sfGunFile"><div class="sfWeapon">
    <div class="sfGunTitle"><div><h2>${text(blade.name)}</h2><div class="sfMake"><span>Melee</span><span>${lootTier(tier)}</span><span>Equipped</span></div></div></div>
    <div class="sfRack siArt mlBlade">${meleeArt(id, foundry, tier)}${rarityFrame(tier)}</div>
    <div class="sfNoLink">${text(blade.description)}</div></div></section>
    <section class="sfPerks">${meleeReadings(id, tier)}
    <div class="sfGlass">${mark('focus')}<div>Strike while sheathed for a quick cut. Draw the blade and chain four strikes to land a heavy hit.</div></div>
    <div class="sfGlass">${mark('chart')}<div>Fixed stats. Change melee weapons at the crew console.</div></div>
    </section></div>`;
}
