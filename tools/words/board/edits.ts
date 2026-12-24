// What the text board and the script that takes its edits in both know: a line of the game, an edit of one, and what an
// edit should be told before it is saved.
import { breaches, type Kind, type Term } from '../breaches.ts';

export interface Line {
  /** The words' own id: the same words in two places are one edit. */
  readonly id: string;
  readonly file: string;
  /** Where it stands among its file's lines. */
  readonly place: number;
  readonly line: number;
  readonly text: string;
  readonly kind: Kind;
  readonly area: string;
  /** The part of the game the line is in, and its place there. */
  readonly part: string;
  readonly within?: string;
  /** What must be so for a player to hear it. */
  readonly when?: string;
  /** Who says it, and in how many seconds. */
  readonly who?: string;
  readonly seconds?: number;
  /** What fills each `{}`. */
  readonly fills?: readonly string[];
}

/** One saved edit. `was` is the line as the owner saw it. */
export interface Edit {
  readonly id: string;
  readonly was: string;
  readonly to: string;
  readonly note: string;
}

/** An edit in the game's own typing: its quotes, and one space between words. */
export const tidy = (text: string): string =>
  text
    .replace(/"([^"]*)"/g, '“$1”')
    .replaceAll("'", '’')
    .replace(/\s+/g, ' ')
    .trim();

const letters = (text: string) => text.replace(/\*[^*]*\*/g, '').length;
/** The most letters a second any line of the game is said at. A sound's caption is read, not said. */
export const fastest = (lines: readonly Line[]): number =>
  Math.max(0, ...lines.map(({ text, seconds, who }) => (seconds && who !== 'Sound' ? letters(text) / seconds : 0)));

/** What a line is once it says `to`: a spoken line is a bark when it ends in a shout. */
export const kindOnce = ({ kind }: Line, to: string): Kind =>
  kind === 'line' || kind === 'bark' ? (to.endsWith('!') ? 'bark' : 'line') : kind;

/** What the owner should know of an edit: the laws on text it breaks, a value it loses, a line too long for its time.
 *  None of it stops a save. */
export function remarksOn(line: Line, to: string, terms: readonly Term[], quickest: number): string[] {
  if (!to) return ['Empty: Claude will take this line out of the game.'];
  const values = (text: string) => (text.match(/\{\w*\}/g) ?? []).sort().join();
  const found = breaches({ text: to, kind: kindOnce(line, to) }, terms).map(
    (each) => each.charAt(0).toUpperCase() + each.slice(1),
  );
  if (values(to) !== values(line.text)) found.push('Keep each {}: the game fills it in');
  if (line.seconds && letters(to) / line.seconds > quickest)
    found.push(`Long for its ${line.seconds} seconds: Claude will give it more time`);
  return found;
}
