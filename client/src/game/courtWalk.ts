import type { Seat } from '../gpu/courtAnnex.ts';
import type { City } from '../gpu/raumData.ts';
import { TURN, type arrival } from './arrivalShots.ts';
import { courtStep } from './courtGuide.ts';
import type { HomeFrame } from './homeInput.ts';

/** Keep movement speed, shoulder radius, camera limits and footfalls identical
 * on the public streets and in every privately furnished room. */
export function courtWalk(
  player: ReturnType<typeof arrival>,
  frame: HomeFrame,
  blocks: City['blocks'],
  sitting: Seat | undefined,
  third: boolean,
) {
  const before = { x: player.x, z: player.z };
  player.yaw += frame.turn;
  if (sitting && !third) {
    // Only the seated first-person eye is limited. Wrap any completed orbits first.
    const turn = player.yaw - sitting.yaw;
    player.yaw = sitting.yaw + Math.max(-1.46, Math.min(1.46, Math.atan2(Math.sin(turn), Math.cos(turn))));
  }
  player.pitch = Math.min(1.37, Math.max(-1.32, player.pitch + frame.tilt));
  const distance = Math.min(0.1, frame.dt) * (frame.sprint ? 6.45 : 3.34),
    cosine = Math.cos(player.yaw),
    sine = Math.sin(player.yaw);
  const n = Math.ceil(distance / 0.085);
  for (let i = 0; i < n; i++) {
    const stepX = ((frame.x * cosine + frame.z * sine) * distance) / n;
    const stepZ = ((frame.x * sine - frame.z * cosine) * distance) / n;
    courtStep(blocks, player, stepX, stepZ);
  }
  const stride = Math.floor(player.bob / TURN - 0.75);
  player.bob += 3.16 * Math.hypot(player.x - before.x, player.z - before.z);
  // A foot lands as the eye is lowest.
  if (Math.floor(player.bob / TURN - 0.75) > stride) frame.hear?.('court.step');
}
