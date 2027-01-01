// Union service dress: a navy coat under a short cape in the Union's own enamel, on the commander's rig and on the
// crew's figure alike. The sigil fills the plastron and the cape's back. Every stitch belongs to the cloth, so an
// arm, a rifle or a turn of the body covers it as it covers any other seam.
import type { Sigil } from '../../../shared/union/types.ts';
import { colour, palette } from './cloth.ts';
import { sigilColors, sigilGrid } from './unionSigil.ts';

const { abs, round } = Math;
const navy = palette('070b14 0c1422 142132 1c2e44 263f58 32536f 44698a 6d90ac a3bfd2');
const web = palette('090a0e 12151c 1b2029 262c36 333a45 48505a 6a727a 99a0a4');
const boots = palette('06070b 101219 181c24 212834 313946 4a5665 71808e 96a1ac');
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
function embroidery(mark: Sigil, inks: string[]) {
  // Dark cloth sits below the raised metal threads, even on pale or silver fields.
  const threads = inks.map((ink, index) => {
    if (!index) return;
    if (index === 2 || index === 6) return dyed(ink, [0.88, 0.78, 0.68, 0.57, 0.45, 0.29, 0.14]);
    return dyed(ink, [0.75, 0.57, 0.39, 0.19, 0]);
  });
  const grid = sigilGrid(mark);
  const from = 3;
  return grid.slice(from, -from).flatMap((row) => [...row.slice(from, -from)].map((ink) => threads[Number(ink)]));
}

const metalOf = (mark: Sigil, inks: string[]) => (mark.metal ? [1, 7, 4, 8, 3, 5].map((index) => inks[index]!) : brass);

/** The coat's inks for a portrait, whose strokes take one colour each: the cape from shade to light, then its metal. */
export function unionInks(mark: Sigil) {
  const css = (ink: number) => `rgb(${ink & 255},${(ink >> 8) & 255},${(ink >> 16) & 255})`;
  const inks = sigilColors(mark);
  const cape = dyed(inks[2]!, [0.55, 0.23, -0.16]).map(css);
  const metal = metalOf(mark, inks);
  return { cape, inlay: mark.pattern ? inks[6]! : cape[0]!, metal: [metal[2]!, metal[4]!], device: inks[5]! };
}

/** The garment cut for one sigil, once an outfit and never once a frame. Torso rows run from the collar at 24 through
 *  the belt at 40 to the hem, and sleeves in the joints' own steps. */
export function unionCoat(mark: Sigil) {
  const inks = sigilColors(mark);
  const enamel = wool(inks[2]!);
  // The second colour shows only on a sigil that shows it.
  const inlay = mark.pattern ? wool(inks[6]!) : enamel;
  const braid = metalOf(mark, inks).flatMap((ink) => dyed(ink, [0]));
  const trim = [braid[0]!, ...braid];
  const device = embroidery(mark, inks);
  return {
    suit: navy,
    legs: web,
    boots,
    hem: 53,
    lining: trim,
    mantle: true,
    cuffs: true,
    boards: trim,
    jacket(x: number, y: number, front: boolean, tone: number, fold: number) {
      const edge = abs(x);
      const shade = tone + fold;
      if (y < 27 && edge < 4) return colour(front && edge > 1 && y === 26 ? enamel : navy, tone - 2);
      if (y === 27 && edge < 6) return colour(braid, tone - (edge === 5 ? 0 : 1.8));
      if (front && y < 39) {
        if (edge < 6 && y > 27) return colour(device[(y - 27) * 13 + x + 6] ?? enamel, shade);
        if (edge === 6 && y > 27) {
          if (y === 29 || y === 37) return colour(braid, tone + 0.3);
          return colour(navy, tone - 2);
        }
        if (y < 31) return colour(enamel, shade);
        return y === 31 ? colour(braid, tone - 1.2) : colour(navy, shade - 0.4);
      }
      // The cape falls to a point over the belt. Reverse the cloth's X so the device reads from behind.
      const tip = front ? 0 : 44 - round(edge * 0.55);
      if (y < tip) {
        const stitch = y > 27 && edge < 7 ? device[(y - 28) * 13 + 6 - x] : undefined;
        if (stitch) return colour(stitch, shade - 0.2);
        return colour(y === tip - 1 ? inlay : enamel, shade - (edge === 7 ? 1.5 : 0.2));
      }
      if (y === tip) return colour(braid, tone - 1.2);
      if (y < 42) {
        // Enamel clasp, leather keepers and the shadow beneath the belt.
        if (front && edge < 2) {
          if (!edge && y === 40) return colour(enamel, tone - 1);
          return colour(braid, tone - (y - 39) * 1.6);
        }
        if (edge === 4) return colour(hide, tone + (y === 39 ? 0.6 : -0.9));
        return colour(hide, tone - (y === 40 ? 1.2 : 3.2));
      }
      if (front) {
        // The turned skirts open over a second facing picked out in the Union's inlay.
        const turned = 1.2 + (y - 42) * 0.4;
        if (edge < turned) return colour(enamel, shade - 0.4);
        if (edge < turned + 1) return colour(inlay, tone - 1.2);
        if (edge === 5 && y === 44) return colour(braid, tone - 0.8);
        if (edge >= 4 && y === 43 + round((edge - 4) / 2)) return colour(navy, tone - 2.4);
      } else {
        // The raised pleats meet below the cape and flare into a centre vent.
        if (y === tip + 1) return colour(navy, tone - 2.4);
        const pleat = 2 + round((y - 44) * 0.32);
        if (edge === pleat) return colour(navy, tone - 2);
        if (edge === pleat + 1) return colour(navy, tone + 0.55);
        if (y >= 47 && edge <= (y - 47) * 0.5) return colour(inlay, tone - (edge ? 1 : 2.5));
        if (!edge) return colour(navy, tone - 1.7);
      }
      // Narrow side panel under the cuff. Both halves join on the outer seam in profile.
      if (edge >= 7) {
        if (y === 46 || y === 51) return colour(braid, tone - 1.4);
        if (y > 46 && y < 51) return colour(edge === 7 ? inlay : enamel, shade - 0.25);
      }
      return colour(navy, shade - 0.35);
    },
    trousers(_side: number, row: number, across: number, out: number, front: number, low: boolean, tone: number) {
      if (low) {
        // A folded gaiter meets the boot. The short strap and stud wrap round to the outside.
        if (row === 6) return colour(out > 0.65 ? braid : hide, tone - 1.8);
        if (row >= 5) return colour(boots, tone - (row === 5 ? 0.8 : 2.4));
        if (front > 0.25 && abs(across) < 0.8)
          return colour(navy, tone - (row === 3 ? 2.2 : row === 1 && abs(across) < 0.45 ? -0.4 : 0.4));
      }
      return out > 0.95 ? colour(inlay, tone - 2) : colour(web, tone - 1);
    },
    sleeve(_side: number, row: number, across: number, tone: number) {
      // Cap seam, inset stripe, and a pointed binding over the upper arm.
      const rim = abs(across) < 0.4 ? 4 : 3;
      if (row < rim - 1) return colour(enamel, tone + (row === 0 ? -0.7 : 0.4));
      if (row === rim - 1) return colour(inlay, tone - 1.4);
      if (row === rim) return colour(braid, tone - 1);
      return colour(navy, tone - (row === rim + 1 ? 2 : 0.5));
    },
    forearm(_side: number, row: number, across: number, tone: number) {
      if (row < 6) return colour(navy, tone - (row === 5 ? 2.2 : 0.5));
      if (row === 6) return colour(braid, tone - 0.5);
      if (row === 8 && abs(across) < 0.23) return colour(braid, tone - 0.6);
      return colour(row === 7 || row === 10 ? inlay : enamel, tone - 0.3);
    },
  };
}
