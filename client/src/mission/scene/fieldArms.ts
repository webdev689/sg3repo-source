import { fieldIdentity } from '../../platform/uniformIdentity.ts';
import { selectUtility } from '../arms/fieldUtility.ts';
import type { Identity } from '../arms/hud.ts';
import { fieldMotion } from '../hudMotion.ts';
import { fieldBuffs } from '../arms/weaponBuffs.ts';
import { rankForService } from '../arms/soldierRank.ts';
import { Arms, Crew } from './elsewhere.ts';
import { ctx, edge, prefs, profile, run, touchMode, padMode } from './frame.ts';
import type { WeaponState } from './weapon.ts';

/** Whoever the badge in the corner shows. */
export function pilot(): Identity {
  const member = fieldIdentity(profile);
  return {
    callsign: member.call || 'Four',
    soldierRank: rankForService(profile.soldierServicePoints),
    portrait: Crew.portrait(member.look, prefs.steady ? 0 : run.t, false, undefined, run),
    prefs,
    mode: touchMode ? 'touch' : padMode ? 'pad' : 'keys',
  };
}

/** The avatar responsible for the mission shares its look with the first-person rig. */
export function drawFieldArms(state: WeaponState, orbitalWrist = 0) {
  const slot = run.dead ? undefined : run.utility;
  selectUtility(slot);
  const buffs = state.gun ? fieldBuffs(run, touchMode) : undefined;
  // The boost gauge immediately reclaims the empty effect row. A switch of weapons
  // also invalidates the previous gun's timers, even when the row is left clear.
  if (!buffs && (profile.boostPack || state.gun !== run.weaponEffects?.weapon)) fieldMotion.forget('buffs');
  Arms.draw(ctx, orbitalWrist ? { ...state, orbitalWrist } : state, edge, pilot(), buffs, slot);
}
