// The touch controls' drawing half (`touch.js`): which buttons show, where a finger lands on the layer, and the
// sticks and buttons drawn over the HUD. On a screen of any shape each sits by the edge it sits by in the reference
// (`spot`): the pause button by the top right, the others by the bottom right, the stick by the bottom left; and the
// left thumb's share of the screen is the reference's.
// Optional dual-zone touch controls. The left thumb steers, the right turns.
// Action buttons keep their own pointer ids so looking and firing can overlap.
import { fieldMotion } from '../hudMotion.ts';
import { restrainedBy } from './assaultState.ts';
import { rescueCanMove, rescueStep, rescueStop } from './rescueGuide.ts';
import { grenadeLesson, offeredMount } from './intake.ts';
import { navigation } from './compass.ts';
import { missionOf } from './missionHud.ts';
import { canCall, landedNear } from './supportCue.ts';
import { replaySite } from '../records.ts';
import { called, gunned, mountOf, needsRecovery } from '../mount.ts';
import { handsFull } from '../squad.ts';
import { text, white } from './draw.ts';
import { ctx, edge, playable, profile, run, touches } from './frame.ts';
import { boostState } from './boostGauge.ts';
import { boostTint } from '../../platform/ordnance.ts';
import { toolUp, yardGuide } from '../repairs.ts';
import { strikeLabel, throwEnabled } from './gear.ts';
import { orbitalsCover } from './quickOrbitals.ts';
import { clamp, pi } from './shared.ts';
import { stageOf } from '../../platform/introStage.ts';
import { isHeavy } from '../../rules/ordnance.ts';
import { nextWeapon } from '../arms/weaponSlots.ts';
import { MASTIFF_RECHARGE } from '../../rules/vehicles.ts';
import type { Run } from '../run.ts';

/** A button: its label, centre, radius, and the key it presses. */
export type Button = [string, number, number, number, string];

/** Whether the Ordnance Pack has a refill the weapon in hand can take. */
export const canRefill = ({ gun, heavy, blade }: Pick<Run, 'gun' | 'heavy' | 'blade'>) =>
  isHeavy(gun) && !blade?.drawn && !!heavy?.pack && (heavy.spares ?? 0) < (heavy.belt ?? 2);
/** Whether the player is in a vehicle somebody else drives. */
export const drivenFor = (state: Parameters<typeof mountOf>[0]) => {
  const mount = mountOf(state);
  return !!mount && (called(mount) ? mount.chair !== 'wheel' : !!state.pursuit);
};
/** The buttons of whoever is in a called vehicle, by what their seat has. */
function seatButtons(mount: NonNullable<Run['ride']>): Button[] {
  const arr: Button[] = [['OUT', 624, 240, 24, 'e']];
  if (gunned(mount)) arr.push(['FIRE', 689, 302, 31, 'fire'], ['AIM', 713, 231, 22, 'aim']);
  if (called(mount) && mount.chair !== 'wheel') return arr;
  const walks = run.vehicles?.find(({ id }) => id === mount.id)?.frame === 'mastiff';
  arr.push([walks ? 'BRACE' : 'BRAKE', 609, 302, 25, 'brake'], [walks ? 'RUN' : 'SLIDE', 639, 357, 22, 'slide']);
  if (walks) arr.push(['BOOST', 552, 344, 27, ' ']);
  if (!gunned(mount)) arr.push(['BACK', 689, 302, 25, 'back']);
  if (needsRecovery(run)) arr.push(['STUCK', 564, 240, 24, 'r']);
  return arr;
}

/** Whether USE does something where the player stands, but for the places a step of the story waits at. */
const usable = () =>
  !!(
    run.hatch ||
    run.hollow?.pickup ||
    offeredMount(run.rack) ||
    run.support?.crate?.near ||
    landedNear(run) ||
    run.tail ||
    missionOf(run)?.use ||
    run.front?.use ||
    run.squad?.aid ||
    replaySite(run)
  );
/** Whether the step waits for USE at a place. In the intake's room only a mount in reach shows it: the emergency case
 *  opens by itself, and a USE that does nothing there competes with THROW. */
const awaits = () => stageOf(run.step).usePlace && !(stageOf(run.step).rescue && run.rack);
/** Whether the player stands at that place, where the prompt tells them to press it. */
function arrived() {
  if (!awaits()) return false;
  if (stageOf(run.step).transmat === 'cut') return !!yardGuide(run, true, false).prompt?.startsWith('Use');
  const { current, ready } = navigation(run, -1, !!profile.drill);
  return ready || !!current;
}
/** The buttons of this moment, but for those that an open list of orbitals covers. */
export const touchButtons = (orbitalsOpen = false): Button[] =>
  buttons().filter((button) => !orbitalsOpen || !orbitalsCover({ ...run, profile }, edge, ...spot(button), button[3]));
const buttons = (): Button[] => {
  const arr: Button[] = [['II', 733, 79, 18, 'pause']];
  if (!playable()) return arr;
  if (stageOf(run.step).screen === 'hub') return []; // The deck draws its own Pause.
  const phase = rescueStep(run);
  // A grip consumes Jump even when a rescue takes both hands. Keep it under the same thumb
  // and use the label from the escape prompt, even beside a climbable ledge.
  const caught = run.p?.hp > 0 && !run.squad?.fall && restrainedBy(run.host ?? [], run.squad?.me ?? 0);
  if (caught) arr.push(['JUMP', 609, 302, 25, ' ']);
  if (phase && !rescueCanMove(phase)) return arr;
  if (phase) {
    if (phase === 'revive' || rescueStop(phase, run.p)?.ready) arr.push(['USE', 624, 248, 26, 'e']);
    return arr;
  }
  const mount = mountOf(run);
  if (mount) arr.push(['VIEW', 663, 178, 22, 'vehicleView']);
  if (mount && (called(mount) || run.conquest)) return [...arr, ...seatButtons(mount)];
  if (mount) {
    arr.push(['FIRE', 689, 302, 31, 'fire'], ['AIM', 713, 231, 22, 'aim']);
    return arr;
  }
  // With somebody in their arms or under their hands a soldier has one thing to do; on the ground, none.
  if (handsFull(run)) {
    if (run.squad?.aid) arr.push(['USE', 624, 248, 26, 'e']);
    return arr;
  }
  if (!caught && run.squad?.aid?.does === 'revive' && !run.squad.aid.held) arr.push(['CARRY', 509, 244, 24, 'carry']);
  const movement = run.p.motion;
  const ledge = movement?.ledge ?? 0;
  const boost = profile.boostPack && boostState(run) === 'armed';
  const jump = ledge > 0 ? 'CLIMB' : boost ? 'BOOST' : 'JUMP';
  if (!caught) arr.push([jump, 609, 302, 25, ' ']);
  arr.push([movement?.low ? 'STAND' : run.sprint ? 'SLIDE' : 'LOW', 538, 351, 22, 'c']);
  const up = toolUp(run);
  if (up) arr.push(['REPAIR', 689, 302, 31, 'fire']);
  if (run.blade?.drawn) arr.push([strikeLabel(run), 689, 302, 31, 'fire']);
  else if (run.gun && !up)
    arr.push(['FIRE', 689, 302, 31, 'fire'], ['AIM', 713, 231, 22, 'aim'], ['R', 639, 353, 20, 'r']);
  if (!run.blade?.drawn && !up && nextWeapon(run, profile.starter).secondary) arr.push(['SWAP', 589, 351, 20, 'x']);
  if (!up && canRefill(run)) arr.push(['FILL', 556, 289, 22, 't']);
  if (run.brought && run.gun === 'Lobber' && !run.blade?.drawn && !up) arr.push(['FUSE', 564, 235, 22, 'v']);
  const cast =
    !run.blade?.drawn &&
    canCall(run.step, !!profile.drill, run.support) &&
    // On a mission the finger that chose the piece throws it, as it lifts.
    !run.brought &&
    !!run.support?.selected &&
    !run.support.flight &&
    run.ordnance === 'ready';
  if (cast) arr.push(['CAST', 633, 245, 24, 'q']);
  if (!run.blade?.drawn && throwEnabled(run, profile.drill)) arr.push(['THROW', 653, 189, 23, 'g']);
  if (profile.drill && !stageOf(run.step).heavyInbound) arr.push(['HAND', 553, 227, 22, 'h']);
  const { hatch } = run;
  if (hatch && hatch.does !== 'out') {
    const bare = run.vehicles?.find(({ id }) => id === hatch.id)?.roam?.supplies;
    const front = hatch.gun && hatch.does !== 'gun';
    if (front) arr.push([bare ? 'FRONT' : 'GUN', 564, 189, 24, 'seatGun']);
    const rear = hatch.left ? 'seatLeft' : hatch.right ? 'seatRight' : undefined;
    if (rear && hatch.does === 'wheel') arr.push(['RIDE', 509, 189, 24, rear]);
  }
  if (usable() || awaits()) arr.push(['USE', cast ? 577 : 624, cast ? (profile.drill ? 169 : 189) : 240, 26, 'e']);
  return arr;
};
/** Where the button `b` is drawn on this screen: its centre in the reference, moved by its edges. */
export const spot = ([, x, y, , k]: Button) => [x + edge.r, y + (k === 'pause' ? edge.t : edge.b)] as const;
/** Whether a finger down at `x` steers: the reference's left 300 of 768 pixels, in proportion across the safe area. */
export const steers = (x: number) => x - edge.l < (300 * (768 + edge.r - edge.l)) / 768;
/** Where a pointer event lands on the layer, given the overlay's box on the page `b`. */
export function coordinates(
  e: { clientX: number; clientY: number },
  b: { left: number; top: number; width: number; height: number },
) {
  return [((e.clientX - b.left) * edge.w) / b.width, ((e.clientY - b.top) * edge.h) / b.height] as const;
}

// The knob can travel past its ring. Reserve the whole reach from where the finger
// first landed so a drag never shifts a notice back and forth.
const travel = 30,
  knob = 13,
  ring = 34;
export const stickReach = Math.max(ring, travel + knob);
export function moveStick() {
  for (const finger of touches.values()) if (finger.k === 'move') return finger;
  return undefined;
}

/** The move stick and the buttons. */
export function touchHud(orbitalsOpen = false) {
  const phase = rescueStep(run);
  const disk = (x: number, y: number, r: number, t: string, jet = 0, ready = false) => {
    ctx.fillStyle = t === 'BOOST' && !jet ? '#133858e8' : ready ? '#124347de' : 'rgba(7,17,26,.6)';
    ctx.strokeStyle = t === 'BOOST' && !jet ? boostTint : ready ? '#79f2d6' : '#c2d7cdad';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, pi * 2);
    ctx.fill();
    ctx.stroke();
    if (jet) {
      ctx.strokeStyle = boostTint;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, r - 2, -pi / 2, -pi / 2 + 2 * pi * clamp(1 - jet / MASTIFF_RECHARGE));
      ctx.stroke();
    }
    if (t) text(t, x, y + 3.5, 10.5, white, 'center', 'Space');
  };
  if (run.squad?.fall || drivenFor(run) ? false : !phase || rescueCanMove(phase)) {
    const a = moveStick(),
      x = a ? a.x : 80 + edge.l,
      y = a ? a.y : 269 + edge.b;
    const u = a ? x + clamp(a.u - x, -travel, travel) : x;
    const v = a ? y + clamp(a.v - y, -travel, travel) : y;
    fieldMotion.draw(ctx, 'stick', () => {
      disk(x, y, a ? ring : 30, '');
      disk(u, v, knob, '');
    });
  }
  // A 32px cell groups alternate controls a few pixels apart, such as USE, CAST and OUT.
  // Replacing the label there never leaves a ghost over the next action. Input still uses spot().
  const shown = touchButtons(orbitalsOpen);
  const casting = shown.some(([name]) => name === 'CAST');
  for (const b of shown) {
    const [x, y] = spot(b);
    const [t] = b;
    const jet = t === 'BOOST' && run.ride ? (run.vehicles?.find(({ id }) => id === run.ride!.id)?.roam?.jet ?? 0) : 0;
    const ready =
      (t === 'CAST' && run.ordnance === 'ready') ||
      (t === 'USE' && (!!phase || usable() || arrived())) ||
      (t === 'THROW' && !profile.drill && !missionOf(run) && grenadeLesson(run, true, false)?.light);
    const cell = Math.floor(b[1] / 32) + '-' + Math.floor(b[2] / 32);
    // CAST moves USE away from its usual spot. Once the same action moves back, the
    // temporary spot must not remain visible as a second, unresponsive USE button.
    if (b[4] === 'e' && !casting) fieldMotion.forget('casting-use');
    const key = b[4] === 'e' && casting ? 'casting-use' : 'finger-' + cell;
    fieldMotion.draw(ctx, key, () => disk(x, y, b[3], t, jet, ready));
  }
}
