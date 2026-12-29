// What a fight for command posts puts on the screen of its vehicles: the enemy's marked out for whoever is on foot, and
// the readings of whoever is at a gun. All of it is the chase's.
import { fieldMotion } from '../hudMotion.ts';
import type { Run } from '../run.ts';
import { ballisticSight } from './gunSight.ts';
import { drivePanel } from './calledHud.ts';
import { withGear, stationGun, type Mount } from '../mount.ts';
import { foesOf } from './conquestArmour.ts';
import { damageFilm, damageNumbers, feedback } from './feedback.ts';
import { fieldLayout } from '../arms/hud.ts';
import { ctx, edge, near, run } from './frame.ts';
import { bracket, crosshair, gunPanel, hull } from './rideHud.ts';
import { max } from './shared.ts';
import { strikeFlash } from './strikeScene.ts';

/** Metres within which a soldier on foot is shown the enemy's vehicles. */
const told = 85;

/** The enemy's vehicles marked out for whoever is on foot. */
export function markFoes(conquest: NonNullable<Run['conquest']>) {
  for (const foe of foesOf(conquest, told)) if (near(foe.car.x, foe.car.z) < 2.4 * told) bracket(foe, false, false);
}

/** What whoever is at the gun of a field vehicle reads, but for what they read on foot as well. */
export function gunReadings(conquest: NonNullable<Run['conquest']>, ride: Mount) {
  const car = run.vehicles?.find(({ id }) => id === ride.id);
  if (!car) return;
  damageFilm();
  damageNumbers(false);
  for (const foe of foesOf(conquest, 160)) bracket(foe, ride.marked === foe.car.id, false);
  const driving = withGear(car, conquest);
  const arm = stationGun(driving);
  if (arm === 'roof') crosshair(driving, ride);
  else if (arm !== 'rack') ballisticSight(driving, ride);
  strikeFlash();
  feedback();
  hull(car, max(0, car.hp), car.full);
  if (driving.roam) drivePanel({ ...driving, roam: driving.roam }, ride);
  else if (arm !== 'rack') fieldMotion.draw(ctx, 'weapon', () => gunPanel(driving, ride, fieldLayout(edge).foot));
}
