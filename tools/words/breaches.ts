// What in one line breaks the laws on text that a machine can read. It touches no file, so the owner's text board
// (tools/words/board/) checks a line with it as it is typed.

/** What a line is, where the code makes it plain. A `bark` is a spoken line that is shouted. */
export type Kind = 'label' | 'heading' | 'message' | 'hover' | 'line' | 'bark' | '';

/** The most words of each kind of line. */
export const MOST: Readonly<Record<Kind, number>> = {
  label: 3,
  heading: 6,
  message: 12,
  hover: 25,
  line: 14,
  bark: 5,
  '': 40,
};
export const SENTENCE_MOST = 25;

/** Words that sell or pad instead of saying. */
const PADDING =
  /\b(seamless(ly)?|delve|elevate|embark|unleash|vibrant|bustling|a testament to|tapestry of|in the world of|dive into|whether you're|not (just|only|merely)|simply|please note|rest assured|it's worth noting|game-?changer|click here|make sure|don't forget|remember to|be sure to|in order to)\b/i;
const NEVER_IN_A_MESSAGE = /\b(sorry|please|oops|unfortunately)\b|!/i;
const DASH = /[\u2012-\u2015]| - |--/;
/** A range (`3–18 letters`) is no dash. */
const RANGE = /(\d|[A-Z]|\})\u2013(\d|[A-Z]|\{)/g;
/** Marks that part one label from the next: `RAUM / SOL COURT` is two labels. */
const PARTED = /\s[/·◆|]\s/;

export interface Term {
  readonly say: string;
  readonly never: readonly string[];
}

/** The rows of the term list. */
export function termsOf(note: string): Term[] {
  const rows = note.split('\n').filter((line) => /^\|.*\|$/.test(line.trim()));
  return rows.slice(2).map((row) => {
    const [, , say = '', never = ''] = row.split('|').map((cell) => cell.trim());
    return { say, never: never.split(',').flatMap((word) => word.trim() || []) };
  });
}

export const wordList = (text: string) => text.split(/\s+/).filter((word) => /[\p{L}\p{N}]|\{\}/u.test(word));
const sentences = (text: string) => text.split(/(?<=[.!?][”"’')]*)\s+/).filter((part) => wordList(part).length);
/** Effects a performed line names between asterisks are heard, and never said. */
const said = (text: string) => text.replace(/\*[^*]*\*/g, ' ');

/** What breaks the laws in one line, each as a message. */
export function breaches(
  { text, kind }: { readonly text: string; readonly kind: Kind },
  terms: readonly Term[] = [],
): string[] {
  const found: string[] = [];
  const plain = said(text).replaceAll('’', "'");
  const words = wordList(plain);
  const parts = sentences(plain);
  const spoken = kind === 'line' || kind === 'bark';
  const what = { label: 'a label', hover: 'a hover line', line: 'a spoken line', '': 'a line' }[kind as 'label'];
  if (words.length > MOST[kind]) found.push(`${words.length} words: ${what ?? 'a ' + kind} holds ${MOST[kind]}`);
  const longest = Math.max(0, ...parts.map((part) => wordList(part).length));
  if (longest > SENTENCE_MOST) found.push(`a sentence of ${longest} words: a sentence holds ${SENTENCE_MOST}`);
  if (kind === 'message' && parts.length > 1) found.push(`${parts.length} sentences: a message is one`);
  if (kind === 'message' && NEVER_IN_A_MESSAGE.test(plain)) found.push('a message never says sorry, please or "!"');
  if (DASH.test(text.replace(RANGE, '$1$2'))) found.push('a dash: a pause is a full stop');
  if (spoken && /…|\.\.\./.test(text)) found.push('an ellipsis: a pause is a full stop');
  const shouts = (label: string) => wordList(label).filter((word) => /\p{L}{2}/u.test(word)).length > 2;
  if (plain.split(PARTED).some((label) => shouts(label) && !/\p{Ll}/u.test(label)))
    found.push('all capitals: only a label of one or two words may be');
  const padding = PADDING.exec(plain);
  if (padding && words.length > 1) found.push(`"${padding[0]}" pads: say it plainly`);
  for (const { say, never } of terms)
    for (const word of never)
      if (
        new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(
          plain,
        )
      )
        found.push(`"${word}" is not the game's word: say "${say}"`);
  return found;
}
