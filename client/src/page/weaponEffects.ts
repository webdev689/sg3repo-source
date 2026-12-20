// UI 09's expanded readout belongs in inspection only. The HUD shares these
// glyphs and times, but omits dormant effects to leave the field clear.
import { buffIcon, type WeaponEffect } from '../platform/weaponEffects.ts';
import { plain } from './pauseInventory.ts';

export function effectDetails(effects?: readonly WeaponEffect[]): string {
  if (!effects) return '';
  const rows = effects
    .map((effect) => {
      const { path, color, time, ratio } = buffIcon(effect);
      const status =
        effect.ms === undefined ? effect.tag : (effect.tag.startsWith('×') ? effect.tag + ' · ' : '') + time;
      return `<div class="sfBuff${effect.cooldown ? ' cooling' : ''}" style="--fx:${color}">
 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${path}"/></svg>
 <div><b>${plain(effect.name)}</b><span>${plain(effect.value)}</span></div><strong>${plain(status)}</strong><i style="width:${(ratio * 100).toFixed(2)}%"></i></div>`;
    })
    .join('');
  return `<section class="sfBuffs" aria-label="Weapon buffs"><div class="pLine sfPerksTitle"><h3>Weapon buffs</h3><i></i><small>Paused</small></div>${rows || '<p>No active weapon buffs.</p>'}</section>`;
}
