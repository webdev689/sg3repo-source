// What the testground asks of the walker that moves its figure: a body set down on the course, stepped a tick at a
// time with the controls held, read back as where it stands and how it shows. The walker's own wrapper answers it;
// the stand-in here only walks the flat, for a page run before the walker is in.

/** How the body shows, as the walker names it: on its feet, in the air, landing, or going over a lip. */
export type Pose =
  | 'standing'
  | 'walking'
  | 'running'
  | 'crouching'
  | 'crouch_walking'
  | 'rising'
  | 'falling'
  | 'landing'
  | 'mantling'
  | 'vaulting';

/** A block of the course: its footprint's west, north, east and south edges, its top and its underside, metres. */
export interface Block {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly top: number;
  readonly bottom: number;
}

/** What is held for a tick: forward and sideways from where the view looks (each -1 to 1), the look's bearing
 *  (radians clockwise from north), and whether the run, the crouch and the jump are held. */
export interface Steer {
  readonly forward: number;
  readonly sideways: number;
  readonly yaw: number;
  readonly run: boolean;
  readonly crouch: boolean;
  readonly jump: boolean;
}

/** The body as it stands after a tick: its feet (x east, y south, z up), its facing, its speed along the ground and
 *  up, how it shows, how far through a mantle or a vault (0 to 1), and its eye over its feet. */
export interface Walked {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly facing: number;
  readonly speed: number;
  readonly rising: number;
  readonly pose: Pose;
  readonly progress: number;
  readonly eye: number;
}

/** A walker: stepped one tick with what is held, it answers where the body is now. */
export interface Walker {
  step(steer: Steer): Walked;
}

/** Makes a walker standing at `start` facing `facing`, among `blocks`. */
export type MakeWalker = (start: readonly [number, number, number], facing: number, blocks: readonly Block[]) => Walker;

/** The stand-in's paces and eye, the walker's own numbers, so the page looks as it will. */
const WALK = 4.43;
const RUN = 7.59;
const CROUCH = WALK / 2;
const EYE = 1.7;
const CROUCHED_EYE = 0.9;
const RUNNING_ABOVE = 5.5;

/** A stand-in for the walker, for a page run before the walker's wrapper is in: it walks, runs and crouches on the
 *  flat at the walker's paces, and stops at a block's side; it never jumps, mantles or vaults. */
export function standInWalker(tick: number): MakeWalker {
  return (start, facing, blocks) => {
    let [x, y] = start;
    let turned = facing;
    return {
      step: (steer) => {
        const [forward, sideways] = [clamp(steer.forward), clamp(steer.sideways)];
        const length = Math.hypot(forward, sideways);
        const pace = steer.crouch ? CROUCH : steer.run ? RUN : WALK;
        const [north, east] = length > 0 ? [forward / Math.max(1, length), sideways / Math.max(1, length)] : [0, 0];
        const [sin, cos] = [Math.sin(steer.yaw), Math.cos(steer.yaw)];
        const [moveX, moveY] = [(north * sin + east * cos) * pace, (-north * cos + east * sin) * pace];
        const [wasX, wasY] = [x, y];
        [x, y] = outOfBlocks(x + moveX * tick, y + moveY * tick, blocks);
        const speed = Math.hypot(x - wasX, y - wasY) / tick;
        if (length > 0) turned = Math.atan2(moveX, -moveY);
        const moving = speed > 1e-3;
        const pose: Pose = steer.crouch
          ? moving
            ? 'crouch_walking'
            : 'crouching'
          : !moving
            ? 'standing'
            : speed > RUNNING_ABOVE
              ? 'running'
              : 'walking';
        return {
          x,
          y,
          z: 0,
          facing: turned,
          speed,
          rising: 0,
          pose,
          progress: 0,
          eye: steer.crouch ? CROUCHED_EYE : EYE,
        };
      },
    };
  };
}

const clamp = (axis: number) => Math.max(-1, Math.min(1, Number.isFinite(axis) ? axis : 0));

/** How near a block's side the stand-in's middle comes. */
const RADIUS = 0.35;

/** (x, y) pushed out of each block it stands in, to the nearest side. */
function outOfBlocks(x: number, y: number, blocks: readonly Block[]): [number, number] {
  for (const block of blocks) {
    const [west, east] = [x - (block.minX - RADIUS), block.maxX + RADIUS - x];
    const [north, south] = [y - (block.minY - RADIUS), block.maxY + RADIUS - y];
    if (block.bottom > 0 || Math.min(west, east, north, south) <= 0) continue;
    const least = Math.min(west, east, north, south);
    if (least === west) x = block.minX - RADIUS;
    else if (least === east) x = block.maxX + RADIUS;
    else if (least === north) y = block.minY - RADIUS;
    else y = block.maxY + RADIUS;
  }
  return [x, y];
}
