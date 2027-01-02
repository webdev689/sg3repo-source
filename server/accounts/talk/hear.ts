// How a line is heard: its words put right, who and what it names, what it says of them, what it asks, how it sounds,
// and whether it puts something right. It is read alone: what was said before it is for the parts that come after.
import { findClauses } from './hearClauses.ts';
import { correctsIn, feelOfLine } from './hearFeel.ts';
import type { Finding } from './hearFinding.ts';
import { findGame, findNames } from './hearNames.ts';
import { findQuestions } from './hearQuestions.ts';
import { tag } from './hearTags.ts';
import { findThings, tie } from './hearThings.ts';
import { findTimes } from './hearTimes.ts';
import { spelled, tokens } from './hearWords.ts';
import type { Heard } from './types.ts';

export function hear(text: string): Heard {
  const words = tokens(text);
  tag(words);
  const finding: Finding = { words, entities: [], taken: [] };
  findGame(finding);
  findTimes(finding);
  findNames(finding);
  findThings(finding);
  tie(finding);
  const entities = finding.entities.sort((a, b) => a.from - b.from);
  const clean = spelled(words);
  return {
    text,
    clean,
    words: words.map(({ raw, word, lemma, tag }) => ({ raw, word, lemma, tag })),
    entities,
    clauses: findClauses(words, entities),
    questions: findQuestions(words),
    feel: feelOfLine(words, entities),
    corrects: correctsIn(clean, words, entities),
  };
}
