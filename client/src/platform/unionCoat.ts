// Union service dress: a navy coat under a short cape in the Union's own enamel, on the commander's rig and on the
// crew's figure alike. The sigil fills the plastron and the cape's back. Every stitch belongs to the cloth, so an
// arm, a rifle or a turn of the body covers it as it covers any other seam.
import type { Sigil } from '../../../shared/union/types.ts';
import { colour, palette } from './cloth.ts';
import { sigilColors, sigilGrid } from './unionSigil.ts';

const { abs, round } = Math;
const navy = palette('070b14 0c1422 142132 1c2e44 263f58 32536f 44698a 6d90ac a3bfd2');
const web = palette('090a0e 12151c 1b2029 262c36 333a45 48505a 6a727a 99a0a4');
const hide = palette('100b0d 211713 37201b 523226 774c32 996840 bc915c');
const brass = ['#3d2619', '#6b4226', '#9a6a38', '#cf9f5e', '#f2d08a', '#fff3c4'];
const shadow = '#0c1428',
  sunlight = '#fff2d6';

const channels = (ink: string) => [1, 3, 5].map((from) => parseInt(ink.slice(from, from + 2), 16));
/** A ramp out of one ink: each step is that much of the way to the shadow, or to the sunlight where it is negative. */
function dyed(ink: string, steps: readonly number[]) {
  const own = channels(ink);
  return steps.map((part) => {
    const goal = channels(part < 0 ? sunlight : shadow);
    const [red, green, blue] = own.map((value, index) => Math.round(value + (goal[index]! - value) * abs(part)));
    return (0xff000000 | (blue! << 16) | (green! << 8) | red!) >>> 0;
  });
}
const wool = (ink: string) => dyed(ink, [0.84, 0.7, 0.52, 0.32, 0.13, 0, -0.3, -0.55]);

/** The middle of the sigil, a stitch for each pixel, so its device never loses a line to a smaller size. Each stitch
 *  has its own ramp, and sinks into a fold with the cloth around it. */
function stitched(mark: Sigil, size: number) {
  const threads = sigilColors(mark).map((ink, index) => (index ? dyed(ink, [0.66, 0.5, 0.32, 0.14, 0]) : undefined));
  const from = (19 - size) / 2;
  return sigilGrid(mark)
    .slice(from, from + size)
    .flatMap((row) => [...row.slice(from, from + size)].map((ink) => threads[Number(ink)]));
}

const metalOf = (mark: Sigil) => (mark.metal ? [1, 7, 4, 8, 3, 5].map((index) => sigilColors(mark)[index]!) : brass);

/** The coat's inks for a portrait, whose strokes take one colour each: the cape from shade to light, then its metal. */
export function unionInks(mark: Sigil) {
  const css = (ink: number) => `rgb(${ink & 255},${(ink >> 8) & 255},${(ink >> 16) & 255})`;
  const cape = dyed(sigilColors(mark)[2]!, [0.4, 0.14, -0.22]).map(css);
  const metal = metalOf(mark);
  return { cape, metal: [metal[2]!, metal[4]!], device: sigilColors(mark)[5]! };
}

/** The garment cut for one sigil, once an outfit and never once a frame. Torso rows run from the collar at 24 through
 *  the belt at 40 to the hem, and sleeves in the joints' own steps. */
export function unionCoat(mark: Sigil) {
  const inks = sigilColors(mark);
  const enamel = wool(inks[2]!);
  // The second colour shows only on a sigil that shows it.
  const inlay = mark.pattern ? wool(inks[6]!) : enamel;
  const braid = metalOf(mark).flatMap((ink) => dyed(ink, [0]));
  const chest = stitched(mark, 11),
    back = stitched(mark, 13);
  return {
    suit: navy,
    legs: web,
    boots: web,
    hem: 53,
    lining: braid,
    mantle: true,
    cuffs: true,
    boards: [braid[0]!, ...braid],
    jacket(x: number, y: number, front: boolean, tone: number, fold: number) {
      const edge = abs(x);
      const shade = tone + fold;
      if (y < 27 && edge < 4) return colour(front && edge > 1 && y === 26 ? enamel : navy, tone - 2);
      if (y === 27 && edge < 5) return colour(braid, tone - 1);
      if (front && y < 39) {
        if (edge < 6 && y > 27) return colour(chest[(y - 28) * 11 + x + 5] ?? enamel, shade);
        if (edge === 6 && y > 27) return colour(braid, tone - (y % 3 ? 1.9 : -0.4));
        if (y < 31) return colour(enamel, shade);
        return y === 31 ? colour(braid, tone - 1.2) : colour(navy, shade - 0.4);
      }
      // The cape falls to a point over the belt. Reverse the cloth's X so the device reads from behind.
      const tip = front ? 0 : 44 - round(edge * 0.55);
      if (y < tip) {
        const stitch = y > 27 && edge < 7 ? back[(y - 28) * 13 + 6 - x] : undefined;
        return colour(stitch ?? enamel, shade - 0.2);
      }
      if (y === tip) return colour(braid, tone - 0.8);
      if (y < 42) {
        if (front && edge < 2) return colour(braid, tone - (y === 40 ? 0 : 1.4));
        return colour(hide, tone - (y === 40 ? 0.6 : 2.6));
      }
      if (front) {
        // Skirts buttoned back on their own lining.
        const turned = 1.2 + (y - 42) * 0.4;
        if (edge < turned) return colour(enamel, shade - 0.8);
        if (edge < turned + 1) return colour(braid, tone - 1.9);
      } else {
        if (edge === 0) return colour(navy, tone - 2.4);
        if (edge === 3) return colour(navy, tone - 1.6);
      }
      return colour(navy, shade - 0.35);
    },
    trousers: (
      _side: number,
      _row: number,
      _across: number,
      out: number,
      _front: number,
      _low: boolean,
      tone: number,
    ) => (out > 0.95 ? colour(inlay, tone - 2) : colour(web, tone - 1)),
    sleeve: (_side: number, row: number, _across: number, tone: number) =>
      row < 4 ? colour(enamel, tone + 0.4) : row === 4 ? colour(braid, tone - 0.7) : colour(navy, tone - 0.5),
    forearm: (_side: number, row: number, _across: number, tone: number) =>
      row < 6 ? colour(navy, tone - 0.5) : row === 6 ? colour(braid, tone) : colour(enamel, tone - 0.3),
  };
}
