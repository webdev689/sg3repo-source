// The gun pivots at the walker's elbow. Seen from inside, its socket is fixed to the lower right
// of the canopy, even when the room lowers the sight under a deck or the turret trails the look.
import { compose, move, tilt, turn, type Axes } from '../field/pantherRig.ts';
import { dot, mul } from '../ordnance/kit.ts';
import type { Camera, Point } from '../render/g.ts';
import { basis } from '../render/geometry.ts';

/** One recoil stroke for the world rig and the pilot's view of it. */
export function stroke(gun: Axes, joint: Point, kick: number, slide: number, bore: number) {
  const cradle = move(gun, [0, 0, kick], joint);
  const barrelAt = move(gun, [0, 0, slide], cradle);
  return { gun, cradle, barrelAt, muzzle: move(gun, [0, 0, -bore], barrelAt) };
}

// A uniform near-field scale keeps the assembly inside the hull's footprint, clear of nearby cover.
// The real muzzle, firing solution, lighting and other players' view all stay in world metres.
export const CANOPY_SCALE = 0.09;
export function canopyGun(cam: Camera, world: Axes, kick: number, slide: number, bore: number) {
  const { R, U, F, scale } = basis(cam);
  const frame: Axes = [mul(R, CANOPY_SCALE), mul(U, CANOPY_SCALE), mul(F, -CANOPY_SCALE)];
  const eye: Point = [cam.x, cam.y, cam.z];
  // The optic zooms past the receiver. Carry the socket below the sill even on a square viewport.
  const depth = 1.68 * scale;
  const joint = move(frame, [1.83, -1.24, -depth], eye);
  const shoulder = move(frame, [2.36, -2.8, -depth * 0.69], eye);
  // Preserve a bounded amount of actual traverse in the optic's rolled basis. Never wrap across
  // the picture on a turn through north. The impact mark still shows the full ballistic offset.
  const yaw = -0.066 - 0.11 * dot(world[2], R);
  const pitch = 0.044 - 0.068 * dot(world[2], U);
  const gun = compose(frame, compose(turn(yaw), tilt(pitch)));
  return { ...stroke(gun, joint, kick, slide, bore), shoulder };
}
