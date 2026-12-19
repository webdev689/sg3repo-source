// Keep both instruments on the immediate threat until the lock is reachable.
// The sounds have an on-screen equivalent even when the audio bus is muted.
import type { Run } from '../run.ts';

export function firstContact({
  step,
  age,
  contactClosed,
  sites,
}: Pick<Run, 'step' | 'age' | 'contactClosed' | 'sites'>) {
  if (step !== 'breach' || sites.some((s) => s.linked)) return;
  if (contactClosed) {
    if (age < 2.8) return ['INTAKE   /   VENTILATION', 'Scraping in the ducts'] as const;
    if (age < 5.55) return ['FIRST CONTACT   /   LATTICE', 'Watch both vents'] as const;
    if (age < 9.2) return ['INTAKE   /   PRESSURE DOOR', 'Pounding behind the door'] as const;
    return ['INTAKE   /   LOCK FAILURE', 'Stand clear'] as const;
  }
  if (age >= 9.62 && age < 13.28) return ['FIRST CONTACT   /   LATTICE', 'Repel the Husks'] as const;
  return;
}
