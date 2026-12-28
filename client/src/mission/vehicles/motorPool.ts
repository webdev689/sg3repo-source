// The two vehicles any mission can draw, loaded once however many scenes ask for them.
import { SCALE } from '../field/meerkatGauge.ts';
import { loadMeerkat, type MeerkatRig } from '../field/meerkatRig.ts';
import { loadPanther, type PantherRig } from '../field/pantherRig.ts';
import { distanceRig } from './vehicleLod.ts';

type Rigs = { readonly panther: PantherRig; readonly meerkat: MeerkatRig };
export let motors: Rigs;
export let distantMotors: Rigs;
let pending: Promise<void> | undefined;

export function loadMotors(): Promise<void> {
  return (pending ??= Promise.all([loadPanther(), loadMeerkat()]).then(
    ([panther, meerkat]) => {
      // Weld once, before play. Both rigs use a 14 cm cell in world space.
      distantMotors = { panther: distanceRig(panther, 0.14), meerkat: distanceRig(meerkat, 0.14 / SCALE) };
      motors = { panther, meerkat };
    },
    (error: unknown) => {
      // The next scene that needs them asks again.
      pending = undefined;
      throw error;
    },
  ));
}
