// The testspace's readout, drawn on the view as everything the game shows is: a ring where the guns' bolts meet
// ahead; a bracket about each drone up, the one aimed at closing in as the lock comes, the locked one and any a
// missile homes on in the lock's colour with a cross, and under a damaged one its strength; and at the bottom left,
// the craft's speed, its phaser's heat (in the lock's colour while it is overheated), a mark for each missile in the
// rack, and the gear's, lit while it is down.
import { CONVERGE, FULL_HP, LOCK_TICKS, RACK, TARGET_RADIUS } from '../../../generated/messages/ts/flightLayout.ts';
import type { Rgb } from '../forge/palette.ts';
import type { Craft, Drone, Missile } from '../rules/flight.ts';
import { type Chase, rotate } from './chase.ts';
import type { Flat } from './flat.ts';
import type { Small } from './spaceDraw.ts';

/** The speed the speed's bar fills at, metres a second (the boost's cap); how far out an aimed drone's bracket
 *  starts, in its own sizes, as the lock begins. */
const FULL_SPEED = 80;
const AIM_OUT = 2;
const RING_PIXELS = 6;
const BAR = { left: 8, width: 64, height: 3, gap: 4 } as const;

export interface ReadoutInks {
  readonly aim: Rgb;
  readonly drone: Rgb;
  readonly locked: Rgb;
  readonly lit: Rgb;
  readonly dim: Rgb;
}

/** Draws the readout for `craft` over a view `small`, with `drones` and `missiles` in flight. */
export function drawReadout(
  flat: Flat,
  chase: Chase,
  small: Small,
  craft: Craft,
  drones: readonly Drone[],
  missiles: readonly Missile[],
  inks: ReadoutInks,
): void {
  const nose = rotate(craft.turn, [0, CONVERGE, 0]);
  const aim = chase.seen([craft.place[0] + nose[0], craft.place[1] + nose[1], craft.place[2] + nose[2]]);
  if (aim.depth > 0) {
    const [x, y] = [Math.round(aim.x) + 0.5, Math.round(aim.y) + 0.5];
    const around = (step: number): [number, number, number] => {
      const angle = (step / 12) * 2 * Math.PI;
      return [x + Math.cos(angle) * RING_PIXELS, y + Math.sin(angle) * RING_PIXELS, 0];
    };
    for (let step = 0; step < 12; step++) flat.line(around(step), around(step + 1), inks.aim);
    flat.points.add(x, y, 0, inks.aim);
  }
  const homed = new Set(missiles.map((missile) => missile.lock));
  drones.forEach((drone, slot) => {
    const seen = chase.seen(drone.place);
    if (!drone.live || seen.depth < 1) return;
    const half = Math.max(4, Math.round(TARGET_RADIUS * chase.scaleAt(seen.depth)) + 2);
    const locked = slot === craft.lock || homed.has(slot);
    const ink = locked ? inks.locked : inks.drone;
    const [x, y] = [Math.round(seen.x) + 0.5, Math.round(seen.y) + 0.5];
    const arm = Math.max(2, Math.round(half / 2));
    if (drone.hp < FULL_HP) {
      flat.box(x - 0.5 - half, y + 1.5 + half, 2 * half, 1, inks.dim);
      flat.box(x - 0.5 - half, y + 1.5 + half, Math.round((2 * half * Math.max(0, drone.hp)) / FULL_HP), 1, ink);
    }
    if (locked) {
      flat.line([x - 2, y, 0], [x + 2, y, 0], ink);
      flat.line([x, y - 2, 0], [x, y + 2, 0], ink);
    }
    const closing = slot === craft.aim && !locked ? 1 - Math.min(1, craft.aimTicks / LOCK_TICKS) : 0;
    const reach = half + Math.round(closing * AIM_OUT * half);
    for (const [sideX, sideY] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const corner: [number, number, number] = [x + sideX * reach, y + sideY * reach, 0];
      flat.line(corner, [corner[0] - sideX * arm, corner[1], 0], ink);
      flat.line(corner, [corner[0], corner[1] - sideY * arm, 0], ink);
    }
  });
  const bar = (row: number, share: number, ink: Rgb) => {
    const top = small.height - BAR.left - (row + 1) * (BAR.height + BAR.gap);
    flat.box(BAR.left, top, BAR.width, BAR.height, inks.dim);
    flat.box(BAR.left, top, Math.round(BAR.width * Math.max(0, Math.min(1, share))), BAR.height, ink);
    return top;
  };
  bar(0, craft.speed / FULL_SPEED, inks.lit);
  bar(1, craft.heat, craft.overheated ? inks.locked : inks.lit);
  const marks = small.height - BAR.left - 3 * (BAR.height + BAR.gap);
  for (let missile = 0; missile < RACK; missile++)
    flat.box(BAR.left + missile * 6, marks, 4, BAR.height, missile < craft.rack ? inks.lit : inks.dim);
  flat.box(BAR.left + BAR.width - 4, marks, 4, BAR.height, craft.gear > 0.99 ? inks.lit : inks.dim);
}
