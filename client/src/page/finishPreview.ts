import type { WeaponSkin } from '../../../shared/armory.ts';
import { metalColour } from '../platform/weaponEnamel.ts';
import type { Catalog } from './fieldArmory.ts';

export const sampleControls = `<div class="mkSamples" hidden>
 <div><button type="button" aria-label="Previous weapon">‹</button>
 <span aria-live="polite"><small></small><b></b></span>
 <button type="button" aria-label="Next weapon">›</button></div>
 <button type="button" aria-pressed="false">Show standard finish</button>
 </div>`;

export function sampleModels(book: Catalog) {
  return Object.entries(book.founders).flatMap(([foundry, brand]) =>
    brand.arms.flatMap((name, index) => {
      const data = book.fits?.[name + '/000'];
      return data ? [{ foundry, name, data, family: book.types[index * 2]!.family }] : [];
    }),
  );
}

// Repaint only the metal of the original image, never a previous frame.
export function prepareFinish(frame: ImageData, skin: WeaponSkin | undefined) {
  const w = frame.width;
  const pixels = new Uint32Array(frame.data.buffer);
  const raw = pixels.slice();
  const affected: number[] = [];
  // Collect keyed metal just once. Glass, vents, transparent edges and gaps
  // stay on the original surface, even for a moving finish.
  for (let i = 0; i < raw.length; i++) {
    const base = metalColour(raw[i]!);
    pixels[i] = base;
    if (skin && base !== raw[i]) affected.push(i);
  }
  return (step: number) => {
    if (skin) for (const i of affected) pixels[i] = metalColour(raw[i]!, skin, i % w, Math.floor(i / w), step);
  };
}
