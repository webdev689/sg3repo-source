// The patch notes file each deploy writes beside the launcher (`tools/patch-notes/patchNotes.ts`): the notes of the
// latest pull requests merged, newest first. The launcher's feed is filled from it, and the Discord bot posts it.
// Nothing here needs a browser or Node.

/** One pull request's notes for players: its number, the title they read, when it was merged, and its lines. */
export interface PatchNote {
  readonly number: number;
  readonly title: string;
  readonly merged: string;
  readonly lines: readonly string[];
}

/** The file beside the launcher's feed, its address there, and the most notes, lines and characters a note or line
 *  holds. */
const PATCH_NOTES_FILE = 'patch-notes.json';
export const PATCH_NOTES_URL = `https://stargrim.com/launcher/${PATCH_NOTES_FILE}`;
export const NOTES_MOST = 12;
export const LINES_MOST = 12;
export const TITLE_MOST = 80;
export const LINE_MOST = 300;

const isText = (value: unknown, most: number): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= most;
const isTime = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));

/** The notes `json` holds, each checked, newest first; null where it is no list of notes. */
export function notesOf(json: unknown): PatchNote[] | null {
  const listed = (json as { readonly notes?: unknown } | null)?.notes;
  if (!Array.isArray(listed)) return null;
  return listed
    .flatMap((note: Record<string, unknown>) => {
      const lines = Array.isArray(note?.['lines']) ? note['lines'].filter((line) => isText(line, LINE_MOST)) : [];
      const fine =
        Number.isSafeInteger(note?.['number']) && isText(note['title'], TITLE_MOST) && isTime(note['merged']);
      if (!fine || lines.length === 0) return [];
      return [
        {
          number: note['number'] as number,
          title: note['title'] as string,
          merged: note['merged'] as string,
          lines: lines.slice(0, LINES_MOST),
        },
      ];
    })
    .sort((first, second) => Date.parse(second.merged) - Date.parse(first.merged))
    .slice(0, NOTES_MOST);
}

/** The notes merged after `through`, oldest first: what a post about them tells of next. */
export const notesAfter = (notes: readonly PatchNote[], through: string): PatchNote[] =>
  notes.filter((note) => Date.parse(note.merged) > Date.parse(through)).reverse();
