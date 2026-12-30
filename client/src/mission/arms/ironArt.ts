// Only the equipped iron and its finish stay resident. Light, recoil, charge
// and reticle choices can change every exposure without rebuilding the plate.
import type { Foundry, WeaponSkin } from '../../../../shared/armory.ts';
import { isMovingSkin } from '../../../../shared/armory.ts';
import { coatSight, finishFilm } from './finishFilm.ts';
import { skinned } from '../../platform/armory.ts';
import { wrapMap } from '../keel/ink.ts';
import { SHADE } from './fieldFinish.ts';
import { crimson, jovian, saturnian } from './ironGates.ts';
import { height, ink, ironPlate, width } from './ironPlate.ts';
import { dorset } from './ironRings.ts';
import { shadeIron } from './ironShade.ts';
import type { Pen } from './reflex.ts';
import type { Sight } from './sights.ts';

const fittings = { Crimson: crimson, Jovian: jovian, Saturnian: saturnian, Dorset: dorset };
export const bead = { Crimson: '#fff0cd', Jovian: '#ff6257', Saturnian: '#c7ffe8', Dorset: '#fff3dc' } satisfies Record<
  Foundry,
  string
>;

// The insert cores and the outline keep their original colour. Reflected
// light on the surrounding metal takes the same finish as the receiver.
const fixed = new Set([
  ink,
  0xff7c5d,
  0xffdfb4,
  0xbba6da,
  0xbb3045,
  0xa9d7ff,
  0x6595ff,
  0xd2efff,
  0x81b2ff,
  0x2dcca0,
  0x32f299,
  0x72ffc6,
  0xc9ffd3,
]);

function prepare(s: Sight, finish: WeaponSkin | undefined) {
  const plate = ironPlate();
  fittings[s.maker](plate, s);
  shadeIron(plate.pixels, s);
  // Pack the RGB swatches as RGBA in place, the same way firearmAtlas coats a cel.
  const base = plate.pixels,
    inserts = new Uint32Array(base.length);
  const moving = isMovingSkin(finish);
  const mask = moving ? new Uint8Array(base.length) : undefined;
  const palette = new Map<number, number>();
  for (let i = 0; i < base.length; i++) {
    const rgb = base[i]!;
    if (!rgb) continue;
    const keep = fixed.has(rgb);
    let pixel = palette.get(rgb);
    if (pixel === undefined) {
      pixel = 0xff000000 | (rgb >>> 16) | (rgb & 0xff00) | ((rgb & 255) << 16);
      if (finish && !moving && !keep) pixel = skinned(pixel, finish);
      palette.set(rgb, pixel);
    }
    base[i] = pixel;
    if (keep) inserts[i] = pixel;
    else if (mask) mask[i] = 1;
  }
  return {
    weapon: s.weapon,
    film: moving && mask && finishFilm(finish, base, mask, width, 56, 22),
    finish,
    base: wrapMap(new Uint8ClampedArray(base.buffer), width, height),
    inserts: wrapMap(new Uint8ClampedArray(inserts.buffer), width, height),
  };
}

let equipped: ReturnType<typeof prepare> | undefined;
let lit: Pen | undefined;
export function drawIron(
  g: Pen,
  s: Sight,
  finish: WeaponSkin | undefined,
  shade: number,
  lamp: string,
  cast: number,
  step = 0,
) {
  if (equipped?.weapon !== s.weapon || equipped.finish !== finish) equipped = prepare(s, finish);
  let image = equipped.base;
  if (equipped.film) coatSight(image, equipped.film, step);
  if (shade || cast) {
    const p = (lit ??= new OffscreenCanvas(width, height).getContext('2d')!);
    p.globalCompositeOperation = 'copy';
    p.drawImage(image, 0, 0);
    p.globalCompositeOperation = 'source-atop';
    if (shade) {
      p.globalAlpha = shade;
      p.fillStyle = SHADE;
      p.fillRect(0, 0, width, height);
    }
    if (cast) {
      p.globalAlpha = cast;
      p.fillStyle = lamp;
      p.fillRect(0, 0, width, height);
    }
    p.globalAlpha = 1;
    p.globalCompositeOperation = 'source-over';
    p.drawImage(equipped.inserts, 0, 0);
    image = p.canvas;
  }
  g.imageSmoothingEnabled = false;
  g.drawImage(image, -40, -32, 80, 68);
}
