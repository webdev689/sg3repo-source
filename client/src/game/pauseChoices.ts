// Clothes the player picks for their commander: what the run takes, or null where it would not.
import { stageOf } from '../platform/introStage.ts';
import { debriefed } from '../platform/missionAccess.ts';
import type { Choice } from '../platform/messages.ts';
import { wardrobeOf } from '../platform/wardrobe.ts';
import type { MissionFile } from '../rules/mission.ts';
import { canDress, type FieldRun } from './menuState.ts';

type Chosen<K extends Choice['kind']> = Extract<Choice, { kind: K }>;

/** The outfit and headwear chosen: none where they are worn already, where the commander does not have them, or where
 *  the player may not dress. From the pause menu (`paused`) the run must be paused; elsewhere the clothes name
 *  their `owner`, the one commander `alone` on this device, home on the ship. */
export function wardrobeAct(
  run: FieldRun,
  profile: MissionFile,
  { outfit, headset, owner }: Chosen<'wardrobe'>,
  { alone, paused }: { readonly alone: boolean; readonly paused: boolean },
) {
  const owned = wardrobeOf(profile);
  if (!canDress(run) || !owned.outfit.includes(outfit) || !owned.headset.includes(headset)) return null;
  if (owner !== undefined) {
    if (!alone || owner !== profile.alias || !profile.cleared || stageOf(profile.save).screen !== 'hub') return null;
    const { screen } = stageOf(run.step);
    if (screen !== 'hub' && !(run.paused && debriefed(run))) return null;
  } else if (!paused) return null;
  return profile.look.outfit === outfit && profile.look.headset === headset ? null : { outfit, headset };
}
