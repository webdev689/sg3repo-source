// The gunner sees the fitted barrel in the glass. The room keeps the full-size gun in the field.
import { dot, mul, norm } from '../ordnance/kit.ts';
import type { Camera, Point } from '../render/g.ts';
import { basis } from '../render/geometry.ts';
import { cl } from './kit.ts';
import { compose, move, tilt, turn, type Axes } from './pantherRig.ts';

// Distance across and down from the reticle in half-screen heights, and the angle back to the sill.
// The short launcher needs a steeper view over its breech. The Panther looks past the side of its jacket.
const FIT = {
  cannon: [0.16, 0.3, 0.05, 0.14],
  auto: [0.15, 0.28, 0.05, 0.18],
  launcher: [0.36, 0.34, 0.2, 0.6],
  roof: [0.43, 0.34, 0.15, 0.14],
} as const;

/** One uniform scale keeps the visible tube, collars and flash inside the vehicle’s clearance. */
export const SIGHT_SCALE = 0.14;

export function barrelSight(cam: Camera, arms: keyof typeof FIT, world: Axes, bore: number, recoil: number) {
  const { R, U, F, scale } = basis(cam);
  const frame: Axes = [mul(R, SIGHT_SCALE), mul(U, SIGHT_SCALE), mul(F, -SIGHT_SCALE)];
  const [across, down, toe, rise] = FIT[arms];
  const zoom = cl((scale - 1.65) / 1.95);
  const depth = 0.68 * bore + 0.36 * scale + (arms === 'launcher' ? 0.05 : 0.21);
  const span = depth / scale;
  // Hold the trunnion steady through recoil. As the instruments slide away, look farther along the tube.
  const eye: Point = [cam.x, cam.y, cam.z];
  const tip = move(frame, [across * span, -(down + 0.12 * zoom) * span, -depth], eye);
  const rest = compose(frame, compose(turn(-toe), tilt(rise)));
  const joint = move(rest, [0, 0, bore], tip);
  // A little of the real lag in the rolled sight basis, continuous across a full revolution.
  const back = norm(world[2]);
  const yaw = -toe - 0.045 * dot(back, R);
  const pitch = rise - 0.036 * dot(back, U);
  const gun = compose(frame, compose(turn(yaw), tilt(pitch)));
  const slide = move(gun, [0, 0, recoil], joint);
  return { gun, joint, slide, muzzle: move(gun, [0, 0, -bore], slide), way: mul(gun[2], -1 / SIGHT_SCALE) };
}
