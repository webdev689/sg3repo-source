// The crew's data, served from the art: the native crop atlas of the four uniforms in six skin tones (192×284), and
// the skin ramps sampled from the source faces, one per tone.

import { artAt } from '../../platform/art.ts';
import type { Ramp } from './look.ts';
import { canvas } from './pen.ts';

/** The atlas's pixels, RGBA rows 192 wide, once loaded. */
export let native: Uint8ClampedArray | undefined;

/** The skin ramps, by `skin`, once loaded. */
export let skins: readonly Ramp[] = [];

let loading: Promise<void> | undefined;

/** Loads the atlas and the skin ramps, once: the pictures need them. */
export function load(): Promise<void> {
  return (loading ??= Promise.all([fetch(artAt('mission/crew/native')), fetch(artAt('mission/crew/skin'))]).then(
    async ([png, ramps]) => {
      if (!png.ok || !ramps.ok) throw Error('Crew atlas failed to load');
      const image = await createImageBitmap(await png.blob()).catch(() => {
        throw Error('Crew atlas failed to decode');
      });
      const table: unknown = await ramps.json();
      if (!Array.isArray(table) || !table.every((row) => Array.isArray(row) && row.length === 7))
        throw Error('Crew skin ramps failed to read');
      const a = canvas(image.width, image.height).getContext('2d')!;
      a.drawImage(image, 0, 0);
      native = a.getImageData(0, 0, image.width, image.height).data;
      skins = table as Ramp[];
    },
  ));
}
