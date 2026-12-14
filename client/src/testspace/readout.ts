// The testspace's readout, drawn on the view as everything the game shows is: a ring where the guns point far
// ahead; a bracket about each drone up, in the lock's colour about one a missile homes on; and at the bottom left,
// the craft's speed, its phaser's heat (in the lock's colour while it is locked), a mark for each missile in the rack,
// and the gear's three legs, lit while they are down.
import { RACK, TARGET_RADIUS } from '../../../generated/messages/ts/flightLayout.ts';
import type { Rgb } from '../forge/palette.ts';
import type { Craft, Drone, Missile } from '../rules/flight.ts';
import { type Chase, rotate } from './chase.ts';
import type { Flat } from './flat.ts';
import type { Small } from './spaceDraw.ts';

/** How far ahead the ring sits, metres; the speed the speed's bar fills at, metres a second (the boost's cap). */
const AIM_AHEAD = 400;
const FULL_SPEED = 80;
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
  const nose = rotate(craft.turn, [0, AIM_AHEAD, 0]);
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
    const ink = homed.has(slot) ? inks.locked : inks.drone;
    const [x, y] = [Math.round(seen.x) + 0.5, Math.round(seen.y) + 0.5];
    const arm = Math.max(2, Math.round(half / 2));
    for (const [sideX, sideY] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const corner: [number, number, number] = [x + sideX * half, y + sideY * half, 0];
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
  bar(1, craft.heat, craft.locked ? inks.locked : inks.lit);
  const marks = small.height - BAR.left - 3 * (BAR.height + BAR.gap);
  for (let missile = 0; missile < RACK; missile++)
    flat.box(BAR.left + missile * 6, marks, 4, BAR.height, missile < craft.rack ? inks.lit : inks.dim);
  for (let leg = 0; leg < 3; leg++)
    flat.box(BAR.left + BAR.width - 16 + leg * 6, marks, 4, BAR.height, craft.gear > 0.99 ? inks.lit : inks.dim);
}
