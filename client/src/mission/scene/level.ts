// How high the floor is under what the scene draws: the wreck's decks and ramps, the yard round its transmat ring, or a
// mission's own ground. The rules keep the same levels (`Run::floor` and `Run::grade`).
import { stageOf } from '../../platform/introStage.ts';
import { deckLevel, type Ramps } from '../wreck/incline.ts';
import { roadY } from '../vehicles/road.ts';
import { height } from '../field/ground.ts';
import type { Bed } from '../render/g.ts';
import type { Host } from '../run.ts';
import { deckAt } from './deckContact.ts';
import { depthOf } from './fragments.ts';
import { field, g, road, run } from './frame.ts';
import { clamp, cos, ease, enemySize, hypot, max, sin } from './shared.ts';

type Craters = Parameters<typeof depthOf>[0];

/** A deck this little over somebody's feet is the one they are on: nobody has the room to stand under it. */
const headroom = 1.5;

/** The ground's own height: a mission's at a point, a road's along it, and nought in the wreck and the yard. A bridge
 *  is the ground of all but whoever has their `feet` under it, where those are known. */
export const grade = (x: number, z: number, feet = -Infinity) =>
  field?.height(x, z, feet > -Infinity ? feet + headroom : undefined) ?? (road ? roadY(road, z) : 0);

/** The wreck's deck or a mission's ground, before any crater. */
export const standing = (ramps: Ramps | undefined, x: number, z: number) => grade(x, z) + deckLevel(ramps ?? [], x, z);

export const craterDepth = (x: number, z: number) => depthOf(run.craters, x, z);

/** As in Run::soles, craters dig into soil but never into a floor supported above it, a house's or a bridge's. */
export function groundDig(x: number, z: number, feet: number, craters: Craters = run.craters) {
  const dug = depthOf(craters, x, z);
  return dug && field && feet > field.height(x, z, -Infinity) + 0.05 ? 0 : dug;
}

/** The room's Shrike body. The tips of the wings are outside this volume. */
export const shrikeBody = { core: 0.43, wide: 0.57, high: 0.86, span: 3.04 } as const;

/** Run::soles leaves flight alone. On impact the ground can be lower than the room's undeformed lift. */
export function shrikeBase(
  { x, z, lift = 0, ordeal }: Pick<Host, 'x' | 'z' | 'lift' | 'ordeal'>,
  craters: Craters = run.craters,
) {
  return lift - groundDig(x, z, lift, craters) + (ordeal?.up ?? 0);
}

/** What the open ground adds to a height over it: its own, less any crater. */
export function relief(x: number, z: number, feet?: number, craters: Craters = run.craters) {
  const ground = grade(x, z, feet);
  return ground - groundDig(x, z, ground, craters);
}

/** A lock in the vault is on its level deck. In the field, sample each end of the lock across the slope. */
export const attackFloor = (x: number, z: number) => (field ? relief(x, z) : 0);

/** The body, shoulders, claws and lock light share one base through emergence. */
export const bulwarkBase = ({ x, z, lift = 0, appearance, sunk = 0 }: Host) =>
  lift - (field ? groundDig(x, z, lift) : 0) - ((1 - ease(appearance)) * 0.85 + sunk * 0.45) * enemySize.bulwark;

/** How far the ground is drawn over its own level at `x`, `z`: up on the yard's transmat pad, or down in a crater. The
 *  pad runs out past its lip, so that a mark laid across it never dips under its steps. `craters` may be only those
 *  that reach the point. */
export const groundAt = (x: number, z: number, craters: Craters = run.craters) =>
  (field ? 0 : 0.12 * clamp(2 * (2.75 - hypot(x, z + 101)))) || relief(x, z, undefined, craters);

/** Where a soldier's boots are: on the ground, or up on what they have climbed. */
export function boots({ x, z, lift = -Infinity }: Pick<Host, 'x' | 'z' | 'lift'>, craters: Craters = run.craters) {
  const dug = groundDig(x, z, lift, craters);
  return max(onRing(x, z) ? 0.121 : grade(x, z, lift) - dug, lift - dug);
}

/** The floor under what is at a height of `y` over a point: a storey's or a bridge's where it is over one, else the
 *  open ground. */
export function floorUnder(x: number, y: number, z: number, craters: Craters = run.craters) {
  const storey = deckAt(field, x, z, y, true);
  if (storey !== undefined || !field) return storey ?? groundAt(x, z, craters);
  const floor = field.height(x, z, y + 0.05);
  return floor - groundDig(x, z, floor, craters);
}

/** The roof opening is in the raised wreck deck, high above the world's zero plane. */
export function shrikeFloor(
  { x, z, lift = 0 }: Pick<Host, 'x' | 'z' | 'lift'>,
  ramps: Ramps | undefined,
  craters: Craters = run.craters,
) {
  return !field && ramps?.length ? standing(ramps, x, z) : floorUnder(x, lift, z, craters);
}

/** What the shadow under whoever's soles are at `y` lies on, as `g.contact` takes it: the ground as it rises, or the
 *  level top they are up on. */
export const beneath = (x: number, y: number, z: number, radius: number) =>
  y > (field?.height(x, z, -Infinity) ?? grade(x, z)) + 0.3 || deckAt(field, x, z, y, true) !== undefined
    ? ([y, undefined] as const)
    : ([0.018, rising(x, z, radius, y)] as const);

/** `groundAt`, where the open ground is uneven within `radius` of a mark laid on it, such as the dark under `feet`. */
export function rising(x: number, z: number, radius: number, feet?: number) {
  if (field) return (u: number, v: number) => relief(u, v, feet);
  const uneven =
    hypot(x, z + 101) < 2.75 + radius || run.craters.some((pit) => hypot(x - pit.x, z - pit.z) < pit.radius + radius);
  return uneven ? groundAt : undefined;
}

/** How far a picture's line is held over the ground, so that no blood or crease in it shows through. */
const clear = 0.046;

/** The ground round somebody's `feet` as the eye sees it, `reach` metres to their left, their right and toward the eye.
 *  A crater only digs down, so it counts for nothing, and near the pad the pad is the ground. */
function round(x: number, z: number, reach: number, feet: number) {
  const here = grade(x, z, feet) + (!field && hypot(x, z + 101) < 4 ? 0.12 : 0) + clear;
  if (!field) return { here, bed: here, left: here, right: here, near: here };
  const [c, s] = [cos(g.cam.yaw), sin(g.cam.yaw)];
  const at = (across: number, near: number) =>
    grade(x + across * c - near * s, z + across * s + near * c, feet) + clear;
  const bed = field.height(x, z, -Infinity) + clear;
  return { here, bed, left: at(-reach, 0), right: at(reach, 0), near: at(0, reach) };
}

/** The ground under whoever stands at a point, their picture's ground line at `line` and their feet `half` a metre
 *  or so to each side. A picture stands upright on any slope, so the side of it uphill is under the ground: the line
 *  is where the ground is highest under the feet, and everything below that is drawn over it. */
export function footed(x: number, z: number, line: number, half = 0.4): Bed {
  const { here, bed, left, right, near } = round(x, z, half, line);
  // Up on something, its top is what they stand on, and that is level.
  if (line > bed + 0.3) return { y: line, toward: 0 };
  return { y: max(line, here, left, right), toward: (near - here) / half };
}

/** The ground that somebody lies on at a point: their picture is laid along it, over all they cover. */
export function laid(x: number, z: number, line = -Infinity, half = 0.9): Bed {
  const { here, bed, left, right, near } = round(x, z, half, line);
  if (line > bed + 0.3) return { y: line, toward: 0, across: 0 };
  return {
    y: max(line, here, (left + right) / 2),
    toward: (near - here) / half,
    across: (right - left) / (2 * half),
  };
}

/** How the ground round a creature at a point rises from under it; not where it is up on something, or indoors. */
export function sloping(x: number, z: number, y: number) {
  if (!field) return undefined;
  const bed = field.height(x, z, -Infinity),
    here = bed - groundDig(x, z, bed);
  return y < here + 0.3 ? (u: number, w: number) => relief(u, w, y) - here : undefined;
}

/** What the picture of a creature at a point stands or lies on, its feet at `y`: nothing while it comes out of the
 *  ground, and the ground less what it has sunk as that takes it. */
export function under(e: Host, x: number, z: number, y: number, half?: number): number | Bed | undefined {
  const dead = e.hp <= 0,
    line = y + 0.046;
  if (!inOpen(z)) return dead ? line : undefined;
  // A thin slab cannot hide the lower half of a body emerging from a floor above the viewer.
  if (field && (dead || e.appearance < 1 || g.cam.y < y)) {
    const support = deckAt(field, x, z, e.lift ?? 0);
    if (support !== undefined && (y < support || g.cam.y < support))
      return { y: support + clear, toward: 0, trim: true };
  }
  if (!dead) return e.appearance < 1 || e.contact ? undefined : footed(x, z, line, half);
  const sunk = max(0, (e.lift ?? 0) - groundDig(x, z, e.lift ?? 0) - y),
    bed = laid(x, z, line + sunk);
  return { ...bed, y: bed.y - sunk };
}

/** Whether a height on the ground at `z` is in the open: the yard starts where the wreck's bow ends. */
export const inOpen = (z: number) => !!field || z < -85;

/** Whether a point is on the yard's transmat ring, which stands over the ground round it. */
export const onRing = (x: number, z: number) => !field && hypot(x, z + 101) < 1.83;

/** Where a thing set down in the open rests. */
export function soil(x: number, z: number) {
  if (stageOf(run.step).relay) return 0;
  if (onRing(x, z)) return 0.122;
  return field ? relief(x, z) : height(x, z) - craterDepth(x, z);
}
