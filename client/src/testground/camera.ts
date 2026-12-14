// Where the testground's view stands and what it sees: in first person at the figure's eye; in third person behind
// and above the head, as far back as the wheel set and no farther than the blocks behind leave room, easing there as
// No Shores' third-person camera does, and aiming over the right shoulder, zoomed. The view widens from third
// person's lens to first person's as the camera comes into the head, and zooms with the sights in first person. The
// view's matrix takes the world (x east, y south, z up) to WebGPU's clip.
import { AIM_PLACE, type AimPlace } from '../platform/testgroundAim.ts';
import type { Block } from '../rules/walker.ts';

/** No Shores' third-person camera: 2 m behind the head and 0.5 m up, 0.2 m a wheel notch, never nearer than 0.8 m or
 *  farther than 10 m, easing about a tenth of a second; and how near a block the camera may come. */
export const CAMERA = { back: 2, up: 0.5, notch: 0.2, nearest: 0.8, farthest: 10, ease: 10, clearance: 0.25 } as const;
/** How tall each view sees: the lens's 50 degrees in third person, 65 in first. */
export const THIRD_FOV = (50 * Math.PI) / 180;
export const FIRST_FOV = (65 * Math.PI) / 180;

/** How far the view is widened, a zoom under 1, as the camera comes into the head (`shown` metres behind it) from the
 *  nearest third person stands, 0.6 m, to first person's 65° at the head: third person keeps the lens's 50° (No
 *  Shores' `widened`). */
export function widened(shown: number): number {
  const first = Math.tan(THIRD_FOV / 2) / Math.tan(FIRST_FOV / 2);
  return first + (1 - first) * Math.min(1, Math.max(0, shown) / (CAMERA.nearest - CAMERA.notch));
}

/** How tall the view sees zoomed `zoom` times from the lens's 50°. */
export const fovOf = (zoom: number): number => 2 * Math.atan(Math.tan(THIRD_FOV / 2) / zoom);

/** How far into each aim the view is: third person's over the shoulder (0 to 1), and first person's zoom at the
 *  sights. */
export interface Aimed {
  readonly third: number;
  readonly firstZoom: number;
}
const UNAIMED: Aimed = { third: 0, firstZoom: 1 };
/** A kick on the view: turned right (`yaw`) and down (`pitch`) about its eye, radians, and moved ahead along its level
 *  look, metres; so the view moves and nothing it looks at. */
export interface Kick {
  readonly yaw: number;
  readonly pitch: number;
  readonly ahead: number;
}
export const STILL: Kick = { yaw: 0, pitch: 0, ahead: 0 };
/** The nearest and farthest the view draws, metres. */
const NEAR = 0.05;
const FAR = 600;

export type Vec3 = readonly [number, number, number];

/** The view as drawn: its eye, its ways (forward, right, up), how tall it sees and the matrix to clip space. */
export interface Seen {
  readonly eye: Vec3;
  readonly forward: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly fov: number;
  readonly matrix: Float32Array;
}

const dot = (one: Vec3, other: Vec3) => one[0] * other[0] + one[1] * other[1] + one[2] * other[2];

/** The look's ways: forward along its bearing tilted down by `pitch`, its right level, and its up. */
export function ways(yaw: number, pitch: number): { forward: Vec3; right: Vec3; up: Vec3 } {
  const forward: Vec3 = [Math.cos(pitch) * Math.sin(yaw), -Math.cos(pitch) * Math.cos(yaw), -Math.sin(pitch)];
  const right: Vec3 = [Math.cos(yaw), Math.sin(yaw), 0];
  const up: Vec3 = [Math.sin(pitch) * Math.sin(yaw), -Math.sin(pitch) * Math.cos(yaw), Math.cos(pitch)];
  return { forward, right, up };
}

/** The matrix from the world to clip space for an eye looking along `forward`, `fov` tall, on a canvas `aspect` wide
 *  for its height, depth 0 at the near plane and 1 at the far, as WebGPU takes it: columns first, as WGSL reads it. */
export function viewMatrix(eye: Vec3, look: { forward: Vec3; right: Vec3; up: Vec3 }, fov: number, aspect: number) {
  const tall = 1 / Math.tan(fov / 2);
  const wide = tall / aspect;
  const deep = FAR / (FAR - NEAR);
  const { forward, right, up } = look;
  const rows = [
    [...right.map((part) => part * wide), -dot(right, eye) * wide],
    [...up.map((part) => part * tall), -dot(up, eye) * tall],
    [...forward.map((part) => part * deep), -dot(forward, eye) * deep - NEAR * deep],
    [...forward, -dot(forward, eye)],
  ];
  const matrix = new Float32Array(16);
  rows.forEach((row, place) => row.forEach((value, column) => (matrix[column * 4 + place] = value ?? 0)));
  return matrix;
}

/** How far along the line from `from` to `to` it first comes within `clearance` of a block, as a share of it; 1 where
 *  it meets none. A block `from` stands in is passed; one it stands nearer than `clearance` stops it at its face. */
export function clearShare(from: Vec3, to: Vec3, blocks: readonly Block[], clearance: number): number {
  let nearest = 1;
  const within = (block: Block, pad: number) => {
    const [low, high] = [
      [block.minX, block.minY, block.bottom],
      [block.maxX, block.maxY, block.top],
    ];
    return [0, 1, 2].every((axis) => from[axis]! > low[axis]! - pad && from[axis]! < high[axis]! + pad);
  };
  for (const block of blocks) {
    if (within(block, 0)) continue;
    const pad = within(block, clearance) ? 0 : clearance;
    const low = [block.minX - pad, block.minY - pad, block.bottom - pad];
    const high = [block.maxX + pad, block.maxY + pad, block.top + pad];
    let [enter, leave] = [0, 1];
    for (const axis of [0, 1, 2]) {
      const delta = to[axis]! - from[axis]!;
      if (Math.abs(delta) < 1e-9) {
        if (from[axis]! < low[axis]! || from[axis]! > high[axis]!) leave = -1;
        continue;
      }
      const [first, second] = [(low[axis]! - from[axis]!) / delta, (high[axis]! - from[axis]!) / delta];
      [enter, leave] = [Math.max(enter, Math.min(first, second)), Math.min(leave, Math.max(first, second))];
    }
    if (enter <= leave && enter < nearest) nearest = enter;
  }
  return nearest;
}

/** The testground's camera: first person or third, how far back the wheel set it and how far back it is now, and
 *  where third person's aim stands about the head. */
export class Camera {
  firstPerson = false;
  distance: number = CAMERA.back;
  place: AimPlace = AIM_PLACE;
  private shown: number = CAMERA.back;

  /** The wheel's notches: toward the player pulls back, away comes in, never past the nearest or farthest. */
  scrolled(notches: number): void {
    if (notches === 0 || this.firstPerson) return;
    const distance = this.distance + Math.sign(notches) * CAMERA.notch;
    this.distance = Math.min(CAMERA.farthest, Math.max(CAMERA.nearest, distance));
  }

  /** The view `seconds` after the last, the figure's head at `head`, looking along `yaw` and `pitch`, on a canvas
   *  `aspect` wide, the boom kept clear of `blocks` and the ground, `aimed` as far as the aim has it, and `kick`ed. */
  seen(
    head: Vec3,
    yaw: number,
    pitch: number,
    aspect: number,
    blocks: readonly Block[],
    seconds: number,
    aimed: Aimed = UNAIMED,
    kick: Kick = STILL,
  ): Seen {
    const target = this.firstPerson ? 0 : this.distance;
    this.shown += (target - this.shown) * Math.min(1, Math.max(0, seconds) * CAMERA.ease);
    const look = ways(yaw, pitch);
    let eye = head;
    const third = this.shown > 0.01;
    if (third) {
      const rise = CAMERA.up * Math.min(1, this.shown / CAMERA.back);
      const behind = (axis: number) => head[axis]! - look.forward[axis]! * this.shown + look.up[axis]! * rise;
      const shoulder = (axis: number) =>
        head[axis]! +
        look.right[axis]! * this.place.shoulder -
        look.forward[axis]! * this.place.back +
        look.up[axis]! * this.place.up;
      const end = [0, 1, 2].map((axis) => behind(axis) + (shoulder(axis) - behind(axis)) * aimed.third);
      const share = clearShare(head, end as unknown as Vec3, blocks, CAMERA.clearance);
      const clear = [0, 1, 2].map((axis) => head[axis]! + (end[axis]! - head[axis]!) * share);
      eye = [clear[0]!, clear[1]!, Math.max(CAMERA.clearance, clear[2]!)];
    }
    const zoom = third ? 1 + (this.place.thirdZoom - 1) * aimed.third : aimed.firstZoom;
    const fov = fovOf(zoom * widened(this.shown));
    const kicked = ways(yaw + kick.yaw, pitch + kick.pitch);
    const moved: Vec3 = [eye[0] + Math.sin(yaw) * kick.ahead, eye[1] - Math.cos(yaw) * kick.ahead, eye[2]];
    return { eye: moved, ...kicked, fov, matrix: viewMatrix(moved, kicked, fov, aspect) };
  }
}
