// The plants of the planet a mission is on, as pictures, painted once. What the Axis has changed keeps the herbarium's
// red plants on every world.
import { flora, species } from '../field/kit.ts';
import type { Picture } from '../render/g.ts';
import type { Painted } from './plantPainter.ts';
import { paintPlants } from './plantSets.ts';
import type { Province } from './provinces.ts';

export interface Plant {
  readonly picture: Picture;
  readonly meters: number;
  /** How wide it is for its height. */
  readonly shape: number;
}

/** A painted plant as a picture the renderer can show. */
export function pictured({ width, height, data, meters }: Painted): Plant {
  const picture = new OffscreenCanvas(width, height);
  picture.getContext('2d')!.putImageData(new ImageData(data, width, height), 0, 0);
  return { picture, meters, shape: width / height };
}

let grown: { readonly province: Province; readonly plants: readonly Plant[] } | undefined;
/** The planet's plants: the tree, the tall, the low and the tuft, then the Axis's four. */
export function plantsOf(province: Province): readonly (Plant | undefined)[] {
  if (grown?.province !== province) grown = { province, plants: paintPlants(province).map(pictured) };
  const changed = species.slice(8).map(({ rect, meters }, i): Plant | undefined => {
    const picture = flora[8 + i];
    return picture && { picture, meters, shape: rect[2] / rect[3] };
  });
  return [...grown.plants, ...changed];
}
