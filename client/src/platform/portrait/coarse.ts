// The portraits' big pixels: a finished face is read back in blocks of two by two, each one flat colour.

const BLOCK = 2;
/** What the eyes are painted with: their lit and shaded whites, and the pupil. */
export const eye = { lit: '#ecdbc0', shaded: '#bca38b', pupil: '#121215' } as const;

const packed = (hex: string) =>
  (0xff000000 |
    (parseInt(hex.slice(5), 16) << 16) |
    (parseInt(hex.slice(3, 5), 16) << 8) |
    parseInt(hex.slice(1, 3), 16)) >>>
  0;
const [whites, pupil] = [[packed(eye.lit), packed(eye.shaded)], packed(eye.pupil)];
/** How light a packed colour is. A clear pixel is darker than any, so no half block sticks out of a head. */
const light = (rgba: number) => (rgba >>> 24 ? (rgba & 255) * 3 + ((rgba >> 8) & 255) * 6 + ((rgba >> 16) & 255) : -1);

/** Flattens each block of a `width`-wide picture, one packed colour a pixel, to its commonest colour, or the darkest
 *  of those that tie. An eye is thinner than a block: its white is kept where its lower row shows it with no pupil. */
export function coarsen(pixels: Uint32Array, width: number): void {
  for (let top = 0; top < pixels.length; top += width * BLOCK) {
    for (let left = top; left < top + width; left += BLOCK) {
      const low = [pixels[left + width]!, pixels[left + width + 1]!];
      const block = [pixels[left]!, pixels[left + 1]!, ...low];
      const count = (rgba: number) => block.filter((each) => each === rgba).length;
      const white = low.includes(pupil) ? undefined : low.find((rgba) => whites.includes(rgba));
      const flat = white ?? block.reduce((a, b) => ((count(b) - count(a) || light(a) - light(b)) > 0 ? b : a));
      for (const place of [left, left + 1, left + width, left + width + 1]) pixels[place] = flat;
    }
  }
}
