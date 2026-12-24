// The two vehicles any mission can draw, loaded once however many scenes ask for them.
import { loadMeerkat, type MeerkatRig } from '../field/meerkatRig.ts';
import { loadPanther, type PantherRig } from '../field/pantherRig.ts';

export let motors: { readonly panther: PantherRig; readonly meerkat: MeerkatRig };
let pending: Promise<void> | undefined;

export function loadMotors(): Promise<void> {
  return (pending ??= Promise.all([loadPanther(), loadMeerkat()]).then(
    ([panther, meerkat]) => {
      motors = { panther, meerkat };
    },
    (error: unknown) => {
      // The next scene that needs them asks again.
      pending = undefined;
      throw error;
    },
  ));
}
