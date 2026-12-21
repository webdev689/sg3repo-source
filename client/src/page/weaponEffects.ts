import { buffIcon, effectTime, shapes, type WeaponEffect } from '../platform/weaponEffects.ts';
import { plainText } from './starfarerService.ts';
export { effectTime, type WeaponEffect };

export function effectIcon(name: WeaponEffect['icon']) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
    shapes[name] +
    '"/></svg>'
  );
}

export function effectDetails(effects?: readonly WeaponEffect[]) {
  if (!effects) return '';
  const rows = effects
    .map((effect) => {
      const { color, ratio, time } = buffIcon(effect);
      const status =
        effect.ms === undefined ? effect.tag : (effect.tag.startsWith('×') ? effect.tag + ' · ' : '') + time;
      return `<div class="sfBuff${effect.cooldown ? ' cooling' : ''}" style="--fx:${color}">${effectIcon(effect.icon)}<div><b>${plainText(effect.name)}</b><span>${plainText(effect.value)}</span></div><strong>${plainText(status)}</strong><i style="width:${(ratio * 100).toFixed(2)}%"></i></div>`;
    })
    .join('');
  return `<section class="sfBuffs" aria-label="Weapon buffs"><div class="sfPerksTitle"><h3>Weapon buffs</h3><i></i><small>Paused</small></div>${rows || '<p>No active weapon buffs.</p>'}</section>`;
}
