// What an effect the rules named sounds as. They share names across traversal, so the pose on the tick tells them
// apart: only a boost fires the pack, and a ledge grab comes before the later foot plant. What another commander's body
// does is told by their pose, from where they are. An ordnance weapon's own and a fitted gun's reload are their tracks'
// (`heavyTrack.ts`, `reloadTrack.ts`).
import { mateNear } from '../mission/squad.ts';
import { bladeFoundry } from '../platform/armory.ts';
import { meleeStats } from '../../../shared/crew/meleeStats.ts';
import type { Spot } from '../platform/messages.ts';
import type { MissionEvent } from '../rules/mission.ts';
import type { FieldRun } from './menuState.ts';
import { inHands } from './heavyTrack.ts';
import { isReload } from './reloadTrack.ts';

type Effect = Extract<MissionEvent, { kind: 'fx' }>;

/** The effect's name, its side, and the voice and place it is heard with, where they differ. */
export function bodySound(
  { name, pan, voice, at }: Effect,
  run: FieldRun | null,
): [string, number, (string | null)?, (Spot | undefined)?, number?] {
  if (inHands(name) || isReload(name)) return [name, pan, null];
  // The room gives a Shrike its own events but shares the Flicker's old fallback voices.
  if (name === 'shrikeCharge' && voice) return [name, pan, 'shrike.lock', at];
  if (name === 'shrikeFire' && voice) return [name, pan, 'shrike.dive', at];
  const other = at && run ? mateNear(run, at, ({ seat }) => seat !== undefined) : undefined;
  const motion = (at ? other : run)?.p.motion;
  if (voice === 'dash' && motion?.kind === 'slide') return [name, pan, 'scrape', at];
  if (voice === 'step' && motion) {
    if (motion.kind === 'jump') return [name, pan, 'boot', at];
    if (motion.kind === 'ground' && motion.impact > 0.27) return [name, pan, 'landing', at];
    if ((motion.kind === 'climb' || motion.kind === 'mantle') && motion.tick <= 2) return [name, pan, 'cloth', at];
  }
  if (voice?.startsWith('blade')) {
    const actor = at ? other : run;
    const maker = actor ? bladeFoundry(actor, (!at && run?.profile.starter) || 'Crimson') : 'Crimson';
    const move = actor?.blade;
    const pattern = move?.melee ?? actor?.melee;
    // A contact is emitted by the room at the actual hit. Only a stroke follows the swing clock.
    if (pattern && pattern !== 'honorblade' && move && move.action !== 'idle' && voice !== 'bladeImpact') {
      const pace = meleeStats.honorblade[move.action][0] / meleeStats[pattern][move.action][0];
      return [name, pan, voice + maker, at, pace];
    }
    return [name, pan, voice + maker, at];
  }
  return [name, pan, voice, at];
}
