// What each faction's Starfarers wear on a mission: the uniform of Sol Court's figures and of the soldiers in the
// field, cut for the crew's own rig. Every patch sits in the garment's own coordinates, as the militia's does, so it
// stays on its panel through all eight views and every clip.
import { factions } from '../../../../shared/crew/portrait.ts';
import type { Sigil } from '../../../../shared/union/types.ts';
import { attireFrom, defaults } from '../../../../shared/crew/look.ts';
import { colour, palette } from '../../platform/cloth.ts';
import { unionCoat } from '../../platform/unionCoat.ts';
import { courtWear } from './courtWear.ts';
import { militia } from './militia.ts';

/** A set of clothes: how each panel is painted, and the ramps the blade's finished cels are recoloured with. */
export interface Garment extends Pick<typeof militia, 'jacket' | 'trousers'> {
  readonly suit: readonly number[];
  readonly legs: readonly number[];
  readonly boots?: readonly number[];
  /** Cut in native rows. A long coat uses the Envoy's moving hem and opens onto its lining. */
  readonly hem?: number;
  readonly lining?: readonly number[];
  readonly padded?: boolean;
  /** Shoulder boards in the service's brass, or in a metal of their own. */
  readonly boards?: boolean | readonly number[];
  readonly mantle?: boolean;
  /** Deep turned-back cuffs that stand out from the wrist. */
  readonly cuffs?: boolean;
  sleeve(side: number, j: number, u: number, tone: number, skin: readonly number[]): number;
  forearm(side: number, j: number, u: number, tone: number, skin: readonly number[]): number;
}
const { abs, round } = Math;

const khaki = palette('151210 27241f 3b362e 504839 65594b 766954 8a7c66 a39580 bcae97');
const carrier = palette('0b0a09 151210 1d1b17 24211c 2d2923 3b362e 4c463b 625a4a');
const red = palette('3a0d0d 641716 8b2522 b03a30 d0574a');
const hide = palette('0a0a09 10100e 181714 211f1b 2d2923 3b362e 4c463b');
const blue = palette('0a1230 0d1b3f 142a5e 1f3a80 2b4fa5 3a66c4 5a87dc 8fb2ee');
const slate = palette('090d11 13161a 1b1f23 2a2e32 3a3d41 4c4f52 62666a 7d8286');
const amber = palette('5d3c08 93620a c68706 f0b323 ffd65a');
const green = palette('06180e 032f1d 074420 105930 20643b 247a43 35985a 5cbd7c');
const cream = palette('6f5733 a88a5c ceb78d e8d4ad fff4d2');
const umber = palette('0d0709 161012 201a1c 2f292b 3c3638 4a4446 5d5658 746c6c');
const violet = palette('1c1832 2a2443 342c52 4c3f6c 675284 7c659b 8f76ab b39ccb');
const silver = palette('30333d 40434e 696d76 878e96 b5b8b8 e3e3df f4f4ef');
const navy = palette('0b0d12 101218 181a22 21242e 30333d 40434e 515561 696d76');

/** A shirt with bare arms under a dark plate carrier, and khaki trousers. */
const crimson: Garment = {
  suit: carrier,
  legs: khaki,
  boots: hide,
  jacket(x, y, front, tone, fold) {
    const edge = abs(x);
    if (y > 41) return colour(khaki, tone + fold - (y === 42 ? 1.4 : 0.3));
    if (y < 28 || (edge > 6 && y < 38)) return colour(khaki, tone + fold - (y < 28 && edge < 4 ? 1.5 : 0));
    if (y >= 38) return colour(carrier, tone - (y === 38 || y === 41 ? 4 : 2.3) + (front && edge < 2 ? 1.6 : 0));
    // Two straps over the shirt, then the plate.
    if (y < 30) return edge >= 2 && edge <= 5 ? colour(carrier, tone - 1) : colour(khaki, tone + fold - 0.8);
    if (y === 31 && (front ? x >= 2 && x <= 4 : edge <= 1)) return colour(red, tone - 1.4);
    if (y === 30 || edge === 6) return colour(carrier, tone - 3.4);
    // Webbing across the plate, with three pouches under it.
    if (y >= 35) return colour(carrier, tone - (edge === 2 || y === 35 ? 3 : y === 36 ? 0 : 1.1));
    return colour(carrier, tone + fold - (y % 2 ? 1.9 : 0.6));
  },
  trousers: (side, j, u, out, front, low, tone) =>
    // A bellows pocket on the outside of each thigh.
    !low && j > 3 && j < 10 && out > 0.35
      ? colour(khaki, tone - (j === 4 || j === 9 || out < 0.5 ? 2.2 : 0.2))
      : colour(khaki, tone + (low && j < 5 && front > 0.4 && abs(u) < 0.8 ? 0.5 : 0) - (side === 1 ? 0.2 : 0)),
  sleeve: (side, j, u, tone, skin) =>
    j < 5
      ? j === 2 && side === 1 && abs(u) < 0.5
        ? colour(red, tone - 1.2)
        : colour(khaki, tone - (j === 4 ? 1.6 : 0))
      : colour(skin, 2.4 + tone - (j === 5 ? 1.2 : 0)),
  forearm: (_side, j, _u, tone, skin) => (j > 7 ? colour(hide, tone - 0.4) : colour(skin, 2.4 + tone)),
};

/** A blue mantle and greaves over a grey suit, with a yellow strap. */
const jovian: Garment = {
  suit: slate,
  legs: slate,
  boots: blue,
  jacket(x, y, front, tone, fold) {
    const edge = abs(x);
    if (y > 41) return colour(slate, tone + fold - 0.7);
    if (y >= 38) return colour(slate, tone - (y === 38 || y === 41 ? 4 : front && edge < 2 ? 0 : 2.4));
    const strap = x + 32 - y;
    if (front && y >= 30 && abs(strap) <= 1 && edge < 6) return colour(amber, tone - 1.2 - (strap === 1 ? 1.5 : 0));
    const hem = front ? 31 - round(edge * 0.2) : 32 - round(edge * 0.15);
    if (!front && y === hem - 1 && edge <= 1) return colour(amber, tone - 0.8);
    if (y <= hem) return colour(blue, tone + fold - (y === hem ? 2.2 : y < 28 && edge < 5 ? 2 : 0));
    if (!front && (edge === 4 || (edge < 4 && y === 35))) return colour(slate, tone + 1.3);
    return colour(slate, tone + fold - (edge < 5 ? 2.1 : 0.5));
  },
  trousers: (side, j, u, out, front, low, tone) =>
    low ? guard(j, u, front, tone, blue, blue, slate) : pocketed(j, out, side, tone, slate),
  sleeve: (side, j, u, tone) =>
    j < 5
      ? side === 1 && j >= 2 && j <= 3 && abs(u) < 0.36
        ? colour(amber, tone - 1)
        : colour(blue, tone - (j === 4 ? 2 : -0.4))
      : colour(slate, tone + (j === 6 ? 0.8 : 0)),
  forearm: (_side, j, u, tone) =>
    j === 7 && abs(u) < 0.6 ? colour(amber, tone - 1.3) : colour(slate, tone - (j > 6 ? 2 : 0.2)),
};

/** A green breastplate with two cream chevrons, and green greaves. */
const saturnian: Garment = {
  suit: green,
  legs: umber,
  boots: umber,
  jacket(x, y, front, tone, fold) {
    const edge = abs(x);
    if (y > 41) return colour(umber, tone + fold - 0.5);
    if (y >= 38)
      return colour(y === 39 && edge < 2 && front ? amber : green, tone - (y === 38 || y === 41 ? 3.6 : 1.8));
    if (front) {
      const row = y - round((6 - edge) * 0.5);
      if (edge < 7 && (row === 28 || row === 32)) return colour(cream, tone - (edge === 6 ? 1.7 : 0.5));
      if (edge < 7 && (row === 29 || row === 33)) return colour(green, tone - 2.6);
      if (y === 36 && edge === 5) return colour(amber, tone - 1.4);
    } else {
      if (edge < 2 && y > 31) return colour(umber, tone - (y % 2 ? 3 : 1.2));
      if ((edge === 3 || edge === 4) && (y === 33 || y === 35)) return colour(cream, tone - 1);
    }
    return colour(green, tone + fold - (y < 28 && edge < 5 ? 2 : edge > 6 ? 0 : 0.6));
  },
  trousers: (side, j, u, out, front, low, tone) =>
    low ? guard(j, u, front, tone, green, amber, umber) : pocketed(j, out, side, tone, umber),
  sleeve: (_side, j, _u, tone) =>
    j < 6 ? colour(green, tone + (j === 5 ? -2 : 0.2)) : colour(umber, tone - (j === 6 ? 1.4 : 0)),
  forearm: (_side, j, u, tone) =>
    j > 2 && j < 8 && u > -0.5 ? colour(green, tone - (j === 3 || j === 7 ? 1.7 : 0)) : colour(umber, tone - 0.8),
};

/** A violet tabard edged in silver with a gold star, silver shoulders and violet greaves over navy. */
const dorset: Garment = {
  suit: violet,
  legs: navy,
  boots: navy,
  jacket(x, y, front, tone, fold) {
    const edge = abs(x);
    if (y > 41) return colour(navy, tone + fold - 0.2);
    if (y >= 38) return colour(navy, tone - (y === 38 || y === 41 ? 4 : front && edge < 2 ? -0.6 : 2));
    // The tabard's lower edge falls to a point in front, and runs round behind.
    const hem = front ? 37 - edge : 36 - round(edge * 0.25);
    if (edge < 6 && y === hem) return colour(silver, tone - (edge > 3 ? 1.6 : 0.2));
    if (edge < 6 && y < hem) {
      if (front && ((x === 2 && y >= 29 && y <= 31) || (y === 30 && x >= 1 && x <= 3))) return colour(cream, tone - 1);
      if (!front && edge < 2 && y > 30) return colour(navy, tone - (y % 2 ? 3 : 0.4));
      if (!front && edge === 5) return colour(silver, tone - 1.4);
      return colour(violet, tone + fold - (y < 28 ? 2 : 0.2));
    }
    return colour(navy, tone + fold - (edge > 6 ? 0.4 : 1.2));
  },
  trousers: (side, j, u, out, front, low, tone) =>
    low ? guard(j, u, front, tone, violet, silver, navy) : pocketed(j, out, side, tone, navy),
  sleeve: (_side, j, _u, tone) =>
    j < 4 ? colour(silver, tone - (j === 3 ? 2 : 0.4)) : colour(navy, tone - (j === 4 ? 2 : 0)),
  forearm: (_side, j, u, tone) =>
    j === 5 && u > -0.7 ? colour(silver, tone - 0.8) : colour(j > 5 && j < 9 ? violet : navy, tone - 0.7),
};

/** A greave from the knee down, with a lit rim over it, on the front of a leg in `cloth`. */
function guard(
  j: number,
  u: number,
  front: number,
  tone: number,
  plate: readonly number[],
  rim: readonly number[],
  cloth: readonly number[],
) {
  if (front < 0.15 || j > 7) return colour(cloth, tone - (j > 7 ? 1.8 : 0.4));
  if (j === 1) return colour(rim, tone - 0.6);
  if (j === 4) return colour(plate, tone - 2.6);
  return colour(plate, tone + (j === 2 && abs(u) < 0.5 ? 1.4 : j < 4 ? 0.4 : -0.5));
}

/** A thigh with a slim pocket on its outside. */
const pocketed = (j: number, out: number, side: number, tone: number, cloth: readonly number[]) =>
  colour(cloth, tone - (j > 3 && j < 9 && out > 0.5 ? (j === 4 || j === 8 ? 2 : 0.9) : side === 1 ? 0.2 : 0));

const attires: Readonly<Record<(typeof factions)[number], Garment>> = {
  Crimson: crimson,
  Jovian: jovian,
  Saturnian: saturnian,
  Dorset: dorset,
};
const fatigues: Garment = { ...militia, suit: militia.canvas, legs: militia.ash };

/** The clothes of `outfit` that are painted a panel at a time; nothing for the Commander's own three, which are not.
 *  A Union's sigil puts its service dress over any of them. */
export function garmentOf(outfit: number, mark?: Sigil): Garment | undefined {
  if (mark) return unionCoat(mark);
  if (outfit === defaults.outfit) return fatigues;
  return outfit >= attireFrom ? attires[factions[outfit - attireFrom]!] : courtWear[outfit];
}
