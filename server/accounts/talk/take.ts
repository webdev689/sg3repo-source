// What a line is taken for. The reader knows single lines and nothing of the talk, so a line of several sentences is
// read whole and sentence by sentence, a subject the two are on already counts for more than one out of nowhere, and
// moves that are near to each other back each other up.
import { dangerIn } from './danger.ts';
import { MOVES } from './moves.ts';
import { pattern } from './planRe.ts';
import { chances, moveNames, nearness, type Before } from './read.ts';
import type { Heard, Read, Sense } from './types.ts';

export interface Taken {
  readonly reads: readonly Read[];
  readonly sense: Sense;
}

const ANSWERS = 8;
/** A sentence of fewer words than this means little without the others. */
const SHORT = 3;
/** What one sentence of several is worth beside the whole line: a question more, as it is what wants an answer. */
const PART = 0.8;
const ASKED = 0.95;
/** How much more a subject counts that the talk is wholly on. */
const PULL = 4;
/** Talk about the talk, which goes with every subject and is no subject to be on. */
const ANYWHERE = new Set(['short', 'bye', 'tales', 'hello', 'real', 'recall', 'quiz', 'play', 'plan']);
/** How much of the last subject is left with every line, and how near two moves must be to count for each other. */
const FADES = 0.5;
const NEAR = 0.5;

const domainOf = (move: string) => move.slice(0, move.indexOf('.'));
const names = moveNames();
const domains = [...new Set(names.map(domainOf))];
const inDomain = names.map((move) => domains.indexOf(domainOf(move)));
const feels = names.map((move) => MOVES.get(move)?.feel ?? 0);
/** What whoever says each move is after: most of it the first reaction it names, and the rest the second. */
const FIRST = 0.7;
const wants = names.map((move) => {
  const [first, second] = MOVES.get(move)?.wants ?? [];
  return [...(first ? [[first, second ? FIRST : 1] as const] : []), ...(second ? [[second, 1 - FIRST] as const] : [])];
});

/** Lines whose few words leave no doubt, and those that have their turn in something the two are in the middle of. */
const TURNS: readonly { readonly after?: RegExp; readonly says: RegExp; readonly is: string }[] = [
  // Whoever asks whether this is a person is told, however the question is put.
  {
    says: pattern`\b(?:if )?you (?:are|were) (?:really |actually )?(?:a )?(?:human|person|bot|ai|robot)\b.*\btell
      \x20me\b|\bwould you tell me if you (?:are|were)\b`,
    is: 'real.would_tell',
  },
  {
    says: pattern`\b(?:are you|is (?:this|there|it)|am i (?:talking|speaking) (?:to|with))(?: [\w']+){0,5}
      \x20(?:ai|ais|bots?|robot|human|computer|chatbot|real player|(?:real |actual )?person|somebody real)\b
      (?! with\b|.*\bthing\b)|^you (?:are )?(?:a )?(?:real |actual )?(?:person|human|ai|bot|robot)\b.*\?`,
    is: 'real.plain',
  },
  { says: /\bcan i ask (?:you )?(?:something|a question|sth)\b/, is: 'short.can_i_ask' },
  { says: /^(?:hey |hello |hi |yo |so )?(?:are )?you (?:there|around|awake)(?:\W*$|[?.!])/, is: 'hello.there' },
  {
    says: pattern`\b(?:(?:which|what) (?:one|side|faction) are you(?: with| on)?|who are you with(?: yourself)?
      |whose side are you on)\b`,
    is: 'self.faction_which',
  },
  { says: /\bknock[ ,.!]+knock\W*$/, is: 'play.knock' },
  { after: /^play\.knock_who$/, says: /./, is: 'play.knock_punch' },
  {
    after: /^play\.(?:knock_punch|joke_punch|joke_told|joke_made)$/,
    says: /\bout of (?:10|ten)\b/,
    is: 'play.rate_joke',
  },
];
/** The moves that may not wait, and how likely one must be to go first where the line has none of its words. */
const URGENT = [...names.keys()].filter((i) => MOVES.get(names[i]!)?.urgent);
const ALARM = 0.3;
/** A move that only goes on with a story or a game is less likely while there is none to go on with. */
const ADRIFT = 0.4;
const goesOn = names.map((move) => (/^(?:tales|play)\./.test(move) ? MOVES.get(move)?.after : undefined));

const wordsIn = (text: string) => text.split(' ').filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
/** The line, and each of its sentences where it has several. */
function partsOf(clean: string): readonly (readonly [text: string, worth: number])[] {
  const parts = clean.split(/(?<=[.?!])\s+/).filter((part) => wordsIn(part) >= SHORT);
  if (parts.length < 2 && wordsIn(clean) - wordsIn(parts[0] ?? '') < 2) return [[clean, 1]];
  return [[clean, 1], ...parts.map((part) => [part, part.endsWith('?') ? ASKED : PART] as const)];
}

/** What a line is, and what the talk is about with it. `so far` is what it was about before, by domain. */
export function take({ clean }: Pick<Heard, 'clean'>, before: Before, soFar?: Sense): Taken {
  const turn = TURNS.find(({ after, says }) => (!after || after.test(before.mine ?? '')) && says.test(clean))?.is;
  const lately = [before.mine, before.yours].flatMap((move) => (move ? [move, domainOf(move)] : []));
  const fits = (i: number) =>
    !goesOn[i] || goesOn[i].some((after) => lately.includes(after) || (soFar?.about[domainOf(names[i]!)] ?? 0) > 0.2);
  const pull = domains.map((domain) => (ANYWHERE.has(domain) ? 1 + PULL / 8 : 1 + PULL * (soFar?.about[domain] ?? 0)));
  const all = new Float64Array(names.length);
  const about = domains.map(() => 0);
  const wanted: Record<string, number> = {};
  let feel = 0;
  const parts = partsOf(clean);
  for (const [text, worth] of parts) {
    const likely = chances(text, before);
    let total = 0;
    for (let i = 0; i < likely.length; i++) total += likely[i]! *= pull[inDomain[i]!]! * (fits(i) ? 1 : ADRIFT);
    for (let i = 0; i < likely.length; i++) {
      const chance = likely[i]! / total;
      all[i] = Math.max(all[i]!, chance * worth);
      about[inDomain[i]!]! += chance / parts.length;
      feel += (chance * feels[i]!) / parts.length;
      for (const [want, share] of wants[i]!) wanted[want] = (wanted[want] ?? 0) + (chance * share) / parts.length;
    }
  }
  const top = [...all.keys()].sort((a, b) => all[b]! - all[a]!).slice(0, ANSWERS);
  const reads = top.map((i) => {
    const backed = top.reduce((sum, other) => {
      const near = other === i || feels[i]! * feels[other]! < 0 ? 0 : nearness(i, other);
      return near < NEAR ? sum : sum + near * near * all[other]!;
    }, all[i]!);
    return { move: names[i]!, sure: Math.min(1, backed) };
  });
  const left = (domain: string) => (soFar?.about[domain] ?? 0) * FADES;
  const alarm = URGENT.reduce((most, i) => (all[i]! > (all[most] ?? ALARM) ? i : most), -1);
  const first = dangerIn(clean) ?? names[alarm] ?? turn;
  return {
    reads: [...(first ? [{ move: first, sure: 1 }] : []), ...reads.sort((a, b) => b.sure - a.sure)],
    sense: {
      feel,
      wants: wanted,
      about: Object.fromEntries(domains.map((domain, i) => [domain, Math.max(about[i]!, left(domain))])),
    },
  };
}
