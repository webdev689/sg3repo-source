import { type Part, type ItemKey, isPart } from '../../../shared/crew/cargo.ts';
import { mountsOf } from '../../../shared/crew/weaponKit.ts';
import type { MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { type ArmoryChoice, type Foundry, artSight } from '../platform/armory.ts';
import { cargoIcon } from './cargoIcon.ts';
import { type Catalog, gunProfile, picture } from './fieldArmory.ts';
import { bankIcon, layered } from './fittedLayers.ts';

const index: Record<Part, number> = { dot: 1, optic: 2, scope: 3, grip: 1, laser: 2, extended: 1, light: 2 };
function imageOf(book: Catalog, name: string, key: string) {
  const image = book.fits?.[name + '/' + key];
  return image && /^[a-zA-Z0-9+/]+=*$/.test(image) ? image : '';
}
function sprite(pic: string) {
  return `url(data:image/png;base64,${pic})`;
}
export function partIcon(book: Catalog, name: string, item: ItemKey, tier: number) {
  const image = isPart(item) && imageOf(book, name, item);
  if (image)
    return `<i aria-hidden="true" style="display:block;width:100%;height:100%;background:${sprite(image)} center/contain no-repeat;image-rendering:pixelated"></i>`;
  if ((item === 'extended' || item === 'light') && book.founders.Crimson?.arms.includes(name))
    return bankIcon(item === 'extended');
  return cargoIcon(item, tier);
}

/** Keep authored practice variants unchanged. For issued guns use the fullest available bake,
 * then add only the mounts absent from that profile. Never infer hardware from a stat bonus. */
export function mountedPicture(book: Catalog, name: string, arm: ArmoryChoice) {
  if (!arm.tuning) return picture(book, name, artSight(arm), arm.skin);
  const { variant, sight, under, feed } = arm;
  const source = (key: string) => imageOf(book, name, key);
  // A handgun's second frame has the larger cylinder, which is also its Extended Mag's picture. Carmine has one cell.
  const bare = variant > 7 && source(sight + '01') ? variant & 1 : 0,
    rail = under ? index[under] : 0,
    mag = feed ? index[feed] : bare;
  const exact = source('' + sight + rail + mag);
  if (exact) return gunProfile(exact, 'png', arm.skin);
  const missing: Part[] = [];
  let base = source('' + sight + rail + bare);
  if (base) {
    if (feed) missing.push(feed);
  } else {
    const withFeed = source(sight + '0' + mag);
    base = withFeed || source(sight + '0' + bare);
    if (under) missing.push(under);
    if (feed && !withFeed) missing.push(feed);
  }
  return layered(
    base ? gunProfile(base, 'png', arm.skin) : picture(book, name, artSight(arm), arm.skin),
    name,
    arm,
    missing,
    source,
  );
}

export function fittedArt(book: Catalog, foundry: Foundry, variant: number, weapon?: MarketWeapon, fallback = '') {
  const name = book.founders[foundry].arms[Math.floor(variant / 2)]!;
  const source = mountedPicture(book, name, {
    foundry,
    variant,
    ...mountsOf(weapon?.attachments),
    tuning: {},
    ...(weapon?.skin && { skin: weapon.skin }),
  });
  if (source === 'none' && fallback) return fallback;
  return `<i class="mkGun" aria-hidden="true" style="background-image:${source}"></i>`;
}
