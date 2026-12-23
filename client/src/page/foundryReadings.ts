import type { RecruitFaction } from '../../../shared/crew/recruitRoster.ts';
import type { Catalog } from './fieldArmory.ts';
import { plainText as text } from './starfarerService.ts';
import { weaponMeters, weaponReference } from './weaponInspection.ts';

/** The range shows the selected base frame. A pledge has no equipped
 * magazine, serial, upgrades or service experience to display. */
export function foundryReadings(book: Catalog, faction: RecruitFaction, variant: number): string {
  const frame = book.types[variant];
  const model = book.founders[faction]?.arms[Math.floor(variant / 2)];
  const complete = book.types.every((row) =>
    [row?.damage, row?.range, row?.rpm, row?.reload].every((value) => Number.isFinite(value) && value > 0),
  );
  if (!frame?.name || !model || !complete)
    return '<div class="foReadings" role="status">Weapon stats unavailable</div>';
  const meters = weaponMeters(frame, weaponReference(book.types), faction === 'Crimson' ? 'Vent' : 'Reload');
  return `<div class="foReadings" role="group" aria-label="${text(model)} · ${text(frame.name)} base stats">${meters}</div>`;
}
