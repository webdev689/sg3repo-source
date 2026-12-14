// What a body is in the page: its numbers in the walker's layout, exact, as combat steps it (`combat.ts`) and as the
// room sends it, and what it reads as: where its feet are, the way it faces, its speed and its pose.

import {
  BODY_CROUCHED,
  BODY_EYE,
  BODY_FACING,
  BODY_POSE,
  BODY_PROGRESS,
  BODY_SPEED,
  BODY_X,
  BODY_Y,
  BODY_Z,
  POSES,
  STANDING,
} from '../../../generated/messages/ts/walkerLayout.ts';

/** A body's numbers in the walker's layout, exact: `BODY_FLOATS` of them, which a fighter's arms may follow
 *  (`combat.ts`). Read one with `readBody`. */
export type Body = Float64Array;

/** A block of the course: its footprint (x east, y south, metres), its top, and its underside, at the ground for a
 *  block standing on it, over it for a slab a body walks under. */
export interface Block {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly top: number;
  readonly bottom: number;
}

/** How a body shows, by the move the forge draws for it. */
export type Pose = (typeof POSES)[number];

/** What a body reads as: its feet (x east, y south, z up), the way it faces, its speed along the ground, its pose,
 *  how far it is through a mantle or a vault (0 to 1), its eye over its feet, and whether it is crouched. */
export interface Reading {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facing: number;
  readonly speed: number;
  readonly pose: Pose;
  readonly progress: number;
  readonly eye: number;
  readonly crouched: boolean;
}

/** Where a body's feet are: x east, y south, z up, metres. */
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Where `body`'s feet are. */
export const placeOf = (body: Body): Place => ({ x: body[BODY_X] ?? 0, y: body[BODY_Y] ?? 0, z: body[BODY_Z] ?? 0 });

/** `body` with its feet at `place`, all else as it is: a new body. */
export function placedAt(body: Body, place: Place): Body {
  const placed = Float64Array.from(body);
  [placed[BODY_X], placed[BODY_Y], placed[BODY_Z]] = [place.x, place.y, place.z];
  return placed;
}

/** A body standing settled with its feet at (x, y, z), facing `facing`, so a jump lifts it at once. */
export function standingAt(x: number, y: number, z: number, facing: number): Body {
  const body = Float64Array.from(STANDING);
  [body[BODY_X], body[BODY_Y], body[BODY_Z], body[BODY_FACING]] = [x, y, z, facing];
  return body;
}

/** What `body` reads as. */
export function readBody(body: Body): Reading {
  const number = (index: number): number => body[index] ?? 0;
  return {
    x: number(BODY_X),
    y: number(BODY_Y),
    z: number(BODY_Z),
    facing: number(BODY_FACING),
    speed: number(BODY_SPEED),
    pose: POSES[number(BODY_POSE)] ?? 'idle',
    progress: number(BODY_PROGRESS),
    eye: number(BODY_EYE),
    crouched: number(BODY_CROUCHED) > 0.5,
  };
}
