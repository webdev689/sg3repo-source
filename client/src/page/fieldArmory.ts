// The field inspector reads the same R5 catalog as the held weapon. Only the room can apply a selection.
import { fetchArt } from '../platform/fetchArt.ts';
import { sightLabels, type ArmoryChoice, type Foundry } from '../platform/armory.ts';
import { plainText as text } from './starfarerService.ts';

export interface Catalog {
  founders: Record<Foundry, { arms: string[]; intrinsic: string; rule: string; tech: string }>;
  types: {
    name: string;
    family: string;
    mag: number;
    damage: number;
    rpm: number;
    range: number;
    capacity: number;
    reload: number;
    note: string;
  }[];
  /** Each gun's side view with each of its sights. */
  icons: Record<string, string[]>;
  /** Each gun with its fittings, as `model/sight rail feed`, and its loose parts, as `model/part`. */
  fits?: Record<string, string>;
}
let catalog: Promise<Catalog> | undefined;
export function fetchCatalog() {
  return (catalog ??= fetchArt('mission/arms/catalog')
    .then(async (response) => (await response.json()) as Catalog)
    .catch((error: unknown) => {
      catalog = undefined;
      throw error;
    }));
}

export { sightLabels };

const fields = ['Foundry', 'Model', 'Variant', 'Sight'] as const;
export function nextOption(book: Catalog, current: ArmoryChoice, index: number): ArmoryChoice {
  const makes = Object.keys(book.founders) as Foundry[];
  let { foundry, variant, sight } = current;
  const step = index % 2 ? 1 : -1;
  const field = fields[Math.floor(index / 2)];
  if (field === 'Foundry') foundry = makes[(makes.indexOf(foundry) + step + makes.length) % makes.length]!;
  if (field === 'Model') variant = (variant + step * 2 + book.types.length) % book.types.length;
  if (field === 'Variant') variant ^= 1;
  if (field === 'Sight') {
    const count = sightLabels(book.founders[foundry].arms[Math.floor(variant / 2)]!, variant).length;
    sight = (sight + count + step) % count;
  } else if (field !== 'Variant') sight = 0;
  return { foundry, variant, sight };
}

export function picture(book: Catalog, weapon: string, sight: number) {
  const icon = book.icons[weapon]?.[sight];
  return icon && /^[a-zA-Z0-9+/]+=*$/.test(icon) ? 'url(data:image/webp;base64,' + icon + ')' : 'none';
}

export function fitting(book: Catalog, choice: ArmoryChoice, initial?: ArmoryChoice) {
  const { foundry, variant, sight } = choice;
  const maker = book.founders[foundry];
  const weapon = maker.arms[Math.floor(variant / 2)]!;
  const type = book.types[variant]!;
  const labels = sightLabels(weapon, variant);
  const same = initial?.foundry === foundry && initial.variant === variant && initial.sight === sight;
  const icon = picture(book, weapon, sight);
  const readings = [
    [foundry === 'Crimson' ? 'Heat limit' : 'Magazine', String(type.mag)],
    ['Damage', String(type.damage)],
    ['Fire rate', type.rpm + ' RPM'],
    [foundry === 'Crimson' ? 'Vent' : 'Reload', type.reload.toFixed(2) + ' s'],
  ];
  const values = [foundry, weapon, type.name, labels[sight]!];
  const controls = fields
    .map((label, index) => {
      const disabled = index === 3 && labels.length === 1 ? ' disabled' : '';
      const name = label.toLowerCase();
      return `<div><button type="button" aria-label="Previous ${name}"${disabled}>‹</button>
    <span><small>${label}</small><b>${text(values[index]!)}</b></span>
    <button type="button" aria-label="Next ${name}"${disabled}>›</button></div>`;
    })
    .join('');
  return `<div class="sfWeapon"><div class="sfGunTitle"><h2>${text(weapon)}</h2></div>
    <div class="sfRack"><i class="pGun" data-field-icon style="--field-icon:${icon}"></i></div>
    <div class="sfNumbers sfBasic">${readings.map(([label, value]) => `<div><small>${label}</small><b>${text(value!)}</b></div>`).join('')}</div></div>
    <p>${text(type.family)} · ${text(maker.intrinsic)}</p>
    <div class="sfFitting">${controls}<button type="button" class="pEquip"${same || icon === 'none' ? ' disabled' : ''}>${same ? 'Equipped' : 'Equip &amp; resume'}</button></div>`;
}
