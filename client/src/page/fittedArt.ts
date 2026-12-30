import { type Part, type ItemKey, isPart } from '../../../shared/crew/cargo.ts';
import { mountsOf } from '../../../shared/crew/weaponKit.ts';
import type { MarketWeapon } from '../../../shared/crew/marketWeapon.ts';
import { type ArmoryChoice, type Foundry, artSight } from '../platform/armory.ts';
import { cargoIcon } from './cargoIcon.ts';
import { type Catalog, gunProfile, picture } from './fieldArmory.ts';
import { isMovingSkin } from '../../../shared/armory.ts';
import { bankIcon, attachmentLayer } from './fittedLayers.ts';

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
function fittedLayers(book: Catalog, name: string, arm: ArmoryChoice) {
  const plain = { key: '', overlay: '' };
  if (!arm.tuning) return plain;
  const { variant, sight, under, feed } = arm;
  const source = (key: string) => imageOf(book, name, key);
  // A handgun's second frame has the larger cylinder, which is also its Extended Mag's picture. Carmine has one cell.
  const bare = variant > 7 && source(sight + '01') ? variant & 1 : 0,
    rail = under ? index[under] : 0,
    mag = feed ? index[feed] : bare;
  const exact = '' + sight + rail + mag;
  if (source(exact)) return { key: exact, overlay: '' };
  const missing: Part[] = [];
  let key = '' + sight + rail + bare;
  if (source(key)) {
    if (feed) missing.push(feed);
  } else {
    const withFeed = source(sight + '0' + mag);
    key = sight + '0' + (withFeed ? mag : bare);
    if (under) missing.push(under);
    if (feed && !withFeed) missing.push(feed);
  }
  return { key: source(key) ? key : '', overlay: attachmentLayer(name, arm, missing, source) };
}

function profile(book: Catalog, name: string, arm: ArmoryChoice, { key, overlay }: ReturnType<typeof fittedLayers>) {
  const base = key
    ? gunProfile(imageOf(book, name, key), 'png', arm.skin)
    : picture(book, name, artSight(arm), arm.skin);
  return overlay && base !== 'none' ? overlay + ',' + base : base;
}

export function mountedPicture(book: Catalog, name: string, arm: ArmoryChoice) {
  return profile(book, name, arm, fittedLayers(book, name, arm));
}

export function fittedArt(
  book: Catalog,
  foundry: Foundry,
  variant: number,
  weapon?: MarketWeapon,
  fallback = '',
  animate = false,
) {
  const name = book.founders[foundry].arms[Math.floor(variant / 2)]!;
  const arm: ArmoryChoice = {
    foundry,
    variant,
    ...mountsOf(weapon?.attachments),
    tuning: {},
    ...(weapon?.skin && { skin: weapon.skin }),
  };
  const layers = fittedLayers(book, name, arm);
  if (animate && isMovingSkin(arm.skin) && layers.key) {
    const base = profile(book, name, arm, { ...layers, overlay: '' });
    const layer = layers.overlay ? `<i class="mkGun" style="background-image:${layers.overlay}"></i>` : '';
    return `<div class="wkEnamel" data-paint="${arm.skin}" data-fit="${foundry}/${variant >> 1}/${layers.key}"><i class="mkGun" aria-hidden="true" style="background-image:${base}"></i>${layer}</div>`;
  }
  const source = profile(book, name, arm, layers);
  if (source === 'none' && fallback) return fallback;
  return `<i class="mkGun" aria-hidden="true" style="background-image:${source}"></i>`;
}
