// The patch notes of each update, written at each deploy from the pull requests merged into `main`: the launcher shows
// them (`launcherNotes.ts`) and the Discord bot posts them. A pull request's notes are its "## Patch notes" section,
// in plain words for players: an optional title after a colon (else the pull request's own), then a list item each;
// any other words there (a footer) are not notes. Markdown is taken out, as the launcher and Discord show words alone.
//
//     gh api 'repos/<owner>/<repo>/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=100' |
//       node tools/patch-notes/patchNotes.ts > patch-notes.json
import { readFileSync } from 'node:fs';
import { LINES_MOST, LINE_MOST, NOTES_MOST, type PatchNote, TITLE_MOST } from '../../shared/patchNoteFile.ts';

/** A pull request as GitHub lists it, the parts read. */
export interface Pull {
  readonly number: number;
  readonly title: string;
  readonly body: string | null;
  readonly merged_at: string | null;
}

/** The notes' heading, a line as `blocksShown` writes one, and the title after its colon. */
const HEADING = /^##[ \t]+Patch notes(?:[ \t]*\\?:(.*)|[ \t]*)$/is;
/** A list item's words as `blocksShown` writes them, after one dash. */
const LISTED = /^- \S/;
/** A list item's mark and the space after it. */
export const LIST_MARK = /^\s*(?:[-*+]|\d+[.)])\s+/;

/** Where a mark shown as typed is held, in the private use area: shortcut: one typed there would show as a mark; none
 *  is. */
const HELD = 0xe000;
/** `text`'s marks held, so no rule reads them until the rest are done. */
const held = (text: string) =>
  text.replace(/[!-/:-@[-`{-~]/g, (mark) => String.fromCharCode(HELD + mark.charCodeAt(0)));

/** `text` as plain words: links their words, emphasis and code marks gone, a list's mark taken off. Marks are shown as
 *  typed in code, an HTML tag or a link written in `<>`, and where a backslash escapes one. */
export function plainOf(text: string): string {
  return unemphasised(heldAsTyped(text).shown)
    .replace(LIST_MARK, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\ue021-\ue07e]/g, (mark) => String.fromCharCode(mark.charCodeAt(0) - HELD));
}

/** `text` with what it shows as typed held (`AS_TYPED`), each link or picture its words and each comment gone, read
 *  left to right in one pass as GitHub's renderer, cmark-gfm, reads them; and where in `text` each comment begins and
 *  ends. */
function heldAsTyped(text: string): {
  readonly shown: string;
  readonly comments: readonly (readonly [number, number])[];
} {
  const comments: [number, number][] = [];
  const tokens = new RegExp(AS_TYPED);
  const closer = closerOf(text);
  const htmlEnd = htmlEndOf(text);
  /** Each `[` or `![` not yet closed: where it is in `shown`, and whether it begins a picture. */
  const open: { readonly at: number; readonly picture: boolean }[] = [];
  /** A link has closed since the last `[`, so until the next one a `]` closes only a picture. */
  let linked = false;
  const shown: string[] = [];
  let from = 0;
  for (let found = tokens.exec(text); found; found = tokens.exec(text)) {
    const [whole, ticks, link, mark] = found;
    shown.push(text.slice(from, found.index));
    from = tokens.lastIndex;
    if (whole === '[' || whole === '![') {
      open.push({ at: shown.length, picture: whole === '![' });
      linked &&= whole === '![';
      shown.push(whole);
    } else if (whole === ']') {
      const bracket = open.pop();
      const end = bracket && (bracket.picture || !linked) ? linkEnd(text, from) : -1;
      if (bracket && end >= 0) {
        shown[bracket.at] = '';
        linked ||= !bracket.picture;
        from = tokens.lastIndex = end;
      } else shown.push(whole);
    } else if (whole === '<!' || whole === '<?') {
      const end = htmlEnd(found.index);
      const comment = end >= 0 && whole === '<!' && text.startsWith('--', from);
      if (comment) comments.push([found.index, end]);
      // A comment is hidden; any other raw HTML is shown as typed. Else the `<` is only a `<`.
      shown.push(end < 0 ? '<' : comment ? '' : held(text.slice(found.index, end)));
      from = tokens.lastIndex = end < 0 ? found.index + 1 : end;
    } else if (ticks) {
      const end = closer(ticks.length, from);
      shown.push(end < 0 ? ticks : held(text.slice(from, end - ticks.length)));
      if (end >= 0) from = tokens.lastIndex = end;
    } else shown.push(held(link ?? mark ?? whole));
  }
  return { shown: shown.join('') + text.slice(from), comments };
}

/** `paragraph` with each comment `heldAsTyped` finds in it (none begun in code or a tag) written on one line, as
 *  `<!---->`, for `plainOf` to hide where it stands; or, `all`, taken out. */
function uncommented(paragraph: string, all = false): string {
  let kept = '';
  let from = 0;
  for (const [start, end] of heldAsTyped(paragraph).comments) {
    kept += paragraph.slice(from, start) + (all ? '' : '<!---->');
    from = end;
  }
  return kept + paragraph.slice(from);
}

/** cmark-gfm's search for the run of backticks that ends code, as long as the run that begins it: a run of more than 80
 *  ends none, and once a search has met `text`'s end, a length whose last run met lies behind is not looked for again,
 *  though a run of it may follow. So a line is read in one pass. */
function closerOf(text: string): (length: number, from: number) => number {
  const runs = /`+/g;
  const lastRun: number[] = [];
  let searched = false;
  return (length, from) => {
    if (length > 80 || (searched && (lastRun[length] ?? 0) <= from)) return -1;
    runs.lastIndex = from;
    for (let run = runs.exec(text); run; run = runs.exec(text)) {
      lastRun[run[0].length] = run.index;
      if (run[0].length === length) return runs.lastIndex;
    }
    searched = true;
    return -1;
  };
}

/** The rest of a comment, after its `<!`. */
const COMMENT = /--(?:[^-]|-[^-]|--[^>])*-->/y;
/** CDATA after its `<![`, up to its `]]>`. */
const CDATA = /CDATA\[(?:[^\]]|\][^\]]|\]\][^>])*/y;
/** A declaration after its `<!`, up to its `>`. */
const DECLARATION = /[A-Z]+[ \t\n\v\f\r]+[^>]*/y;
/** A processing instruction after its `<?`, up to its `?>`. */
const INSTRUCTION = /(?:[^?>]|\?[^>]|>)*/y;

/** cmark-gfm's search for the end of raw HTML begun `<!` or `<?` at `from`: a comment, CDATA, a declaration or a
 *  processing instruction. Each but a comment is the longest its pattern takes, so it may run past a close, and one
 *  that meets `text`'s end is not looked for again; after a comment that does, nothing begun `<!` is. */
function htmlEndOf(text: string): (from: number) => number {
  const unclosed = new Set<RegExp>();
  const endOf = (pattern: RegExp, start: number, closing: number) => {
    if (unclosed.has(pattern)) return -1;
    pattern.lastIndex = start;
    if (!pattern.test(text)) return -1;
    if (pattern.lastIndex + closing <= text.length) return pattern.lastIndex + closing;
    unclosed.add(pattern);
    return -1;
  };
  return (from) => {
    const mark = from + 1;
    if (mark + 2 > text.length) return -1;
    if (text[mark] === '?') return endOf(INSTRUCTION, mark + 1, 2);
    if (unclosed.has(COMMENT)) return -1;
    if (!text.startsWith('--', mark + 1)) {
      return text[mark + 1] === '[' ? endOf(CDATA, mark + 2, 3) : endOf(DECLARATION, mark + 1, 1);
    }
    if (text[mark + 3] === '>') return mark + 4;
    if (text.startsWith('->', mark + 3)) return mark + 5;
    COMMENT.lastIndex = mark + 1;
    if (COMMENT.test(text)) return COMMENT.lastIndex;
    unclosed.add(COMMENT);
    return -1;
  };
}

/** The spaces between a link's parts. */
const LINK_SPACES = /[ \t\n\v\f\r]*/y;
/** A link's address in `<>`. */
const POINTED = /<(?:[^\n<>\\]|\\[^])*>/y;
/** A link's title, in quotes or parentheses: within it, one of them only after a backslash. */
const TITLE = /"(?:[^"]|(?<=\\)")*"|'(?:[^']|(?<=\\)')*'|\((?:[^()]|(?<=\\)[()])*\)/y;
/** Where `pattern` ends, matched at `from`, or `from`. */
function after(pattern: RegExp, text: string, from: number): number {
  pattern.lastIndex = from;
  return pattern.test(text) ? pattern.lastIndex : from;
}

/** Where a link's `(address "title")` ends, begun at `from`, just after its `]`; -1 if none is there. */
function linkEnd(text: string, from: number): number {
  if (text[from] !== '(') return -1;
  const address = after(LINK_SPACES, text, from + 1);
  const addressEnd = addressEndOf(text, address);
  if (addressEnd < 0) return -1;
  const title = after(LINK_SPACES, text, addressEnd);
  const end = after(LINK_SPACES, text, title === addressEnd ? title : after(TITLE, text, title));
  return text[end] === ')' ? end + 1 : -1;
}

/** Where a link's address begun at `from` ends, as cmark-gfm reads it, or -1: in `<>`, or else up to a space or a `)`
 *  that closes no `(` in it, a `(` left open as well, but no more than 32 open at once. */
function addressEndOf(text: string, from: number): number {
  if (text[from] === '<') {
    const end = after(POINTED, text, from);
    return end > from ? end : -1;
  }
  let end = from;
  for (let depth = 0; end < text.length; end += 1) {
    const char = text.charAt(end);
    if (char === '\\' && /[!-/:-@[-`{-~]/.test(text[end + 1] ?? '')) end += 1;
    else if (char === '(') depth += 1;
    else if (char === ')' && depth > 0) depth -= 1;
    else if (char === ')' || /[\t\n\r ]/.test(char)) break;
    if (depth > 32) return -1;
  }
  return end;
}

/** Each emphasis mark taken off, paired as `(\*\*|__|\*|_)(\S(?:.*?\S)?)\1` pairs them but in one pass: a `**`, `__`,
 *  `*` or `_` before a non-space, with the first like it on its line after another non-space; failing that, the one
 *  just after the first. */
function unemphasised(text: string): string {
  /** Each mark, every place it follows a non-space, and the next of them to look at. */
  const closers = (
    [
      ['**', /(?<=\S)(?=\*\*)/g],
      ['__', /(?<=\S)(?=__)/g],
      ['*', /(?<=\S)(?=\*)/g],
      ['_', /(?<=\S)(?=_)/g],
    ] as const
  ).map(([mark, closing]) => ({ mark, at: Array.from(text.matchAll(closing), (found) => found.index), next: 0 }));
  const lineEnd = /[\n\r\u2028\u2029]/g;
  let lineEndAt = -1;
  const shown: string[] = [];
  let from = 0;
  for (let place = 0; place < text.length; place += 1) {
    if (lineEndAt < place) {
      lineEnd.lastIndex = place;
      lineEndAt = lineEnd.exec(text)?.index ?? text.length;
    }
    for (const closing of closers) {
      const { mark } = closing;
      const start = place + mark.length;
      if (!text.startsWith(mark, place) || !/\S/.test(text[start] ?? ' ')) continue;
      while ((closing.at[closing.next] ?? Infinity) <= start + 1) closing.next += 1;
      const far = closing.at[closing.next] ?? Infinity;
      const close = far <= lineEndAt ? far : text.startsWith(mark, start + 1) ? start + 1 : -1;
      if (close < 0) continue;
      shown.push(text.slice(from, place), text.slice(start, close));
      from = close + mark.length;
      place = from - 1;
      break;
    }
  }
  return shown.join('') + text.slice(from);
}

/** What a line may go on in: a quote, or a list item whose words begin `column` spaces in. */
type Container = { readonly quote: true } | { readonly column: number };

/** A line that begins a block, so ends a paragraph: a quote, a list item, a fence or a heading (an HTML block too). */
const BLOCK = /^ {0,3}(?:>|[-*+](?:[ \t]|$)|\d{1,9}[.)](?:[ \t]|$)|`{3,}|~{3,}|#{1,6}(?:[ \t]|$))/;
/** A space within an HTML tag: a tab, a vertical tab or a form feed is one. */
const SPACE = String.raw`[ \t\v\f]`;
/** An HTML tag's attribute: its name, and a value after `=`, bare or quoted. */
const ATTRIBUTE = String.raw`${SPACE}+[A-Za-z_:][\w.:-]*(?:${SPACE}*=${SPACE}*(?:[^ \t\v\f"'=<>\x60]+|'[^']*'|"[^"]*"))?`;
/** A whole HTML tag, opening or closing. */
const TAG = String.raw`<[A-Za-z][A-Za-z\d-]*(?:${ATTRIBUTE})*${SPACE}*/?>|</[A-Za-z][A-Za-z\d-]*${SPACE}*>`;
/** What a line shows as typed (`plainOf`): code, its words without the run of backticks each side of them; a link
 *  written in `<>`, without them; an HTML tag; and a mark a backslash escapes, without it. And the brackets of a link
 *  or a picture, which `heldAsTyped` pairs, and the start of other raw HTML, which it reads on. */
const AS_TYPED = new RegExp(
  [
    String.raw`(\x60+)`,
    String.raw`<([A-Za-z][A-Za-z\d.+-]{1,31}:[^\x00-\x20<>]*)>`,
    TAG,
    String.raw`\\([!-/:-@[-\x60{-~])`,
    String.raw`!\[(?!\^)|\[|\]|<[!?]`,
  ].join('|'),
  'g',
);
/** An HTML block of each kind GitHub reads (GFM's seven): how its line begins, and what on a line ends it, or null
 *  where a blank line does. The last kind, a whole tag of any name alone on its line, does not end a paragraph. */
const HTML: readonly (readonly [RegExp, RegExp | null])[] = [
  [/^ {0,3}<(?:script|pre|textarea|style)(?:[ \t\v\f>]|$)/i, /<\/(?:script|pre|textarea|style)>/i],
  [/^ {0,3}<!--/, /-->/],
  [/^ {0,3}<\?/, /\?>/],
  [/^ {0,3}<![A-Z]/, />/],
  [/^ {0,3}<!\[CDATA\[/i, /\]\]>/],
  [
    new RegExp(
      '^ {0,3}</?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|' +
        'dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|' +
        'iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|section|source|summary|' +
        'table|tbody|td|tfoot|th|thead|title|tr|track|ul)(?:[ \\t\\v\\f>]|/>|$)',
      'i',
    ),
    null,
  ],
  [new RegExp(`^ {0,3}(?:${TAG})[ \\t\\f]*$`), null],
];
/** A line GFM counts as blank: spaces and tabs alone, where a no-break space or another of Unicode's is words. */
const BLANK = /^[ \t]*$/;
/** A rule, a block too: three or more dashes, stars or underscores alone on a line, spaces between them or not. */
const RULE = /^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$/;
/** A list item that does not break into words in its container, which carry on through it: an empty one, or one
 *  numbered from other than 1. */
const NO_BREAK = /^ {0,3}(?:(?:[-*+]|\d{1,9}[.)])[ \t]*$|(?!0*1[.)])\d{1,9}[.)])/;

/** `description` as the page shows its blocks, as GitHub reads them. An HTML block (a comment is one) and fenced code
 *  are taken out, to the line that ends each or where the list item or quote it stands in ends, or else to the end.
 *  A blank line comes before each block, so a comment within a line pairs with no `-->` past its paragraph. A line
 *  that only looks like a list item (code, or words carried on) is escaped, so it is no note. A block in a list item
 *  is read from the column its words begin at, so one 4 spaces past that is code. */
function blocksShown(description: string): string {
  const open: Container[] = [];
  let hidden: { readonly depth: number; readonly end: RegExp } | null = null;
  let paragraph = false;
  let paragraphAt = 0; // where in `kept` the paragraph's words begin
  let bare = -1; // how many containers were open after a list item begun with no words, on each line it stays so
  const kept: string[] = [];
  for (const line of description.split('\n')) {
    // A tab runs to the next stop of four columns.
    let rest = line.split('\t').reduce((text, part) => text + ' '.repeat(4 - (text.length % 4)) + part);
    const wordsOf = bare;
    bare = -1;
    let depth = 0;
    let short = false; // a blank line indented less than the last list item's words that it goes on in
    for (const container of open) {
      const quoted = /^ {0,3}> ?/.exec(rest);
      const indent = /^ */.exec(rest)?.[0].length ?? 0;
      if ('quote' in container ? !quoted : !BLANK.test(rest) && indent < container.column) break;
      short = 'column' in container && indent < container.column;
      rest = rest.slice('quote' in container ? (quoted?.[0].length ?? 0) : Math.min(indent, container.column));
      depth += 1;
    }
    // A list item begun with no words ends at a blank line, but one indented as far as its words keeps it waiting
    // for them.
    if (wordsOf === depth && depth === open.length && BLANK.test(rest)) {
      if (short) open.length = depth -= 1;
      else bare = wordsOf;
    }
    // Words carried on from a paragraph keep its list items and quotes open, though less indented.
    const continued = depth === open.length;
    // A tag alone on its line ends no paragraph, but does end a list item or quote whose words it does not carry on.
    const block = BLOCK.test(rest) || HTML.slice(0, continued ? -1 : undefined).some(([begins]) => begins.test(rest));
    const breaks = block && !(continued && NO_BREAK.test(rest));
    const carried: boolean = paragraph && !BLANK.test(rest) && !breaks && !RULE.test(rest);
    if (!carried) open.length = depth;
    if (hidden && hidden.depth > depth) hidden = null;
    if (hidden) {
      if (hidden.end.test(rest)) hidden = null;
      continue;
    }
    // Under a paragraph's words in the same container, dashes or equals signs make them a heading: one that ends the
    // section, as only `## Patch notes` begins one.
    const underline: boolean = paragraph && continued && /^ {0,3}(?:=+|-+)[ \t]*$/.test(rest);
    if (underline && open.length === 0) {
      kept[paragraphAt] = `# ${(kept[paragraphAt] ?? '').trim()}`;
      paragraph = false;
      continue;
    }
    if (underline) kept[paragraphAt] = (kept[paragraphAt] ?? '').replace(/^(\s*)(?=[-*+]|\d+[.)])/, '$1\\');
    let listed = false;
    let started = false;
    while (!carried) {
      if (RULE.test(rest)) break;
      const quote = /^ {0,3}> ?/.exec(rest);
      // A list item's words begin after its mark and 1 to 4 spaces; past 4, or none on its line, a space after it.
      const item = /^( {0,3})([-*+]|\d{1,9}[.)])( +|$)/.exec(rest);
      const [opener = '', indent = '', mark = '', gap = ''] = item ?? [];
      if (!quote && !item) break;
      const spaces = item && !BLANK.test(rest.slice(opener.length)) ? gap.length : 0;
      const width = quote ? quote[0].length : item ? indent.length + mark.length + (spaces > 4 ? 1 : spaces || 1) : 0;
      open.push(quote ? { quote: true } : { column: width });
      listed = !quote;
      started = true;
      rest = rest.slice(width);
    }
    const fence = /^ {0,3}(`{3,}(?![^\n]*`)|~{3,})/.exec(rest);
    const html: (typeof HTML)[number] | undefined =
      fence || carried ? undefined : HTML.find(([begins]) => begins.test(rest));
    const heading: boolean = underline || RULE.test(rest) || /^ {0,3}#{1,6}(?:[ \t]|$)/.test(rest);
    if (started || fence || html || heading) kept.push('');
    const run = fence?.[1] ?? '';
    if (fence) hidden = { depth: open.length, end: new RegExp(`^ {0,3}${run.charAt(0)}{${run.length},}[ \\t]*$`) };
    else if (html) hidden = html[1]?.test(rest) ? null : { depth: open.length, end: html[1] ?? /^[ \t]*$/ };
    else {
      if (!paragraph || started) paragraphAt = kept.length;
      // Code is no note, nor a blank line, and a `<!--` in code opens no comment.
      const code = !/^ {0,3}[^ \t]/.test(rest) && !(paragraph && !started);
      // A list item's words, with one mark before them, where no quote holds it; one begun with no words takes the
      // next line's, where they stand in it. A heading outside every container is written as typed from its first
      // mark, less the spaces and tabs at its end and its closing marks. Any other line that looks listed is escaped.
      const words = !heading && open.every((container) => 'column' in container) && (listed || wordsOf === open.length);
      if (code) kept.push('');
      else if (words) kept.push(`- ${rest.trim()}`);
      else if (open.length === 0 && /^ {0,3}#/.test(rest) && heading)
        kept.push(
          line
            .trimStart()
            .replace(/(?<![ \t])[ \t]+$/, '')
            .replace(/(?<![ \t])[ \t]+#+$/, ''),
        );
      else kept.push(line.replace(/^(\s*)(?=[-*+]|\d+[.)])/, '$1\\'));
      if (listed && BLANK.test(rest)) bare = open.length;
    }
    paragraph =
      !fence && !html && !heading && !BLANK.test(rest) && ((paragraph && !started) || /^ {0,3}[^ \t]/.test(rest));
  }
  return kept.join('\n');
}

/** A description's "Patch notes" section as the page shows it: the title its heading gives, and its list items' lines.
 *  A comment is hidden there, so nothing in it is read (the template's guidance is one), and code fenced is no part of
 *  it (`blocksShown`); a comment within a line is read in its paragraph as GitHub reads it (`uncommented`). */
export function sectionOf(description: string): { readonly title: string; readonly lines: readonly string[] } | null {
  const body = blocksShown(description.replace(/\r\n?/g, '\n'))
    .split(/(\n[ \t]*\n)/)
    .map((paragraph) => uncommented(paragraph))
    .join('');
  const lines = body.split('\n');
  const start = lines.findIndex((line) => HEADING.test(uncommented(line, true)));
  if (start < 0) return null;
  const end = lines.findIndex((line, index) => index > start && /^#{1,6}(?:[ \t]|$)/.test(line));
  const title = HEADING.exec(uncommented(lines[start] ?? '', true))?.[1]?.trim() ?? '';
  return { title, lines: lines.slice(start + 1, end < 0 ? undefined : end).filter((line) => LISTED.test(line)) };
}

/** A pull request's notes, or null where it has none or was never merged. */
export function noteOf(pull: Pull): PatchNote | null {
  if (!pull.merged_at || !pull.body) return null;
  const section = sectionOf(pull.body);
  if (!section) return null;
  const lines = section.lines
    .map(plainOf)
    .filter((line) => line !== '')
    .map((line) => line.slice(0, LINE_MOST))
    .slice(0, LINES_MOST);
  if (lines.length === 0) return null;
  const title = (plainOf(section.title) || plainOf(pull.title)).slice(0, TITLE_MOST);
  return { number: pull.number, title, merged: pull.merged_at, lines };
}

/** The file the launcher reads: the latest merged pull requests' notes, newest first. */
export function patchNotesOf(pulls: readonly Pull[]): string {
  const notes = pulls
    .map(noteOf)
    .filter((note): note is PatchNote => note !== null)
    .sort((first, second) => Date.parse(second.merged) - Date.parse(first.merged))
    .slice(0, NOTES_MOST);
  return `${JSON.stringify({ notes }, null, 2)}\n`;
}

if (import.meta.main) process.stdout.write(patchNotesOf(JSON.parse(readFileSync(0, 'utf8')) as Pull[]));
