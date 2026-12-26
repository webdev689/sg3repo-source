import { type Part, type ItemKey, isPart } from '../../../shared/crew/cargo.ts';
import type { MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { artSight, skinFilter } from '../platform/armory.ts';
import { cargoIcon } from './cargoIcon.ts';
import { type Catalog, picture } from './fieldArmory.ts';
import type { Foundry } from '../../../shared/armory.ts';
const index: Record<Part, number> = { dot: 1, optic: 2, scope: 3, grip: 1, laser: 2, extended: 1, light: 2 };
function url(book: Catalog, name: string, key: string) {
  const image = book.icons['fit/' + name + '/' + key];
  return image && /^[a-zA-Z0-9+/]+=*$/.test(image) ? 'url(data:image/png;base64,' + image + ')' : '';
}
export function partIcon(book: Catalog, name: string, item: ItemKey, tier: number) {
  const sprite = isPart(item) && url(book, name, item);
  return sprite
    ? `<i aria-hidden="true" style="display:block;width:100%;height:100%;background:${sprite} center/contain no-repeat;image-rendering:pixelated"></i>`
    : cargoIcon(item, tier);
}
/** Prefer the exact orthographic bake, then the same model's fitted sight if a combination wasn't baked. */
export function fittedArt(book: Catalog, foundry: Foundry, variant: number, weapon?: MarketWeapon) {
  const name = book.founders[foundry].arms[Math.floor(variant / 2)]!;
  const parts = weapon?.attachments;
  const sight = parts?.sight ? index[parts.sight.item] : 0;
  const under = parts?.under ? index[parts.under.item] : 0;
  const mag = parts?.mag ? index[parts.mag.item] : 0;
  const source =
    url(book, name, '' + sight + under + mag) ||
    url(book, name, '' + sight + under + '0') ||
    url(book, name, sight + '00') ||
    picture(book, name, artSight({ foundry, variant, sight, tuning: {} }));
  return `<i class="mkGun" aria-hidden="true" style="background-image:${source};filter:${skinFilter(weapon?.skin)}"></i>`;
}
