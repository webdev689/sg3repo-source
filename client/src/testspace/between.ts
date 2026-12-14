// What the testspace draws between the flight's ticks: each thing as far on as it is flying, so its moves show
// smooth at any frame rate, and the frame never waits for a tick to show where it is.
import type { Craft } from '../rules/flight.ts';
import { spun, type Vec3 } from './chase.ts';

/** `thing` `seconds` on along its velocity. */
export const flown = <T extends { readonly place: Vec3; readonly velocity: Vec3 }>(thing: T, seconds: number): T => ({
  ...thing,
  place: [
    thing.place[0] + thing.velocity[0] * seconds,
    thing.place[1] + thing.velocity[1] * seconds,
    thing.place[2] + thing.velocity[2] * seconds,
  ],
});

/** The craft `seconds` on, moving and turning as it is (its rates are pitch, roll and yaw, yaw to the right). */
export const craftAhead = (craft: Craft, seconds: number): Craft => ({
  ...flown(craft, seconds),
  turn: spun(craft.turn, [craft.rates[0], craft.rates[1], -craft.rates[2]], seconds),
});
