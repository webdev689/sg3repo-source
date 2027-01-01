// The controls of whoever is in a vehicle that was called down, each way the game is played, and the keys to its other
// seats for whoever stands beside it.
import { rescueCanMove, rescueStep } from '../mission/scene/rescueGuide.ts';
import { angle, clamp } from '../mission/scene/shared.ts';
import { called, drives, gunned, mountOf, type Seat, type Mount } from '../mission/mount.ts';
import type { Pad } from '../platform/input.ts';
import type { MissionCommand } from '../rules/input.ts';
import type { Held } from './controls.ts';
import { stick } from './controls.ts';
import type { FieldRun } from './menuState.ts';
import type { Shell } from './shell.ts';

/** The seat the player has in one, if any. */
export function seatIn(run: FieldRun): Seat | undefined {
  const mount = mountOf(run);
  return mount && called(mount) ? mount : undefined;
}
/** Whether the wheel controls a walker's legs. Only this seat can jump. */
export const pilotsMastiff = (run: FieldRun | null, seat: Seat | undefined) =>
  seat?.chair === 'wheel' && run?.vehicles?.find(({ id }) => id === seat.id)?.frame === 'mastiff';

/** The pad's button to get out: Y, as A brakes or boosts. */
export const SEAT_OUT = 3;

const SEATS = { g: ['gun', 'seatGun'], j: ['left', 'seatLeft'], k: ['right', 'seatRight'] } as const;
/** The seat a key takes for whoever stands beside a vehicle with it free, or gives up for whoever is in it. */
export function seatOf(shell: Shell, key: string): MissionCommand | undefined {
  const { run } = shell;
  const named = Object.hasOwn(SEATS, key) ? SEATS[key as keyof typeof SEATS] : undefined;
  if (!run || !named || !shell.playable() || shell.wrist.active || shell.quick.active) return;
  const [chair, command] = named;
  const seat = seatIn(run);
  // Its gunner fires with J and aims with K, as on foot.
  if (seat) return seat.chair === chair && !(gunned(seat) && key !== 'g') ? command : undefined;
  const { hatch } = run;
  if (!hatch || hatch.does === 'out') return;
  return hatch.does === chair || hatch[chair] ? command : undefined;
}

export function seatKeys(shell: Shell, seat: Seat | Mount, input: Held): void {
  const down = (key: string) => shell.pressed.has(key);
  if (gunned(seat)) input.aim ||= down(!called(seat) || seat.chair === 'wheel' ? 'q' : 'z');
  if (called(seat) && !drives(seat)) return;
  input.brake = down(called(seat) && pilotsMastiff(shell.run, seat) ? 'c' : ' ');
}

/** The pad. Whether it asks to get out. */
export function seatPad(shell: Shell, seat: Seat | Mount, pad: Pad, input: Held): boolean {
  const axis = (i: number) => stick(pad.axes[i] || 0);
  const held = (i: number) => !!pad.pressed[i] && !shell.mapButtons.has(i),
    tap = (i: number) => held(i) && !shell.bindings[i];
  const slow = (shell.prefs.padSens ?? 1) * (held(6) && gunned(seat) ? 0.52 * (shell.prefs.adsSens ?? 1) : 1);
  input.turn += axis(2) * slow;
  input.tilt -= axis(3) * slow;
  if (gunned(seat)) {
    input.fire ||= held(7) && !shell.waitForTrigger;
    input.aim ||= held(6);
  }
  if (!called(seat) || drives(seat)) {
    input.x += axis(0);
    // A car's pedals are its triggers. The tank's fire its gun, so its stick is both.
    input.z += gunned(seat) ? -axis(1) : Number(held(7) && !shell.waitForTrigger) - Number(held(6));
    const walks = called(seat) && pilotsMastiff(shell.run, seat);
    if (walks && tap(0)) shell.act('jump');
    input.brake ||= held(walks ? 1 : 0);
    input.sprint ||= held(2) || (walks && held(10));
    if (called(seat) && tap(11)) shell.act('reload');
  }
  if (tap(15)) shell.action('vehicleView');
  if (tap(9)) shell.togglePause();
  return tap(SEAT_OUT);
}

/** The fingers, after the stick and the trigger are read: a long push of the stick is only full throttle. */
export function seatTouch(shell: Shell, input: Held): void {
  input.sprint = Array.from(shell.touches.values()).some(({ k }) => k === 'slide');
}

/** Whether whoever drives looks behind: with Q, the pad's left bumper or a finger. A tank's driver aims with those. */
export function looksBehind(shell: Shell): boolean {
  const seat = shell.run && seatIn(shell.run);
  if (shell.wrist.active || !seat || !drives(seat) || gunned(seat)) return false;
  return (
    shell.pressed.has('q') ||
    (!!shell.bindings[4] && !shell.mapButtons.has(4)) ||
    Array.from(shell.touches.values()).some(({ k }) => k === 'back')
  );
}

/** Apply the current seat's pitch limits when turning the camera. */
export function turnView(shell: Shell, yaw: number, pitch: number): void {
  const phase = shell.run && rescueStep(shell.run);
  const facing = shell.facing();
  if (!facing || (phase && !rescueCanMove(phase))) return;
  const [down, up] = (shell.run && mountOf(shell.run)?.tilt) ?? [-1.28, 1.26];
  shell.look = [angle(facing.yaw + yaw), clamp(facing.pitch - pitch, down, up)];
}
