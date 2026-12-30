// The launcher's update notes: each merged pull request's patch notes (`patchNotes.ts`) written into ChatGPT's feed,
// `site/launcher/dispatch.json`, before its own notes, as each deploy stages the launcher. The feed's stories and
// archived notes stay as they are. A short headline and guide can accompany a release while its note is present.
//
//     node tools/patch-notes/launcherNotes.ts <patch-notes.json> <dispatch.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { type PatchNote, notesOf } from '../../shared/patchNoteFile.ts';

/** The category and the picture a pull request's note shows, both among ChatGPT's own, and the heading over its lines
 *  after the first, which leads it. */
export const CATEGORY = 'Release';
export const IMAGE = 'front.jpg';
export const CHANGES = 'Changes';

/** A note as the launcher reads it: its sections each a heading over a list. */
export interface LauncherNote {
  readonly id: string;
  readonly date: string;
  readonly category: string;
  readonly guideId?: string;
  readonly title: string;
  readonly image: string;
  readonly lead: string;
  readonly sections: readonly (readonly [string, readonly string[]])[];
}

/** The feed, the parts written; the rest is kept as it is. */
export interface Feed {
  readonly revision: string;
  /** Optional short headline and guide for a release while it is present in the merged notes. */
  readonly coverage?: Readonly<Record<string, readonly [string, string]>>;
  readonly notes: readonly LauncherNote[];
}

/** A pull request's notes as the launcher shows a note: dated the day it merged, its first line its lead. */
export function launcherNoteOf(note: PatchNote): LauncherNote {
  const [lead = '', ...rest] = note.lines;
  return {
    id: `pr-${note.number}`,
    date: new Date(note.merged).toISOString().slice(0, 10),
    category: CATEGORY,
    title: note.title,
    image: IMAGE,
    lead,
    sections: rest.length > 0 ? [[CHANGES, rest]] : [],
  };
}

/** The feed's revision once `newest` is in it. The launcher takes a feed as news only where its revision sorts after
 *  the one it holds, read as text: so the merge's time is added to ChatGPT's revision of the same day, or to `.0` on a
 *  later day, and a later merge or a later revision of ChatGPT's sorts after either. As ChatGPT's own, a day's tenth
 *  revision sorts before its ninth. */
export function revisionOf(given: string, newest: PatchNote): string {
  const [day = '', time = ''] = new Date(newest.merged).toISOString().split('T');
  const clock = time.slice(0, 8).replaceAll(':', '');
  const givenDay = given.slice(0, 10);
  if (day < givenDay) return given;
  return day === givenDay ? `${given}${clock}` : `${day}.0${clock}`;
}

/** `feed` with `notes` (newest first) in it, newest first by day, a pull request's before ChatGPT's of the same day. */
export function feedWith<Given extends Feed>(feed: Given, notes: readonly PatchNote[]): Given {
  const [newest] = notes;
  if (!newest) return feed;
  const releases = notes.map((note) => {
    const release = launcherNoteOf(note);
    const pairing = feed.coverage?.[release.id];
    return pairing ? { ...release, title: pairing[0], guideId: pairing[1] } : release;
  });
  const all = [...releases, ...feed.notes].sort((first, second) => second.date.localeCompare(first.date));
  return { ...feed, revision: revisionOf(feed.revision, newest), notes: all };
}

if (import.meta.main) {
  const [notesPath, feedPath] = process.argv.slice(2);
  if (notesPath === undefined || feedPath === undefined) {
    process.stderr.write('usage: node tools/patch-notes/launcherNotes.ts <patch-notes.json> <dispatch.json>\n');
    process.exitCode = 2;
  } else {
    const notes = notesOf(JSON.parse(readFileSync(notesPath, 'utf8')));
    if (!notes) throw new Error(`${notesPath} holds no list of notes`);
    const feed = JSON.parse(readFileSync(feedPath, 'utf8')) as Feed;
    writeFileSync(feedPath, `${JSON.stringify(feedWith(feed, notes), null, 2)}\n`);
    process.stdout.write(`update notes: ${notes.length} from pull requests, ${feed.notes.length} of ChatGPT's\n`);
  }
}
