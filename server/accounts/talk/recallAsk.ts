// What a line asks for of all that was said: each question in it on its own, with the words that say what it is about,
// and whether it can only mean something said before.
import { contentOf, type Memory, piecesOf, plain, trimmed } from './recallFind.ts';
import type { Moment, Word } from './types.ts';

/** One thing asked: its own words, and what they come down to. */
export interface Asked {
  readonly words: readonly Word[];
  readonly line: string;
  readonly about: readonly string[];
  /** It says that it asks for something said before. */
  readonly plainly: boolean;
  /** It asks for how something stood before it was put right. */
  readonly first: boolean;
}

/** A piece of an answer. A whole one is a sentence of its own, and no part of another. */
export interface Found {
  readonly say: string;
  readonly sure: number;
  readonly whole?: boolean;
  readonly never?: boolean;
}

export type Answerer = (asked: Asked, memory: Memory, moment: Moment) => Found | undefined;

const SOURCE = String.raw`(?:i|we) (?:just |already |ever |even )?(?:say|said|tell|told|mention|mentioned|ask|asked|call|called|give|gave|write|wrote)`;

/** Ways to ask that can only mean something said before. */
const PLAINLY = new RegExp(
  [
    String.raw`\b(?:did|have|had) ${SOURCE}\b|\b(?:what|that|which|when|where|who|as) ${SOURCE}\b`,
    String.raw`\byou (?:just |already )?(?:said|told|gave|called|picked|answered|wanted)\b`,
    String.raw`\bdid you (?:just |really )?(?:say|tell|call|pick|answer|want|hear|catch|choose|suggest|recommend)\b|\byour (?:first )?answer\b`,
    String.raw`\bwhat did (?:i|we) (?:need|have|want)\b|\bwhat (?:was i|were we)\b|\b(?:i|we) (?:just |already )?(?:said|told)\b`,
    String.raw`\b(?:remind me(?! to)|were you (?:even )?listening|are you listening|(?:do )?you (?:still )?remember)\b`,
    String.raw`\b(?:memory|quick|pop) (?:test|quiz)\b|\btest(?:ing)? (?:for )?you\b|\bquiz\b|\b(?:i )?(?:forgot|forget|lost track)\b`,
    String.raw`\b(?:again|at first|originally)\b|\bfirst (?:thing|version|question)\b|\bgot (?:that|all that|it)$`,
    String.raw`\bwhere (?:were|was) (?:we|i)\b|\bsay (?:it|that|this) back\b`,
  ].join('|'),
);

const FIRST =
  /\b(?:at first|originally|original|first version|first (?:plan|idea|name|answer)|before (?:i|we) (?:changed|moved|swapped))\b/;

export const LISTENING =
  /\b(?:were|are) you (?:even |really )?listening\b|\bdid you (?:even )?(?:hear|catch|get) (?:that|me|any of that|all that|all of that)\b|^(?:ok |so |you |have you |did you )*(?:got|get) (?:that|all that|all of that|it)$|\bare you paying attention\b/;

/** What puts a whole line to the test, wherever in it the question stands. */
const TESTING =
  /\b(?:listening|you listen|paying attention|i forgot|i forget|lost track|test(?:ing)?(?: for)? you|quiz|memory test|quick test|remind me)\b/;

/** Sums, plans and what is yet to come are for others to answer. */
export const NOT_SAID = new RegExp(
  [
    String.raw`\b(?:left|how (?:many|much) (?:more|longer)|should|must|would|does that|that make|until|till|from now)\b`,
    String.raw`(?<!\b(?:when|time|day) )\b(?:are|can) we\b|\b(?:what|who|where|how) do we\b|\bwho (?:is|goes|drives|leads) (?:first|next|last|coming)\b|\bdo you think\b`,
  ].join('|'),
);

/** These only sound like it: "going by what i told you", "what if", "which gate is me". */
export const NEVER_ASKS =
  /\bgoing by what\b|\bwhat if\b|\b(?:what|which) .*\bis (?:me|you)\b|\bknow why$|\bwhat (?:do|should) i (?:even )?(?:say|do)\b(?! for)/;

export const clip = (score: number) => Math.max(0, Math.min(0.96, score));

const ABOUT = /^(?:(?:ok|and|so|but) )*(?:what|how) about\b/;

const contentWords = (words: readonly Word[]) => words.filter(({ tag }) => /^(?:noun|name)$/.test(tag));

const OPENS =
  /^(?:(?:so|ok|and|but|or|wait|hey|lol|hm+|um|uh|well|right|yeah|now|sorry|also|quick|test|remember) )*(?:(?:at|in|on|to|from|for|by) )?(?:what|which|who|whose|when|where|why|how|did|do|does|have|had|was|were|is|are|am|remind|you|list|tell|name|say|repeat|recap|got)\b|\b(?:know|remember|forget|forgot|ask|asking|wants) (?:what|which|who|when|where|how)\b/;

/** Every question of a line: "what is the band called and how many songs have we got" is two. */
export function asksIn(moment: Moment, memory: Memory): Asked[] {
  const { heard, reads } = moment;
  const [first] = reads;
  const tested =
    TESTING.test(heard.clean.replace(/[^\w' ]+/g, ' ').replace(/\s+/g, ' ')) ||
    Boolean(first?.move.startsWith('recall.') && first.sure >= 0.5);
  const names = new Set(memory.facts.filter(({ entity }) => entity.named).map(({ entity }) => entity.head));
  // A name the talk has is that name, whatever common word it looks like in a question: "who is abel".
  const known = heard.words.map((word): Word => {
    const raw = word.raw.toLowerCase().replace(/['’]?s?$/, (end) => (names.has(word.raw.toLowerCase()) ? end : ''));
    return names.has(raw) ? { raw: word.raw, word: raw, lemma: raw, tag: 'name' } : word;
  });
  const parts: Word[][] = [];
  for (const { words } of piecesOf({ by: 'you', heard: { ...heard, words: known } }, 0)) {
    let from = 0;
    for (let index = 1; index <= words.length; index++) {
      const splits =
        words[index]?.word === ',' ||
        (words[index]?.word === 'and' && /^(?:how|what|who|when|where|which)$/.test(words[index + 1]?.word ?? ''));
      if (index < words.length && !splits) continue;
      parts.push(words.slice(from, index).filter(({ tag }) => tag !== 'mark' && tag !== 'shout'));
      from = index + 1;
    }
  }
  // "what about the horse, whats he called": the first says only whom the second is about.
  const filled = parts
    .filter((words) => words.length)
    .map((words, nth, all) =>
      ABOUT.test(plain(all[nth - 1] ?? [])) ? [...words, ...contentWords(all[nth - 1]!)] : words,
    )
    .filter((words, _nth, all) => all.length < 2 || !ABOUT.test(plain(words)));
  const opening = filled.filter((words) => OPENS.test(plain(words)));
  const asked = (opening.length ? opening : filled).map((words) => {
    const own = trimmed(words).words;
    const all = plain(words);
    return {
      words: own,
      line: plain(own),
      about: contentOf(own),
      plainly: tested || PLAINLY.test(all),
      first: FIRST.test(all),
    };
  });
  // "i said it was an old mans name" tells, and asks nothing, for all that it sounds like it.
  const asks = opening.length > 0 || tested || heard.questions.length > 0 || heard.clean.includes('?');
  return opening.length ? asked : asked.filter(({ plainly }) => plainly && asks);
}
