// Where a pull request's patch notes break the rules of Simplified Technical English (STE) that a machine can read:
// a sentence's and an item's length, semicolons, -ing verb forms, contractions and complex verbs. It also finds what
// the launcher would cut from them. It reads the notes as the launcher's notes are read (`sectionOf`). The approved
// words, one topic a sentence and the active voice are the writer's, so a clean run is not proof the notes are STE.
//
//     node tools/patch-notes/steNotes.ts <description.md> [<title.txt>]   (or - for stdin)
import { readFileSync } from 'node:fs';
import { LINES_MOST, LINE_MOST, TITLE_MOST } from '../../shared/patchNoteFile.ts';
import { LIST_MARK, plainOf, sectionOf } from './patchNotes.ts';

/** STE: the most words in a sentence that describes. */
export const STE_SENTENCE_MOST = 25;
/** STE: the most words in an instruction. */
export const STE_INSTRUCTION_MOST = 20;
/** STE: the most sentences in a paragraph, here a list item. */
export const STE_PARAGRAPH_MOST = 6;

/** Words that end in -ing and are no verb form: nouns, a preposition, base verbs. */
export const NOT_A_VERB: ReadonlySet<string> = new Set([
  ...['anything', 'everything', 'nothing', 'something', 'thing', 'king', 'ring', 'earring', 'string', 'spring'],
  ...['wing', 'sling', 'sting', 'ceiling', 'pudding', 'sibling', 'herring', 'morning', 'evening', 'lightning'],
  ...['clothing', 'building', 'setting', 'rigging', 'lodging', 'during', 'bring', 'cling', 'fling', 'sing'],
  ...['swing', 'wring'],
]);

/** Verbs an instruction starts with: a few that are never also a common noun ("Set" and "Update" are). */
const COMMANDS: ReadonlySet<string> = new Set([
  ...['add', 'ask', 'buy', 'choose', 'click', 'close', 'craft', 'disable', 'do', 'download', 'drag', 'enable'],
  ...['enter', 'equip', 'find', 'follow', 'give', 'go', 'install', 'keep', 'leave', 'let', 'make', 'open', 'press'],
  ...['put', 'read', 'remove', 'restart', 'right-click', 'scroll', 'see', 'select', 'sell', 'send', 'speak', 'swap'],
  ...['switch', 'take', 'talk', 'tap', 'toggle', 'try', 'use', 'visit', 'wait', 'wear'],
]);

/** A unit that is one word with the number before it. */
const UNITS: ReadonlySet<string> = new Set([
  '%',
  's',
  'ms',
  'sec',
  'min',
  'h',
  'm',
  'cm',
  'km',
  'px',
  'kg',
  'g',
  'kb',
  'mb',
  'gb',
  'fps',
  'hz',
  '°',
]);

/** A name (bold, code, quoted, an address) stands in as one word that the word rules never read. */
const NAME = '\u0001';
const NAME_AT = /\u0001(\d+)\u0002/g;
const CODE = /`+[^`\n]*`+/g;
const BOLD = /\*\*[^*\n]+\*\*|__[^_\n]+__/g;
const QUOTED = /"[^"\n]*"|“[^”\n]*”/g;
const LINK = /!\[[^\]\n]*\]\([^)\n]*\)|\[([^\]\n]*)\]\([^)\n]*\)/g;
const ADDRESS = /<?https?:\/\/[^\s>)]+>?/g;
const ENTITY = /&(?:#\d+|#x[0-9a-f]+|[a-z]+);/gi;
/** The condition STE puts before an instruction. */
const CONDITION = /^(?:if|when|before|after|to|while|once|until)\b[^,]*,\s*/i;
/** A full stop that ends no sentence. */
const NOT_AN_END = /\b(?:e\.g|i\.e|cf|vs|approx|etc)\.$/i;
const CONTRACTION =
  /\b[a-z]+n['’]t\b|\b(?:i|you|we|they|he|she|it|that|there|here|what|who|where|let)['’](?:s|re|ll|ve|d|m)\b/gi;
/** Past participles that are no adjective in the notes (not "hit" of hit points, not "hidden" of hidden doors). */
const IRREGULAR = [
  ...['been', 'gone', 'done', 'made', 'taken', 'given', 'seen', 'come', 'become', 'got', 'gotten', 'found', 'left'],
  ...['kept', 'lost', 'won', 'held', 'brought', 'built', 'bought', 'sold', 'fought', 'caught', 'taught', 'thought'],
  ...['told', 'said', 'paid', 'put', 'shot', 'struck', 'known', 'shown', 'grown', 'thrown', 'drawn', 'chosen'],
  ...['spoken', 'stolen', 'written', 'ridden', 'risen', 'fallen', 'forgotten', 'beaten', 'eaten', 'begun', 'sunk'],
  ...['flown', 'meant', 'sent', 'spent', 'felt', 'dealt', 'swept', 'read', 'led', 'fled', 'met', 'slid', 'stuck'],
  ...['spun', 'hung', 'dug', 'swung'],
].join('|');
/** An -ed word is a verb where no noun follows it: "have fixed a bug", not "have enchanted items". */
const REGULAR =
  '(?!(?:speed|need|seed|feed|steed|deed|creed|greed|weed|bed|red|shed|sled|hundred|sacred|kindred|naked|wicked|' +
  'rugged|ragged|jagged|crooked|beloved)\\b)[a-z]{2,}ed(?=\\s*$|\\s*[.,;:!?)]|\\s+(?:the|a|an|your|my|our|their|' +
  'its|his|her|to|in|on|at|with|for|from|by|it|them|him|us|you|this|that|these|those|some|all|every|each|more|up|' +
  'out|back|away|down|over|off|into|onto)\\b)';
const HELPING = new RegExp(
  `\\b(?:has|have|had)\\s+(?:(?:not|now|already|also|never|just|since|always|only|all)\\s+)*` +
    `(?:(?:${IRREGULAR})(?![-\\w])|${REGULAR})`,
  'gi',
);

export type SteRule = 'cut' | 'length' | 'paragraph' | 'semicolon' | 'ing' | 'contraction' | 'helping-verb';
export interface SteFinding {
  readonly rule: SteRule;
  readonly message: string;
}

/** A line's words with its names stood in for (each kept in `names`), its links read as their words, its marks gone. */
function plain(line: string, names: string[]): string {
  const stand = (name: string) => `${NAME}${names.push(name) - 1}\u0002`;
  return line
    .replace(/<!--.*?-->/g, '')
    .replace(CODE, stand)
    .replace(LINK, (_whole, words: string | undefined) => words ?? '')
    .replace(ADDRESS, stand)
    .replace(BOLD, stand)
    .replace(QUOTED, stand)
    .replace(ENTITY, ' ')
    .replace(/(^|[\s(])[*_]+|[*_]+(?=[\s.,:!?)]|$)/g, '$1');
}

/** A sentence's words as STE counts them: a hyphenated word, a number with its unit and a name are one word each. */
export function steWords(sentence: string): string[] {
  const words: string[] = [];
  for (const token of sentence.split(/\s+/)) {
    if (!token.includes(NAME) && !/[\p{L}\p{N}]/u.test(token)) continue;
    const bare = token.replace(/^[^\p{L}\p{N}\u0001]+|[^\p{L}\p{N}%°\u0001]+$/gu, '').toLowerCase();
    const last = words.at(-1);
    if (UNITS.has(bare) && last !== undefined && /^[±~≈]?\d[\d.,]*$/.test(last)) continue;
    words.push(bare);
  }
  return words;
}

/** A paragraph's sentences: split after . ! or ? and a space, never inside "e.g." or a number. */
export function steSentences(text: string): string[] {
  const sentences: string[] = [];
  for (const part of text.split(/(?<=[.!?]["'’”)\]]*)\s+/)) {
    const last = sentences.length - 1;
    if (last >= 0 && NOT_AN_END.test(sentences[last] ?? '')) sentences[last] += ` ${part}`;
    else sentences.push(part);
  }
  return sentences.map((sentence) => sentence.trim()).filter((sentence) => steWords(sentence).length > 0);
}

/** The -ing words a sentence or a title uses as verbs; a capital past a sentence's first word marks a name. */
function ingForms(sentence: string, title: boolean): string[] {
  const found: string[] = [];
  sentence
    .split(/\s+/)
    .filter(Boolean)
    .forEach((token, index) => {
      if (token.includes(NAME)) return;
      const word = token.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').replace(/['’]s$/, '');
      for (const part of word.split('-')) {
        if (!part || /^\p{Lu}{2,}$/u.test(part) || (/^\p{Lu}/u.test(part) && (title || index > 0))) continue;
        const lower = part.toLowerCase();
        if (/^[a-z]{2,}ing$/.test(lower) && !NOT_A_VERB.has(lower)) found.push(part);
      }
    });
  return found;
}

/** Where a description's patch notes break STE's rules a machine can read, or are longer than the launcher shows: none
 *  where they keep to both or are none (a heading with no list item is no notes, as the launcher shows nothing for it).
 *  The pull request's title `pulled` is read where the notes give none the launcher shows, as the launcher shows it
 *  then (`noteOf`). */
export function steFindings(description: string | null, pulled = ''): SteFinding[] {
  const section = description === null ? null : sectionOf(description);
  if (!section || section.lines.length === 0) return [];
  const findings: SteFinding[] = [];
  const find = (rule: SteRule, message: string) => findings.push({ rule, message });
  const shown = section.lines.map(plainOf).filter((line) => line !== '');
  if (shown.length > LINES_MOST) {
    find('cut', `${shown.length} items, the launcher shows ${LINES_MOST} and leaves out the rest: join or drop some`);
  }
  for (const line of shown.filter(({ length }) => length > LINE_MOST)) {
    const start = line.slice(0, 60);
    find('cut', `an item of ${line.length} characters, the launcher cuts it at ${LINE_MOST}: "${start}…"`);
  }
  const title = plainOf(section.title) ? section.title : pulled;
  const length = plainOf(title).length;
  if (length > TITLE_MOST)
    find(
      'cut',
      `the title has ${length} characters, the launcher shows ${TITLE_MOST}: give the patch notes a short title`,
    );
  const paragraphs = [
    ...(title ? [{ title: true, text: title }] : []),
    ...section.lines.map((line) => ({ title: false, text: line.replace(LIST_MARK, '') })),
  ];
  for (const paragraph of paragraphs) {
    const names: string[] = [];
    const text = plain(paragraph.text, names);
    const quote = (sentence: string) => {
      const written = sentence.replace(NAME_AT, (_whole, index: string) => names[Number(index)] ?? '');
      return `"${written.length > 90 ? `${written.slice(0, 89)}…` : written}"`;
    };
    const sentences = paragraph.title ? [text] : steSentences(text);
    if (sentences.length > STE_PARAGRAPH_MOST) {
      find('paragraph', `an item of ${sentences.length} sentences, STE allows ${STE_PARAGRAPH_MOST}: ${quote(text)}`);
    }
    for (const sentence of sentences) {
      if (!paragraph.title) {
        const length = steWords(sentence).length;
        const command = COMMANDS.has(steWords(sentence.replace(CONDITION, ''))[0] ?? '');
        const most = command ? STE_INSTRUCTION_MOST : STE_SENTENCE_MOST;
        const kind = command ? 'an instruction' : 'a sentence';
        if (length > most) find('length', `${kind} of ${length} words, STE allows ${most}: ${quote(sentence)}`);
      }
      if (sentence.includes(';')) find('semicolon', `a semicolon, STE writes two sentences: ${quote(sentence)}`);
      for (const word of ingForms(sentence, paragraph.title)) {
        find('ing', `"${word}" is an -ing form, STE uses none but in a name (mark it **bold**): ${quote(sentence)}`);
      }
      for (const [found] of sentence.matchAll(CONTRACTION)) {
        find('contraction', `"${found}" is a contraction, STE writes both words: ${quote(sentence)}`);
      }
      for (const [found] of sentence.matchAll(HELPING)) {
        find(
          'helping-verb',
          `"${found}" is a complex verb, STE uses the simple present, past or future: ${quote(sentence)}`,
        );
      }
    }
  }
  return findings;
}

/** The check's report on a description and whether it passes. */
export function steReport(description: string, pulled = ''): { readonly passed: boolean; readonly report: string } {
  if (!sectionOf(description)?.lines.length) return { passed: true, report: 'no patch notes: nothing to check' };
  const findings = steFindings(description, pulled);
  if (findings.length === 0) {
    return { passed: true, report: "the patch notes keep the STE rules this check reads; the words are the writer's" };
  }
  const places = `${findings.length} place${findings.length === 1 ? '' : 's'}`;
  const listed = findings.map((finding) => `- ${finding.message}`).join('\n');
  return {
    passed: false,
    report: `the patch notes break STE, or are cut, in ${places} (bible/01-Rules/Patch Notes.md):\n${listed}`,
  };
}

if (import.meta.main) {
  const [path, titled] = process.argv.slice(2);
  if (path === undefined) {
    process.stderr.write('usage: node tools/patch-notes/steNotes.ts <description.md> | - [<title.txt>]\n');
    process.exitCode = 2;
  } else {
    const pulled = titled === undefined ? '' : readFileSync(titled, 'utf8');
    const { passed, report } = steReport(readFileSync(path === '-' ? 0 : path, 'utf8'), pulled);
    process.stdout.write(`${report}\n`);
    process.exitCode = passed ? 0 : 1;
  }
}
