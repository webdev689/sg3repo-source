// Aboard and in the field, a common scale compares quick and heavy strikes across every grade.
import type { Foundry } from '../../../shared/armory.ts';
import { isMelee, meleeIds, meleeOf, type MeleeId } from '../../../shared/crew/melee.ts';
import { protectionCap } from '../../../shared/crew/protection.ts';
import { meleeArt } from '../platform/meleeArt.ts';
import { gradeInk, lootTier } from '../platform/loot.ts';
import type { CargoPanel } from './cargoPanel.ts';
import { rarityFrame } from './rarityFrame.ts';
import { plainText as text } from './starfarerCard.ts';
import { mark, meter } from './weaponInspection.ts';

export function meleeReadings(id: MeleeId, tier: number, plus = 0) {
  const all = meleeIds.flatMap((other) => {
    const { quick, heavy } = meleeOf(other, 4, protectionCap);
    return [quick, heavy];
  });
  const power = Math.max(...all.map((hit) => hit.damage));
  const range = Math.max(...all.map((hit) => hit.reach));
  const time = Math.min(...all.map((hit) => hit.ms));
  const blade = meleeOf(id, tier, plus);
  const column = (key: 'quick' | 'heavy', title: string) => {
    const { damage, reach, ms: duration } = blade[key];
    return `<section><h4>${title}</h4>
      ${meter('Damage', String(damage), damage / power, 'Base damage before target effects')}
      ${meter('Reach', reach + ' m', reach / range, 'Strike reach in meters')}
      ${meter('Swing', duration + ' ms', time / duration, 'Full swing time. A longer bar means a faster swing.')}</section>`;
  };
  return `<div class="mlStats">${column('quick', 'Quick cut')}${column('heavy', 'Heavy')}</div>`;
}

/** The blade in the Melee slot. None is standard issue, which has no serial. */
export const wornBlade = (data: CargoPanel) => data.lockers.find((bay) => bay.melee)?.grid.items[0];
function held(data: CargoPanel) {
  const slot = wornBlade(data);
  return slot && isMelee(slot.kind) ? meleeOf(slot.kind, slot.tier, slot.plus) : meleeOf();
}
/** A blade's name with its +. */
export const bladeName = ({ name, plus }: { name: string; plus: number }) => name + (plus ? ' +' + plus : '');
export function meleeMount(data: CargoPanel) {
  const slot = wornBlade(data);
  const blade = held(data);
  const { id, tier } = blade;
  const name = bladeName(blade);
  const source = slot ? `data-grid="${data.lockers.findIndex((bay) => bay.melee)}" data-n="0" data-kind="${id}"` : '';
  const title = `Melee · ${lootTier(tier)} ${text(name)} · ${slot ? 'Serial ' + text(slot.id) : 'Standard issue'}${slot?.locked ? ' · Locked' : ''}`;
  return `<button type="button" data-mount="melee" class="cgMount${slot ? ' cgSlot' : ''}" ${source} aria-pressed="false" aria-label="${title}" title="${title}" style="--grade:${gradeInk[tier]}">
    ${rarityFrame(tier)}<small>Melee</small><span class="cgProfile">${meleeArt(id, data.foundry, tier)}</span><strong>${text(name)}</strong>${slot?.locked ? '<i class="cgLock" aria-hidden="true"></i>' : ''}</button>`;
}

export function meleeComparison(data: CargoPanel, id: MeleeId, tier: number, plus = 0) {
  if (!data.kit) return '';
  const current = held(data);
  if (current.id === id && current.tier === tier && current.plus === plus) return '';
  const blade = meleeOf(id, tier, plus);
  const delta = (value: number) => (value > 0 ? '+' + value : String(value));
  return `<div class="mlVs">Damage vs ${lootTier(current.tier)} ${text(bladeName(current))}
    <b>Quick ${delta(blade.quick.damage - current.quick.damage)} · Heavy ${delta(blade.heavy.damage - current.heavy.damage)}</b></div>`;
}

/** Standard issue cannot be moved, sold or locked, so its slot only reads. */
export function standardBlade(data: CargoPanel) {
  const { id, name, tier } = meleeOf();
  const ink = `color:${gradeInk[tier]}`;
  return `<div class="cgReading"><div class="cgLocation">Equipped · Melee</div>
    <div class="cgPhoto" data-kind="${id}" style="--grade:${gradeInk[tier]}">${meleeArt(id, data.foundry, tier)}<span aria-hidden="true">Melee</span></div>
    <small style="${ink}">${lootTier(tier)} · Equipped</small><h3>${text(name)}</h3>
    <small>Standard issue · Cannot be upgraded</small>${meleeReadings(id, tier)}</div>`;
}

/** The room's equipped blade can only be inspected here. Keep the item dialog's focus and dismiss controls. */
export function meleeContents(id: MeleeId, foundry?: Foundry, tier = 0, plus = 0) {
  const blade = meleeOf(id, tier, plus);
  return `<div class="sfDossier siSheet" style="--grade:${gradeInk[tier]}">
    <section class="sfGunFile"><div class="sfWeapon">
    <div class="sfGunTitle"><div><h2>${text(bladeName(blade))}</h2><div class="sfMake"><span>Melee</span><span>${lootTier(tier)}</span><span>Equipped</span></div></div></div>
    <div class="sfRack siArt mlBlade">${meleeArt(id, foundry, tier)}${rarityFrame(tier)}</div>
    <div class="sfNoLink">${text(blade.description)}</div></div></section>
    <section class="sfPerks">${meleeReadings(id, tier, plus)}
    <div class="sfGlass">${mark('focus')}<div>Strike while sheathed for a quick cut. Draw the blade and chain four strikes to land a heavy hit.</div></div>
    <div class="sfGlass">${mark('chart')}<div>Change and upgrade melee weapons at the crew console.</div></div>
    </section></div>`;
}
