// Both the game and the offline survey use one tree page. The other nine plants retain their original crops.
import { artBatch } from '../../gpu/artBatch.ts';
import type { Picture } from '../render/g.ts';
import { crownSheet } from '../render/foliage.ts';
import { flora, rgba, species } from './kit.ts';

export async function readPlants(herbs: Promise<ImageBitmap>, trees: Promise<ImageBitmap>) {
  const [herbarium, stand] = await artBatch([herbs, trees]);
  fieldPlants(herbarium, stand);
}

export function fieldPlants(herbs: ImageBitmap, trees: ImageBitmap) {
  try {
    const [, , width, height] = crownSheet;
    if (trees.width !== width || trees.height !== height) throw new Error('Unexpected field tree sheet');
    if (species.some(({ rect: [x, y, w, h] }, i) => i % 4 !== 0 && (x + w > herbs.width || y + h > herbs.height)))
      throw new Error('Incomplete field herbarium');
    const stand = rgba(width, height);
    stand.getContext('2d')!.drawImage(trees, 0, 0);
    const plants = species.map(({ rect: [x, y, w, h] }, kind) => {
      if (kind % 4 === 0) return stand;
      const image = rgba(w, h);
      image.getContext('2d')!.drawImage(herbs, x, y, w, h, 0, 0, w, h);
      return image;
    });
    flora.splice(0, flora.length, ...plants);
  } finally {
    herbs.close();
    trees.close();
  }
}

/** Install a whole decoded page at once, including on a retry in the survey worker. */
export function cutAtlas(
  sheet: ImageBitmap,
  cells: readonly (readonly [number, number, number, number])[],
  out: Picture[],
) {
  try {
    const cuts = cells.map(([x, y, w, h]) => {
      const cell = rgba(w, h);
      cell.getContext('2d')!.drawImage(sheet, x, y, w, h, 0, 0, w, h);
      return cell;
    });
    out.splice(0, out.length, ...cuts);
  } finally {
    sheet.close();
  }
}
