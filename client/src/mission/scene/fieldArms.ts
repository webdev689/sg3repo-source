import { fieldIdentity } from '../../platform/fieldIdentity.ts';
import { selectUtility } from '../arms/fieldUtility.ts';
import { fieldBuffs } from '../arms/weaponBuffs.ts';
import { rankForService } from '../arms/soldierRank.ts';
import { Arms, Crew } from './elsewhere.ts';
import { ctx, edge, prefs, profile, run, touchMode, padMode } from './frame.ts';
import type { WeaponState } from './weapon.ts';

/** The avatar responsible for the mission shares its look with the first-person rig. */
export function drawFieldArms(state: WeaponState, orbitalWrist = 0) {
  const member = fieldIdentity(profile);
  const slot = run.dead ? undefined : run.utility;
  selectUtility(slot);
  Arms.draw(
    ctx,
    orbitalWrist ? { ...state, orbitalWrist } : state,
    edge,
    {
      callsign: member.call || 'Four',
      soldierRank: rankForService(profile.soldierServicePoints),
      portrait: Crew.portrait(member.look, prefs.steady ? 0 : run.t, false, undefined, run),
      mode: touchMode ? 'touch' : padMode ? 'pad' : 'keys',
    },
    fieldBuffs(run, touchMode),
    slot,
  );
}
