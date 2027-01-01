// A preview uses the same fitted frame, attachments, uniform and rank as deployment.
// The commander pixels come from the live rig in the game worker.
import { weaponStats, type Foundry } from '../../../shared/armory.ts';
import { issue } from '../../../shared/union/uniform.ts';
import type { Gear } from '../../../shared/union/types.ts';
import { baseReference, weaponMeters } from './weaponInspection.ts';

export const reforge = (item: Gear, foundry: Foundry) => issue({ equipped: [item] }, foundry);

export function readings(item: Gear, foundry: Foundry) {
  const gun = reforge(item, foundry);
  if (!gun) return '';
  const stats = weaponStats(gun.variant, gun.archetype, gun.tuning);
  return `<div class="sfNumbers">${weaponMeters(stats, baseReference, foundry === 'Crimson' ? 'Vent' : 'Reload')}</div>`;
}
