// Long runs have a destination plate at each end. Don't advertise the next
// encounter while the player is still several blind turns away from it.
import { fieldKeys, orbitalHint, type FieldControls } from '../../platform/keyBindings.ts';
import { passSpan, siegeSpan, pantherLine } from '../../platform/panthers.ts';
import { briefingZ } from '../../platform/briefings.ts';
import { approach } from '../field/pantherDrive.ts';
import { runs } from '../passages.ts';
import type { Projected } from '../render/g.ts';
import type { Edges } from './screen.ts';
import { angle, clamp, ease, mix } from './shared.ts';
import type { Host, Run, Step } from '../run.ts';
import type { Hands } from './heavyHint.ts';

export const rifleZ = 294;
export const powerExit = 190.3;
export const launchZ = -48.65;
export const airlockZ = -79.74;
// Run::script_end takes the pilot outside past -85.1 m. Keep the target
// on the accessible side of the outer stop at -86 m.
export const airlockExit = -85.6;
/** The two banks beside the airlock, as in apron_limit. */
export const bow = { inner: 2.5, flank: 13, front: -87.7, rear: -86.7 } as const;

/** The marks on the collar match Run::in_drop_lane. A committed beacon stays in range. */
export const dropLane = { near: -47.25, far: -52.9 } as const;
export function dropReturn(step: Step, z: number, drill: boolean) {
  return step === 'throw' && !drill && (z > dropLane.near || z < dropLane.far)
    ? 'Return to the amber drop zone'
    : undefined;
}

/** The room keeps the ring offline until the last patrol member is down.
 * Respect a delayed entrance without leaking the rifleman's coordinates. */
export function relayGuard(host: readonly Host[]) {
  return host.some((e) => e.hp > 0);
}

export const bays = [
  { near: 203, far: 190, station: 196 },
  { near: 76, far: 63, station: 70 },
] as const;

const doors = [
  { name: 'Triage', destination: 'Intake', title: 'Reach the intake', threshold: briefingZ.search },
  { name: 'Pumps', destination: 'Power', title: 'Reach the power deck', threshold: briefingZ.breach },
  { name: 'Quarantine', destination: 'Archive', title: 'Reach the archive', threshold: briefingZ.survivors },
  { name: 'Ossuary', destination: 'Drop zone', title: 'Reach the drop zone', threshold: -48 },
].map((door, i) => ({ ...door, z: i === 3 ? launchZ : runs[i]!.at(-1)!.z }));

/** Unlock the second task row when Venn gives the order in the approach.
 *  The same threshold governs touch, gamepad and keyboard selection. */
export function unbriefed(step: Step, z: number) {
  return (step === 'breach' && z > doors[1]!.threshold) || (step === 'survivors' && z > doors[2]!.threshold);
}

export function transit(step: Step, z: number, complete: boolean, clear: boolean, furthest = z, intake = false) {
  // Backing away from the intake still requires a turn-by-turn bearing.
  if (step === 'search' && z > (intake ? briefingZ.intake : doors[0]!.threshold)) return doors[0];
  if (step === 'survivors' && complete && clear && z <= runs[3]![0]!.z && z > doors[3]!.threshold) return doors[3];
  if (unbriefed(step, furthest)) return doors[step === 'breach' ? 1 : 2];
  return undefined;
}

/** Location follows the pilot, including a return through a cleared bay.
 *  The active assignment can be several decks farther forward. */
export function sector(z: number, drill: boolean) {
  if (drill) return 'THROW DRILL';
  for (let i = 0; i < runs.length; i++) {
    const run = runs[i]!;
    if (z > run.at(-1)!.z) return doors[i]!.name.toUpperCase();
    if (z > (runs[i + 1]?.[0]?.z ?? -52.4)) return doors[i]!.destination.toUpperCase();
  }
  return z < airlockZ ? 'AIRLOCK' : 'VAULT';
}

/** Charge from the apron, then regroup at the inner circle for Fletcher's pass.
 * The yard's ring can receive supplies but cannot send the squad home. */
export const ringZ = -101;
export const ringRadius = (step: Step) => (step === 'strafe' ? 2.38 : 3.45);
export function ringOrder(step: Step, distance: number) {
  const inside = distance < ringRadius(step);
  if (step === 'strafe') return inside ? 'Hold at the ring' : 'Return to the ring';
  return step === 'siege' ? 'Defend the transmat' : 'Power the transmat';
}

/** The siege and the approach have separate clocks in tick.rs. Display a
 * positive, rounded-up time until the room actually switches the step. */
export function fieldClock(step: 'siege' | 'strafe', age: number) {
  const span = step === 'siege' ? siegeSpan : passSpan;
  const progress = Math.max(0, Math.min(1, age / span));
  const tenth = step === 'strafe' ? 10 : 1;
  const seconds = Math.max(1, Math.ceil((span - age) * tenth - 1e-8)) / tenth;
  return { progress, seconds: seconds.toFixed(tenth === 10 ? 1 : 0) };
}

/** Follow the moving lead vehicle through the bend. Its eventual firing
 * position can be on the opposite side of the player from its headlights.
 * Zero is dead ahead. Only null means the warning is silent. */
export function roadBearing(age: number, p: { x: number; z: number; yaw: number }) {
  if (age < 15.1 || age >= 21) return null;
  const lead = approach(pantherLine[0], age);
  return angle(Math.atan2(lead.x - p.x, p.z - lead.z) - p.yaw);
}

/** The wrist map stays north-up. The call describes the pilot's view. */
export function roadCall(age: number, p: { x: number; z: number; yaw: number }) {
  const turn = roadBearing(age, p);
  if (turn === null) return age >= 21 ? 'Panther guns on the ring.' : 'Watch for flanking riflemen.';
  if (Math.abs(turn) < Math.PI / 6) return 'Panthers ahead.';
  if (Math.abs(turn) > (Math.PI * 3) / 4) return 'Panthers behind you.';
  return turn < 0 ? 'Panthers to your left.' : 'Panthers to your right.';
}

/** The transmat's order on the wrist.
 * Crossing the inner ring changes the verb, never the strike countdown. */
export function transmatGuide(
  { step, age, p }: { step: Step; age: number; p: { x: number; z: number; yaw: number } },
  touch: boolean,
  pad: boolean,
  prefs?: FieldControls,
) {
  const distance = Math.hypot(p.x, p.z - ringZ);
  const order = ringOrder(step, distance);
  const inside = distance < ringRadius(step);
  if (step === 'siege')
    return { order, action: roadCall(age, p), hint: 'Fletcher in ' + fieldClock(step, age).seconds + ' s.' };
  if (step === 'strafe')
    return {
      order,
      action: inside ? 'Fletcher overhead.' : 'Get inside the blue line.',
      hint: 'Pass ends in ' + fieldClock(step, age).seconds + ' s.',
    };
  const key = touch ? 'Tap Use' : pad ? 'Press A' : 'Press ' + fieldKeys(prefs).interact;
  const action = key + ' to start charging.';
  return { order, action: inside ? action : 'Step into the transmat.', hint: inside ? '' : action };
}

/** A route marker shares the screen with the pause disc, rifle brackets,
 * captions and action buttons. On touch the range reads alongside the icon,
 * so it cannot spill down into a lock warning or the Use button. */
export function routeMarker(
  edge: Edges,
  point: Pick<Projected, 'x' | 'y' | 'depth'>,
  bearing: number,
  options: { touch: boolean; radio: boolean; armed: boolean; hostile: boolean },
) {
  const { touch, radio, armed, hostile } = options;
  const off = point.depth <= 0 || point.x < 30 + edge.l || point.x > 738 + edge.r;
  const x = off ? (bearing < 0 ? edge.l + 32 : edge.r + 736) : point.x;
  // Below Pause at the top right, with either side's second marker.
  const corner = touch && x > 607 + edge.r;
  const bottom = touch ? Math.min(129 + edge.t, 151 + edge.b) : 265 + edge.b;
  const top = (touch && radio ? 131 : corner ? 111 : 78) + edge.t;
  const lift = armed ? ease(((touch ? 165 : 138) - Math.abs(x - 384 - edge.x)) / 43) : 0;
  const buttons = touch ? ease((x - 445 - edge.r) / 62) : 0;
  const limit = mix(265 + edge.b, (touch ? 128 : 112) + edge.y, lift);
  const y = off
    ? touch
      ? (hostile ? 112 : 130) + edge.t
      : (hostile ? 163 : 122) + edge.y
    : clamp(point.y, top, mix(limit, bottom, buttons));
  // Keep both markers readable when the two routes meet at the same door.
  const dx = touch ? (x > 661 + edge.r ? -28 : 28) : 0;
  return { off, x, y, dx, left: x + Math.min(-10, dx - 17), right: x + Math.max(10, dx + 17) };
}

export const binding = (mode: Hands, keys: string, pad: string, touch: string) =>
  mode === 'touch' ? touch : mode === 'pad' ? pad : keys;

/** Walk, fire and navigate when the wreck's own script calls for it. The field plate owns timing and priority. */
export function openingLesson(
  run: Run,
  mode: Hands,
  secondary: boolean,
  tracked: number,
  prefs?: FieldControls,
): [string, string] | undefined {
  const { step, p, armory } = run;
  const keys = fieldKeys(prefs);
  const codex = binding(mode, keys.codex, 'View', 'Codex');
  if (step === 'search') {
    if (p.z < 420 && p.z > 360) return ['route', codex + '   Follow the amber route'];
    if (p.z <= 360 && p.z > 318 && !run.sprint && !p.motion?.low)
      return [
        'walk',
        binding(
          mode,
          `${keys.jump}   Jump     ${keys.crouch}   Crouch`,
          'LB   Jump     R3   Crouch',
          'Jump   Clear obstacles     Low   Crouch',
        ),
      ];
    return;
  }
  if (step === 'breach' && run.contactClosed && (!armory || armory.shot < 0))
    return [
      'fire',
      binding(
        mode,
        'Hold right click   Aim     Left click   Fire',
        'LT   Aim     RT   Fire',
        'AIM   Steady the gun     FIRE   Shoot',
      ),
    ];
  if (
    step === 'breach' &&
    p.z < 275 &&
    p.z > 232 &&
    !run.frag &&
    !run.host.some((enemy) => enemy.hp > 0 && enemy.t >= 0)
  )
    return [
      'sprint',
      binding(
        mode,
        `${keys.sprint}   Sprint     ${keys.crouch}   Slide while sprinting`,
        'L3   Sprint     R3   Slide while sprinting',
        'Drag forward to sprint. Tap Slide.',
      ),
    ];
  if (
    (step === 'breach' || step === 'survivors') &&
    tracked < 0 &&
    !unbriefed(step, run.furthestZ ?? p.z) &&
    run.sites.length === 2 &&
    run.sites.every((site) => !site.linked) &&
    !run.contactClosed
  )
    return ['pin', codex + '   Pin a route to a station'];
  if (step === 'vault' && secondary) return ['swap', binding(mode, keys.switch, 'Y', 'Swap') + '   Switch weapons'];
  if (step === 'pad' && run.support?.available[1])
    return ['supply', binding(mode, orbitalHint(prefs), 'Hold D-pad ↑', 'Orbitals') + '   Call Field supplies'];
  return;
}
