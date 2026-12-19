// Long runs have a destination plate at each end. Don't advertise the next
// encounter while the player is still several blind turns away from it.
import { briefingZ } from '../../platform/briefings.ts';
import { runs } from '../passages.ts';
import type { Step } from '../run.ts';

export const rifleZ = 294;
export const powerExit = 190.3;
export const launchZ = -48.65;

export const bays = [
  { near: 203, far: 190, station: 196 },
  { near: 76, far: 63, station: 70 },
] as const;

const doors = [
  { name: 'Triage', destination: 'Intake', title: 'Reach the intake', threshold: briefingZ.search },
  { name: 'Pumps', destination: 'Power', title: 'Reach the power deck', threshold: briefingZ.breach },
  { name: 'Quarantine', destination: 'Archive', title: 'Reach the archive', threshold: briefingZ.survivors },
  { name: 'Ossuary', destination: 'Drop zone', title: 'Reach the drop zone', threshold: -48 },
].map((door, i) => ({ ...door, z: i === 3 ? launchZ : runs[i]!.at(-1)!.z }));

/** Unlock the second task row when Venn gives the order in the approach.
 *  The same threshold governs touch, gamepad and keyboard selection. */
export function unbriefed(step: Step, z: number) {
  return (step === 'breach' && z > doors[1]!.threshold) || (step === 'survivors' && z > doors[2]!.threshold);
}

export function transit(step: Step, z: number, complete: boolean, clear: boolean, furthest = z) {
  // Backing away from the intake still requires a turn-by-turn bearing.
  if (step === 'search' && z > doors[0]!.threshold) return doors[0];
  if (step === 'survivors' && complete && clear && z <= runs[3]![0]!.z && z > doors[3]!.threshold) return doors[3];
  if (unbriefed(step, furthest)) return doors[step === 'breach' ? 1 : 2];
  return undefined;
}

/** Location follows the pilot, including a return through a cleared bay.
 *  The active assignment can be several decks farther forward. */
export function sector(z: number, drill: boolean) {
  if (drill) return 'THROW DRILL';
  for (let i = 0; i < runs.length; i++) {
    const run = runs[i]!;
    if (z > run.at(-1)!.z) return doors[i]!.name.toUpperCase();
    if (z > (runs[i + 1]?.[0]?.z ?? -52.4)) return doors[i]!.destination.toUpperCase();
  }
  return z < -79.74 ? 'AIRLOCK' : 'VAULT';
}
