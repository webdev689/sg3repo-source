import { plus, scaled, type V, type View } from './raumPath.ts';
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
