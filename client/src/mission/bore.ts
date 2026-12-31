// The room owns recoil. A newer look can arrive between snapshots. Add the room's offset once to that
// latest input when drawing. Never send the displaced view back as a mouse or stick command.
import type { MissionState } from '../rules/mission.ts';

type Look = { readonly yaw: number; readonly pitch: number };
type Kick = MissionState['kick'];

export function boreLook({ yaw, pitch }: Look, kick: Kick) {
  if (!kick) return { yaw, pitch };
  const azimuth = yaw + kick.yaw;
  return {
    yaw: Math.abs(azimuth) > Math.PI ? Math.atan2(Math.sin(azimuth), Math.cos(azimuth)) : azimuth,
    pitch: Math.max(-1.28, Math.min(1.26, pitch + kick.pitch)),
  };
}

/** Use the bore before this round's impulse. A miss may not have a surface or a visible end to its trace. */
export function firedLook({ p, kick }: Pick<MissionState, 'p' | 'kick'>) {
  return kick ? { yaw: kick.shotYaw, pitch: kick.shotPitch } : { yaw: p.yaw, pitch: p.pitch };
}
