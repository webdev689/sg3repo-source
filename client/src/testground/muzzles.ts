// Where the rifle's shot leaves and where it lands. In first person the muzzle is the forge's point on the design
// screen carried out from the eye along the view's ray through it, as No Shores' `screenMuzzle` does; in third person
// the forge's point on the figure's card, standing in the world as the card does. Every shot lands on the point under
// the crosshair, the first block or the ground the view's middle meets, or that far out along the look, as No Shores'
// hip shot and aimed shot both do.
import { PIXELS_PER_METRE } from '../forge/views.ts';
import type { Block } from '../rules/walker.ts';
import { clearShare, type Seen, type Vec3 } from './camera.ts';
import { DESIGN_HEIGHT, DESIGN_WIDTH } from './fpMotion.ts';
import { type Landing, TOUCH_M } from './shots.ts';

/** How far out from the eye a first-person muzzle stands, metres; and the farthest the crosshair is laid. */
export const MUZZLE_OUT = 0.55;
export const CROSSHAIR_REACH = 120;

const along = (from: Vec3, way: Vec3, metres: number): Vec3 => [
  from[0] + way[0] * metres,
  from[1] + way[1] * metres,
  from[2] + way[2] * metres,
];

/** The view's way through `design`, a point on the design screen laid over the whole canvas `aspect` wide. */
export function rayThrough(seen: Seen, aspect: number, design: readonly [number, number]): Vec3 {
  const tall = Math.tan(seen.fov / 2);
  const [across, up] = [
    (design[0] / (DESIGN_WIDTH / 2) - 1) * tall * aspect,
    (1 - design[1] / (DESIGN_HEIGHT / 2)) * tall,
  ];
  const way = [0, 1, 2].map((axis) => seen.forward[axis]! + seen.right[axis]! * across + seen.up[axis]! * up);
  const length = Math.hypot(...way) || 1;
  return [way[0]! / length, way[1]! / length, way[2]! / length];
}

/** The first person's muzzle in the world, its point `design` on the design screen. */
export const screenMuzzle = (seen: Seen, aspect: number, design: readonly [number, number]): Vec3 =>
  along(seen.eye, rayThrough(seen, aspect, design), MUZZLE_OUT);

/** A figure's muzzle in the world: `point` in its move's cell (pixels from its top left), the cell's `root` on the
 *  feet at `feet`, the card turned to an eye at `eye` and mirrored where it is. */
export function figureMuzzle(
  feet: Vec3,
  eye: readonly [number, number],
  root: readonly [number, number],
  point: readonly [number, number],
  mirrored: boolean,
): Vec3 {
  const [awayX, awayY] = [feet[0] - eye[0], feet[1] - eye[1]];
  const length = Math.hypot(awayX, awayY);
  const [towardX, towardY] = length > 1e-6 ? [awayX / length, awayY / length] : [0, -1];
  const across = ((mirrored ? -1 : 1) * (point[0] - root[0])) / PIXELS_PER_METRE;
  const up = (root[1] - point[1]) / PIXELS_PER_METRE;
  return [feet[0] - towardY * across, feet[1] + towardX * across, feet[2] + up];
}

/** The ground's height under `point`: the top of the highest block under it no higher than it, else the field. */
export function groundUnder(point: Vec3, blocks: readonly Block[]): number {
  let ground = 0;
  for (const block of blocks) {
    const over = point[0] >= block.minX && point[0] <= block.maxX && point[1] >= block.minY && point[1] <= block.maxY;
    if (over && block.top <= point[2] + TOUCH_M) ground = Math.max(ground, block.top);
  }
  return ground;
}

/** The way the face of `blocks` nearest `point` looks: out of the block's side or top the point lies nearest. */
export function faceAt(point: Vec3, blocks: readonly Block[]): Vec3 {
  let [best, facing] = [Infinity, [0, 0, 1] as Vec3];
  for (const block of blocks) {
    const faces: [number, Vec3][] = [
      [point[0] - block.minX, [-1, 0, 0]],
      [block.maxX - point[0], [1, 0, 0]],
      [point[1] - block.minY, [0, -1, 0]],
      [block.maxY - point[1], [0, 1, 0]],
      [block.top - point[2], [0, 0, 1]],
    ];
    const inside = faces.every(([apart]) => apart > -TOUCH_M);
    for (const [apart, way] of inside ? faces : []) if (Math.abs(apart) < best) [best, facing] = [Math.abs(apart), way];
  }
  return facing;
}

/** Where a shot leaving under the crosshair as `seen` sees lands, among `blocks` over level ground: the first block
 *  or the ground the view's middle meets, or that far out along the look, and the face it lies on. */
export function crosshairPoint(seen: Seen, blocks: readonly Block[]): Landing {
  const far = along(seen.eye, seen.forward, CROSSHAIR_REACH);
  const block = clearShare(seen.eye, far, blocks, 0);
  const down = seen.forward[2] < -1e-9 ? seen.eye[2] / -seen.forward[2] / CROSSHAIR_REACH : Infinity;
  const share = Math.min(1, block, down);
  const point = along(seen.eye, seen.forward, share * CROSSHAIR_REACH);
  const surface = share >= 1 ? null : down <= block ? 'ground' : 'stone';
  return { at: point, surface, facing: surface === 'stone' ? faceAt(point, blocks) : [0, 0, 1] };
}
