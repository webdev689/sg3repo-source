// The field camera and the Foundry lane see through the same lens, in vertical radians.
import { EYE_FOV } from '../render/geometry.ts';
import { mix } from '../scene/shared.ts';

const SIGHTED = 0.73;

export function sightFov(aim: number, zoom: number, travel = 0) {
  const base = EYE_FOV + travel - aim * 0.35;
  return zoom > 1 ? 2 * Math.atan(mix(Math.tan(base / 2), Math.tan(SIGHTED / 2) / zoom, aim)) : base;
}
