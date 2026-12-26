// The coat on the steel inside a vessel: its commander's colour, and the finish pressed into its larger plates. The
// painted sheet stays as it is, and each choice is laid over its pixels anew, on the deck's sheet and the bridge's,
// which hold the same tiles. The first choice is the bare steel, as the command room has it.
import { type Finish, interiorOf } from '../../platform/interiors.ts';
import { rgb } from './ink.ts';
import type { Slot } from './pixels.ts';

/** The tiles that are steel, each by how much of the coat's colour it takes and how deep a finish is pressed into it:
 *  the panels most, the deck and the frames round them less, so a room keeps its parts apart. */
export const steels: Readonly<Record<string, readonly [colour: number, deep: number]>> = {
  ...{ wall: [1, 1], hull: [0.92, 0.8], hullA: [0.85, 0.8], hullB: [0.7, 0.8] },
  ...{ floor: [0.42, 0.6], ceiling: [0.4, 0.8], plate: [0.3, 0.5] },
  ...{ service: [0.8, 0], hatch: [0.6, 0], seam: [0.6, 0], grate: [0.25, 0], rib: [0.25, 0], tread: [0.2, 0] },
};

/** Where the bridge's sheet (`tools/stargrim/bake_conquest_bridge.py`) has the same tiles, and the pixels it repeats
 *  round each. */
export const bridgeSteel: Readonly<Record<string, readonly [x: number, y: number]>> = {
  ...{ ceiling: [4, 4], floor: [268, 4], wall: [532, 4], hull: [796, 4] },
  ...{ hullA: [4, 268], plate: [412, 268] },
  ...{ rib: [4, 404], seam: [148, 404], service: [220, 404], tread: [292, 404], grate: [436, 404] },
};
export const [DECK_GUTTER, BRIDGE_GUTTER] = [2, 4];

/** The brightness of the bare steel that takes a coat's own colour, of 255. */
const MIDDLE = 82;
/** How far a pixel's colour may lie from the steel round it before it is a lamp, a stencil or a scratch, left bare. */
const [NEAR, FAR] = [0.16, 0.34];
/** How strongly a finish's slopes catch the light, which falls from above and a little from the left, and how dark its
 *  seams are. */
const [RELIEF, ACROSS, SEAM] = [0.5, 0.55, 0.42];

const brightness = (red: number, green: number, blue: number) => 0.3 * red + 0.59 * green + 0.11 * blue;
const share = (at: number, low: number, high: number) => Math.min(1, Math.max(0, (at - low) / (high - low)));

/** How far a place in a pattern is from the middle of its cell, 0 to 1 at its edge, on cells of `size` pixels. */
const off = (at: number, size: number) => Math.abs(((((at + size / 2) % size) + size) % size) - size / 2) / (size / 2);

/** The height of each finish at a pixel, 0 to 1. Every one repeats within the smallest tile, 128 pixels. */
const heights: Readonly<Record<Finish, (x: number, y: number) => number>> = {
  plate: () => 1,
  ribbed: (x) => 1 - share(off(x, 16), 0.38, 0.8),
  quilted: (x, y) => {
    const seam = Math.max(off(x + y, 32), off(x - y, 32));
    return Math.sqrt(1 - seam ** 4);
  },
  hex: (x, y) => {
    // The middles of a honeycomb lie on two lattices, half a cell apart. Its rows are drawn out to 32 pixels each.
    const from = (shift: number) => {
      const [across, down] = [off(x + shift, 32), off(y + 2 * shift, 64)];
      return Math.max(across, across * 0.5 + down * 1.5);
    };
    return share(1 - Math.min(from(0), from(16)), 0.03, 0.17);
  },
};

/** The pixels of the tile `key`, `width` across, in the coat `code`; bare ones come back as they are. */
export function coated(bare: Uint8ClampedArray, width: number, key: string, code?: number): Uint8ClampedArray {
  if (!code) return bare;
  const { color, steel, finish } = interiorOf(code);
  const [height, [taken, deep]] = [heights[finish.id], steels[key]!];
  // The command room's own colour is that of the bare steel: only a finish changes it.
  const coat = color ? rgb(steel).map((ink) => (ink * taken) / MIDDLE + 1 - taken) : null;
  const sum = [0, 0, 0];
  for (let at = 0; at < bare.length; at += 4) for (let ink = 0; ink < 3; ink++) sum[ink]! += bare[at + ink]!;
  const usual = brightness(...(sum as [number, number, number]));
  const hue = sum.map((ink) => ink / usual);
  const worn = new Uint8ClampedArray(bare);
  for (let at = 0; at < bare.length; at += 4) {
    const [x, y] = [(at / 4) % width, Math.floor(at / 4 / width)];
    const light = brightness(bare[at]!, bare[at + 1]!, bare[at + 2]!);
    let strange = 0;
    for (let ink = 0; ink < 3; ink++) strange += Math.abs(bare[at + ink]! - hue[ink]! * light);
    const painted = 1 - share(strange / (light + 40), NEAR, FAR);
    const slope = ACROSS * (height(x + 1, y) - height(x - 1, y)) + height(x, y + 1) - height(x, y - 1);
    const lit = 1 + deep * (RELIEF * slope - SEAM * (1 - height(x, y)));
    for (let ink = 0; ink < 3; ink++) {
      const own = bare[at + ink]!;
      worn[at + ink] = (coat ? own + (coat[ink]! * light - own) * painted : own) * lit;
    }
  }
  return worn;
}

/** The pixels of `slot` on a sheet `across` pixels wide. */
export function cut(sheet: Uint8ClampedArray, across: number, { x, y, w, h }: Slot): Uint8ClampedArray {
  const tile = new Uint8ClampedArray(w * h * 4);
  for (let row = 0; row < h; row++) {
    const from = ((y + row) * across + x) * 4;
    tile.set(sheet.subarray(from, from + w * 4), row * w * 4);
  }
  return tile;
}

/** A tile of `w` by `h` pixels with its edge repeated `gutter` pixels out on every side. */
export function guttered(tile: Uint8ClampedArray, w: number, h: number, gutter: number): ImageData {
  const image = new ImageData(w + 2 * gutter, h + 2 * gutter);
  const held = (at: number, most: number) => Math.min(most - 1, Math.max(0, at - gutter));
  for (let y = 0; y < image.height; y++)
    for (let x = 0; x < image.width; x++) {
      const from = (held(y, h) * w + held(x, w)) * 4;
      image.data.set(tile.subarray(from, from + 4), (y * image.width + x) * 4);
    }
  return image;
}
