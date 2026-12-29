// The briefing and map use the same capture rate and next-flight comparison as the room.
import { afterExtraction, MARKS, relayLead, RUN_LIMIT } from '../../../shared/war/fleet.ts';

export function relayRecord(marks: number, runs = marks) {
  const ratio = runs ? marks / runs : 0;
  const rate = runs ? Math.round(ratio * 100) + '%' : 'Pending';
  const count = runs ? runs + (runs === RUN_LIMIT ? '+' : '') + (runs === 1 ? ' run' : ' runs') : 'No runs';
  return { marks, runs, ratio, rate, count };
}

type Record = ReturnType<typeof relayRecord>;

/** A forecast is conditional on the current standings and an extraction. It never awards a mark. */
export function nextFlight(ours: Record, theirs: Record, post: string) {
  if (ours.marks >= MARKS) return 'Your fleet has all its marks. The battle still counts.';
  if (!theirs.runs) return 'No enemy runs yet. A mark only damages their escorts.';
  function result(secured: boolean) {
    const next = afterExtraction(ours.marks, ours.runs, secured);
    const lead = relayLead(next.marks, next.runs, theirs.marks, theirs.runs);
    return lead > 0 ? 'lead' : lead < 0 ? 'trail' : 'tie';
  }
  const secured = result(true),
    missed = result(false);
  if (secured === missed) return 'Hold ' + post + ' to damage escorts. You still ' + secured + '.';
  return 'Next run with ' + post + ' · ' + secured + '     Without ' + post + ' · ' + missed;
}
