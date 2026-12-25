// A crew from before ranks asked five times as much service, and guns and mastery ten times the experience: what each
// had earned is counted up with them, so that every rank and level stays exactly as far along as it was.

const row = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object';
const rows = (all: unknown) => (Array.isArray(all) ? all.filter(row) : []);

function times(record: Record<string, unknown>, key: string, much: number) {
  if (typeof record[key] === 'number') record[key] *= much;
}

/** Counts `crew` as it is asked now, once. Gives whether it had to. */
export function paced(crew: unknown): boolean {
  if (!row(crew) || crew['paced'] === true) return false;
  for (const person of rows(crew['soldiers'])) times(person, 'points', 5);
  for (const gun of rows(crew['guns'])) times(gun, 'xp', 10);
  const { mastery } = crew;
  if (row(mastery)) for (const model of Object.keys(mastery)) times(mastery, model, 10);
  crew['paced'] = true;
  return true;
}
