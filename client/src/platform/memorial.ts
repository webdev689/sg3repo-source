import type { BlurbLine } from './messages.ts';
import type { CourtArchive, Remembrance } from './courtPulse.ts';
import { calls } from './lastShiftCalls.ts';
import { records, storyPages } from './lastShiftRecords.ts';

type Page = Remembrance & { lines?: readonly BlurbLine[] };

/** The player's own fallen, the names each roll brought home, and what the recorders kept. A recording rests on its
 *  last line, by the one who stayed. */
export function memorialPages(archive?: CourtArchive) {
  const shown: Page[][] = [archive?.fallen.slice() ?? [], [], []];
  for (const entry of archive?.finds ?? []) {
    const page = storyPages.find(({ id }) => id === entry.id);
    if (!page || page.kind === 'document') continue;
    const subtitle = [entry.world, entry.district].join('  /  ');
    if (page.kind === 'roll') {
      const detail = records[page.place].names.join(', ');
      shown[1]!.push({ title: entry.site, subtitle, detail, note: [page.who, entry.room].join(' · ') });
      continue;
    }
    const lines = calls[page.place].opened.map(([duration, speaker, text]) => {
      return { speaker, text, duration, channel: 'recording' as const };
    });
    const { speaker, text } = lines.at(-1)!;
    shown[2]!.push({ title: speaker, subtitle, detail: text, note: [entry.site, entry.room].join(' · '), lines });
  }
  return shown;
}
