import { commandRecord } from '../../../shared/crew/commandRecord.ts';
import { localCrew } from '../../../shared/crew/starfarer.ts';
import { quarters } from '../../../shared/crew/quarters.ts';
import type { CourtArchive, CourtRequest } from '../platform/courtPulse.ts';
import type { CrewBook } from './crewBook.ts';
import { courtFinds } from './evidenceBook.ts';

export function courtArchive(
  { alias, localCrew: local }: CourtRequest,
  book: CrewBook,
  store: Parameters<typeof courtFinds>[0],
): CourtArchive {
  const finds = courtFinds(store, alias, !local);
  const result = { finds: finds ?? [], missingEvidence: !finds };
  try {
    const record = commandRecord(localCrew(book.open, alias), alias);
    const crew = quarters(book.open, alias);
    const fallen = (crew?.memorial ?? []).map((person) => ({
      title: person.name || person.call,
      subtitle: [person.rank, person.call, person.faction].filter(Boolean).join('  /  '),
      detail: [person.place, person.cause].filter(Boolean).join(' · '),
      note: person.messages.at(-1) || person.missions + ' missions  ·  ' + person.rescues + ' rescues',
    }));
    return { ...result, fallen, missingCrew: !crew, decorated: !!record && (record.wins >= 5 || record.rescues >= 3) };
  } catch {
    return { ...result, fallen: [], missingCrew: true, decorated: false };
  }
}
