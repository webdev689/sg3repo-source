// What a commander says when it is not clear just what was said. The reader often wavers between kinds of line that
// are near to each other, and those nearly always want the same: comfort, a laugh, luck, a comeback. So all it thinks
// likely is added up by what each wants, and the answer is one that fits every line that wants it.
import { libraryOf } from './library.ts';
import { MOVES } from './moves.ts';
import { pattern } from './planRe.ts';
import type { Heard, Moment, Part, Read } from './types.ts';

/** What only a question or a request wants. */
const ASKING = new Set('think should how fact you ever would come tell mean sure heard many why what_if'.split(' '));

/** What a question wants by how it is put, whatever it is about. */
const SHAPES: readonly (readonly [RegExp, string])[] = [
  [/\b(?:and|what about|how about) you\W*$|^you\W*$/, 'short.and_you'],
  [
    pattern`\bwhat (?:would|do|could) you do\b|\bin my (?:place|shoes|boots)\b|\bif (?:it was|it were
      |it is|you were) (?:you|me)\b`,
    'short.would_you_do',
  ],
  [/^(?:\w+ ){0,3}(?:would|could) you\b(?!.* (?:say|tell|show|give|help|rather)\b)/, 'react.would'],
  [/\b(?:should|shall) i\b|\bworth (?:it|a|\w+ing)\b/, 'react.should'],
  [
    pattern`\b(?:is|was) (?:that|it|this) (?:so |too |really )?(?:bad|weird|dumb|wrong|mean|stupid|silly
      |rude|normal|awful|selfish|ok|okay|fair|fine)\b`,
    'react.sure',
  ],
  [
    pattern`\bwhat do you (?:think|make|reckon|say)\b|\b(?:good|bad|smart|dumb) (?:idea|pick|choice|one
      |thing|call|plan)\b|\bthoughts\b|\bdo you (?:think|reckon|suppose)\b`,
    'react.think',
  ],
  [/\bhow (?:do|did|would|can) (?:you|we|they|anyone) (?:even )?(?:know|tell)\b/, 'short.how_know'],
  [
    pattern`\b(?:is|are|was) not (?:it|he|she|they|that|i)\b|(?<!\bor )\b(?:right|yeah|no|huh) ?\?*$
      |\b(?:is|was) (?:he|she|that|it) (?:right|true)\b`,
    'react.sure',
  ],
  [/^(?:and |but |so )*(?:what if|what happens (?:if|when)|if)\b/, 'react.what_if'],
  [
    pattern`\b(?:have|had|were|was) you (?:ever )?|\bdid you ever\b|\byou (?:ever )?(?:been|done|seen|met
      |tried|flown|fought)\b|^ever (?:been|had|seen|met|tried|lost|done)\b`,
    'react.ever',
  ],
  // What they know, a commander who knew it would have said.
  [/\b(?:(?:do|did) )?you (?:even )?(?:know|remember)\b/, 'react.fact'],
  [/\b(?:do|are|will|does|can) you\b|^you \w+/, 'react.you'],
  [/\bhow (?:many|much|long|far|often|old|big)\b/, 'react.many'],
  [/\bwhy\b|\bhow come\b/, 'react.why'],
];
/** What a question wants that is put in no such way. */
const OPEN = 'react.fact';

const QUESTION = /\?|^(?:who|what|when|where|why|how|which|do|does|did|is|are|can|could|would|should|will|have|has)\b/;
/** The last thing asked in a line, if anything is. */
function asked({ clean, questions }: Heard): string | undefined {
  if (!questions.length && !clean.trim().endsWith('?')) return undefined;
  const parts = clean.split(/(?<=[.?!])\s+/);
  return (parts.findLast((part) => QUESTION.test(part)) ?? parts.at(-1)!).trim().toLowerCase();
}

/** Words that say what a line wants whatever the reader makes of it, and how much they count beside that. */
const SIGNS: readonly (readonly [RegExp, string, number])[] = [
  [/(?<!\b(?:you|nobody|no one) )\b(?:died|dies|passed away|funeral|buried)\b/, 'grief', 0.6],
  [/\b(?:lol|haha+|lmao|rofl)\b/, 'laugh', 0.15],
  [/^(?:yes{2,}|woo+|wooh|let'?s go+|yay)\b|!!/, 'cheer', 0.25],
  [/\b(?:brb|afk|be right back|back in (?:a|\d+|five|ten|two)\b)/, 'away', 0.8],
  [/\b(?:one sec|hang on|hold on)\b/, 'away', 0.4],
  [/^(?:sorry|sry|my bad)\b/, 'sorry', 0.25],
  [/\b(?:thanks|thank you|cheers|ty)\b/, 'praise', 0.2],
];

/** How sure an answer is whose reaction took none or all of what the reader made of the line, beside the library's. */
const LEAST = 0.22;
const MOST = 0.62;
/** How sure it is where the question's own words tell. */
const PUT = 0.6;
/** What is left of a question's reactions in a line that asks nothing, and of the others in one that asks. */
const OTHERWISE = 0.35;
/** How much a line that sounds good or bad speaks for the reactions that go with that. */
const SOUNDS = 0.5;
const TRIED = 2;

/** The reactions a line most likely wants, the likeliest first. */
export function reactions({ heard, sense }: Moment): readonly Read[] {
  const question = asked(heard);
  const shape = question === undefined ? undefined : SHAPES.find(([said]) => said.test(question))?.[1];
  const all = new Map(Object.entries(sense?.wants ?? {}));
  const clean = heard.clean.toLowerCase();
  for (const [said, want, much] of SIGNS) if (said.test(clean)) all.set(want, (all.get(want) ?? 0) + much);
  const feel = sense ? 0.6 * sense.feel + 0.4 * heard.feel : heard.feel;
  for (const [want, much] of all) {
    const fits = ASKING.has(want) === (question !== undefined) ? 1 : OTHERWISE;
    all.set(want, much * fits * (1 + SOUNDS * feel * (MOVES.get(`react.${want}`)?.feel ?? 0)));
  }
  const total = Math.max(
    1e-6,
    [...all.values()].reduce((sum, much) => sum + much, 0),
  );
  const reads = [...all]
    .map(([want, much]) => ({ move: `react.${want}`, sure: LEAST + (MOST - LEAST) * (much / total) }))
    .sort((a, b) => b.sure - a.sure)
    .slice(0, TRIED);
  const plain = question === undefined ? (feel < -0.3 ? 'groan' : feel > 0.3 ? 'cheer' : 'told') : undefined;
  return [
    ...(shape ? [{ move: shape, sure: PUT }] : []),
    ...reads,
    { move: plain ? `react.${plain}` : OPEN, sure: LEAST },
  ];
}

const answer = libraryOf(MOVES);

/** A reaction that fits. Where the talk is so long that all of them were said, they are said again. */
export const react: Part = (moment) => {
  const [first, ...others] = reactions(moment).map((read) => ({ ...moment, reads: [read] }));
  for (const each of [first!, ...others]) {
    const offers = answer(each);
    if (offers.length) return offers;
  }
  return answer({ ...first!, past: [] });
};
