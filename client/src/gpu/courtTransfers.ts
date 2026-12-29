import { shopPoint } from './marketPlan.ts';
import { fade, plus, scaled, type V, type View } from './raumPath.ts';
import type { Rect, ResidentFrame } from './raumData.ts';
import type { ActorCut } from './courtSeat.ts';
import { residentPixel } from './courtSeat.ts';

type Card = (centre: V, across: V, up: V, region: Rect, mat: number, tint: V, normal?: V) => void;
const full: Rect = [-1, -1, 2, 2];
const teal: V = [0.28, 0.887, 1];

/** Clip the original texels, including their shadow, below the live scan plane.
 * Leave the boot pivot in the same place as the full actor. */
export function transferCut(strip: ActorCut, formed: number): ActorCut | null {
  const [x, y, w, h, pivotX, pivotY] = strip;
  const hidden = Math.max(0, pivotY - Math.floor((formed * 1.96) / residentPixel));
  if (hidden >= h) return null;
  return [x, y + hidden, w, h - hidden, pivotX, pivotY - hidden];
}

export function arrivalBeam(cast: readonly ResidentFrame[], cam: View, card: Card, steady: boolean) {
  const { right, up, front } = cam;
  for (const { pose, transfer } of cast) {
    if (transfer === undefined || transfer >= 1 || transfer <= 0) continue;
    const floor: V = [pose.x, 0.06, pose.z];
    const energy = Math.sin(transfer * Math.PI) * (steady ? 0.4 : 1);
    card(floor, [0.76, 0, 0], [0, 0, 0.76], full, 38, [transfer, energy, 0]);
    const scan = plus([pose.x, 0.021 + transfer * 1.96, pose.z], scaled(front, -0.06));
    card(scan, scaled(right, 0.66), scaled(up, 0.035), full, 16, scaled(teal, energy));
    if (steady) continue;
    for (let i = 0; i < 14; i++) {
      const phi = 2.39996 * i;
      const y = 0.4 + 0.48 * (1 + Math.cos(i * 0.35 + 6 * transfer));
      const tip = plus(floor, [0.32 * Math.sin(phi), y, 0.32 * Math.cos(phi)]);
      card(tip, scaled(right, 0.014), [0, y, 0], full, 16, scaled(teal, energy * 0.29));
    }
  }
}

/** A clerk slides a strapped case out for issue, or feeds scrap through
 * the assay die. The illuminated lid sweeps the parcel once before handoff. */
export function packingBench(
  { counter, age, reclaim }: NonNullable<ResidentFrame['packing']>,
  card: Card,
  steady: boolean,
) {
  const slide = steady ? 0.65 : fade(0, 1, age) - fade(2.6, 3.2, age);
  const depth = 0.24 - 0.37 * slide;
  // The shared weigh plate has its receipt at (0, 1.128, -0.13).
  const lip = 1.128;
  const stroke = steady ? 0.5 : fade(0.9, 1.38, age) - fade(1.9, 2.25, age);
  const height = reclaim ? 0.19 - 0.13 * fade(1.08, 1.42, age) : 0.135;
  const tint: V = reclaim ? [0.98, 0.5, 0.19] : [0.35, 0.88, 0.76];
  const steel: V = [0.24, 0.27, 0.32];
  const dark: V = [0.106, 0.122, 0.159];
  const face = (x: number, y: number, z: number) => shopPoint(counter, x, y, depth + z);
  const box = (x: number, y: number, w: number, h: number, length: number, colour: V) => {
    const across: V = [0, 0, w / 2],
      up: V = [0, h / 2, 0],
      deep: V = [length / 2, 0, 0];
    const side = counter < 2 ? -1 : 1;
    for (const edge of [-1, 1]) {
      card(face(x + (w * edge) / 2, y, 0), deep, up, full, 10, colour, [0, 0, side * edge]);
      card(face(x, y, (length * edge) / 2), across, up, full, 10, colour, [side * edge, 0, 0]);
    }
    card(face(x, y + h / 2, 0), across, deep, full, 10, colour);
  };
  box(0, lip + height / 2, 0.48, height, 0.31, steel);
  box(0, lip + height + 0.013, 0.49, 0.026, 0.318, dark);
  for (const side of [-1, 1]) box(side * 0.15, lip + height / 2 + 0.02, 0.031, height + 0.038, 0.328, dark);
  if (reclaim) box(0, lip + 0.27 - stroke * 0.169, 0.26, 0.048, 0.28, steel);
  card(face(0, lip + 0.042, -0.158), [0, 0, 0.064], [0, 0.013, 0], full, 11, tint);
  card(face(0, lip + height + 0.032, stroke * 0.24 - 0.12), [0, 0, 0.119], [0.013, 0, 0], full, 11, tint);
}
