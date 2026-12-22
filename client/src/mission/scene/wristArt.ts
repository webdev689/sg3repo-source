// First-person and local map views sample one lift, scan and finger-contact clock.
import { fieldIdentity } from '../../platform/fieldIdentity.ts';
import { boot } from '../arms/sheets.ts';
import { wristView } from '../arms/wrist.ts';
import { load } from '../crew/atlas.ts';
import { wristCell } from '../crew/wrist.ts';
import { wristClock } from '../crew/wristPose.ts';
import { ctx, edge, prefs, profile, run } from './frame.ts';

export async function prepareWrist(): Promise<void> {
  await Promise.all([boot(), load()]);
}

export function wristActor(progress: number, time: number, tap = -1, closing = false): OffscreenCanvas {
  return wristCell(
    fieldIdentity(profile).look,
    wristClock(progress, prefs.steady ? 0 : time, prefs.steady ? -1 : tap, closing),
  );
}

/** Draw under the projected panel. Call in the HUD's centered 768×432 reference coordinates. */
export function drawWrist(progress: number, time: number, tap = -1, closing = false) {
  if (progress <= 0) return;
  const tone = profile.steel && profile.drill ? 'Bionic' : fieldIdentity(profile).look.skin;
  // The safe-area origin can be higher than the physical screen's midpoint.
  const below = edge.h - (edge.t + edge.b) / 2 - 432;
  wristView(ctx, tone, run.p.yaw, progress, prefs.steady ? 0 : time, tap, closing, prefs.steady, below);
}
