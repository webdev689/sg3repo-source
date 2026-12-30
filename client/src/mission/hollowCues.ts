// The same clock drives the footprints in the hull, the positional sounds
// and the visor transcripts. The room may advance several ticks per frame.
import type { HollowState } from '../rules/mission.ts';
import { section } from './passages.ts';

function knock(voice: string, at: number, z: number, side: number, half: number) {
  const wall = section(z)!;
  return { beat: 2, voice, at, x: wall.x + side * (wall.r - 0.17), z, side, half };
}

export const knocks = [
  knock('doorHit1', 0.45, 414.8, 1, 6),
  knock('doorHit2', 0.98, 409.7, -1, 9),
  knock('doorHit3', 1.65, 405.9, 1, 11),
] as const;

const hull = { beat: 3, voice: 'hullFlex', at: 0.24, x: -17, z: 384, half: 18 };
const crack = { beat: 6, voice: 'axis.crystal', at: 0.13, x: 5.15, z: 335, half: 14 };
const shards = { beat: 7, voice: 'looseGlass', at: 0.71, x: 5.15, z: 335, half: 12 };
export const hollowCues = [...knocks, hull, crack, shards];

type Clock = Pick<HollowState, 'beat' | 'since'>;
export function crossesCue(now: Clock, before: Clock, cue: { beat: number; at: number }) {
  return (
    now.beat === cue.beat &&
    now.since >= cue.at &&
    (before.beat < cue.beat || (before.beat === cue.beat && before.since < cue.at))
  );
}

export function soundCaption({ beat, since }: Clock) {
  if (beat === 2 && since >= knocks[0].at && since < knocks[2].at + 0.77)
    return ['TRIAGE   /   VENTILATION', 'Knocking in the walls'] as const;
  if (beat === hull.beat && since >= hull.at && since < hull.at + 2.07)
    return ['WARD   /   PRESSURE', 'The hull groans'] as const;
  if (beat === crack.beat && since >= crack.at && since < crack.at + 2.26)
    return ['OBSERVATION BAY', 'Glass breaking overhead'] as const;
  if (beat === shards.beat && since >= shards.at && since < shards.at + 1.52)
    return ['OBSERVATION BAY', 'Glass falling to the deck'] as const;
  return;
}
