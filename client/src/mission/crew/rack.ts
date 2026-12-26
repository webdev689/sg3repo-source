// The passive Boost Pack follows the Traversal spine mount at native scale.
// Its painter already resolves the near arm and the helmet in each gait.
import { artPicture } from '../fetch.ts';
import type { Gun } from '../run.ts';
import type { Pen } from './pen.ts';

/** Whose way of holding a gun the mount follows. An ordnance weapon is held as the first is. */
const faction: Partial<Record<Gun, number>> = { Jovian: 1, Saturnian: 2, Dorset: 3 };
const jumpStart = 30;
const rows = jumpStart + 24;
const wide = 32 * 48;
let texels: Uint32Array;
let loading: Promise<void> | undefined;

export function loadRack(): Promise<void> {
  return (loading ??= artPicture('mission/crew/rack').then((image) => {
    if (image.width !== wide || image.height !== rows * 48) throw Error('Incomplete Boost Pack atlas');
    const pen = new OffscreenCanvas(wide, image.height).getContext('2d', { willReadFrequently: true })!;
    pen.drawImage(image, 0, 0);
    texels = new Uint32Array(pen.getImageData(0, 0, wide, image.height).data.buffer);
    image.close();
  }));
}

let crop: Pen | undefined;
/** The pack's cell at `column` and `row`, on a canvas of its own. */
function cell(column: number, row: number): OffscreenCanvas {
  crop ??= new OffscreenCanvas(48, 48).getContext('2d')!;
  const image = crop.createImageData(48, 48),
    pixels = new Uint32Array(image.data.buffer);
  for (let y = 0; y < 48; y++) {
    const start = (row * 48 + y) * wide + column * 48;
    pixels.set(texels.subarray(start, start + 48), y * 48);
  }
  crop.putImageData(image, 0, 0);
  return crop.canvas;
}

/** Rows are in derive_rack.py order. Passive jump mounts follow the entire spine track. */
export function rackRow(gait: string, index: number) {
  if (gait === 'jump') return jumpStart + index;
  if (gait === 'walk') return 1 + (index % 12);
  if (gait === 'sprint') return 13 + (index % 16);
  return gait === 'low' ? 29 : 0;
}

/** Restore the 48×48 crop in the actor's 96×80 cell. The powered clip owns its engines. */
export function rack(
  pen: Pen | Uint32Array,
  dir: number,
  gun: Gun | null,
  clip: string,
  index: number,
  visibleHead?: Uint8Array,
) {
  const gait = clip.toLowerCase();
  if (gait === 'boost') return;
  const row = rackRow(gait, index);
  const column = ((gun && faction[gun]) ?? 0) * 8 + dir;
  // The passive overlay was masked against the gait's neutral head. An
  // aimed or recoiling soldier ducks into the top of that mask. Respect
  // the exact visible pixels of that action before writing the pack.
  if (pen instanceof Uint32Array) {
    const rear = dir >= 3 && dir <= 5;
    for (let y = 0; y < 48; y++) {
      let src = (row * 48 + y) * wide + column * 48;
      let at = (y + 16) * 96 + 24;
      for (let x = 0; x < 48; x++, src++, at++) {
        const c = texels[src]!;
        if (c && (rear || !pen[at]) && !visibleHead?.[at]) pen[at] = c;
      }
    }
    return;
  }
  pen.save();
  pen.globalCompositeOperation = dir >= 3 && dir <= 5 ? 'source-over' : 'destination-over';
  pen.drawImage(cell(column, row), 24, 16, 48, 48);
  pen.restore();
}
