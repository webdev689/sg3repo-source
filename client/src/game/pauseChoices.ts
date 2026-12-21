// What a press in the pause menu asks of the run, or null where the run would not take it: a weapon taken up or
// reloaded from the pack, and an outfit put on.
import { style } from '../mission/crew/look.ts';
import { stageOf } from '../platform/introStage.ts';
import { inMission } from '../platform/missionAccess.ts';
import type { Choice } from '../platform/messages.ts';
import type { MissionFile } from '../rules/mission.ts';
import { canDress, canOperate, type FieldRun, type Kit } from './menuState.ts';

type Chosen<K extends Choice['kind']> = Extract<Choice, { kind: K }>;

/** Whether the player may change their weapon from the pack: armed, on their feet, and in the field. */
export const canEquip = (run: FieldRun, profile: MissionFile): boolean =>
  inMission(run.step, profile.practice, profile.drill) && canOperate(run) && !!run.gun;

/** The pack's `action` on the weapon it names: none where the player has not that weapon, holds it already, or would
 *  reload one that is full. */
export function packAct(run: FieldRun, profile: MissionFile, { action }: Chosen<'packAction'>, guns: Kit['guns']) {
  const gun = action === 'secondary' ? 'Gatling' : action === 'primary' ? profile.starter : run.gun;
  if (!gun || run.ammo[gun] === undefined) return null;
  const full = run.armory?.foundry === gun ? run.armory.mag : guns[gun].mag;
  return (action === 'reload' ? run.ammo[gun] >= full : gun === run.gun) ? null : action;
}

/** The outfit and headset chosen: none where they are worn already or are no such clothes, or where the player may not
 *  dress. From the pause menu (`paused`) the run must be paused; elsewhere the clothes name their `owner`, the one
 *  commander `alone` on this device, home on the ship. */
export function wardrobeAct(
  run: FieldRun,
  profile: MissionFile,
  { outfit, headset, owner }: Chosen<'wardrobe'>,
  { alone, paused }: { readonly alone: boolean; readonly paused: boolean },
) {
  const valid = style({ outfit, headset });
  if (!canDress(run) || valid.outfit !== outfit || valid.headset !== headset) return null;
  if (owner !== undefined) {
    if (!alone || owner !== profile.alias || !profile.cleared || stageOf(profile.save).screen !== 'hub') return null;
    const { screen } = stageOf(run.step);
    if (screen !== 'hub' && !(screen === 'debrief' && run.paused && run.age >= 10)) return null;
  } else if (!paused) return null;
  return profile.look.outfit === outfit && profile.look.headset === headset ? null : { outfit, headset };
}
