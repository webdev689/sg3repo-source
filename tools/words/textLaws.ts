// Where the game's lines break the laws on text that a machine can read:
// each kind's length, the term list, capitals, dashes, padding and what a refusal never says. Whether a line is plain,
// true and sounds like its speaker is the reviewer's, so a clean run is not proof that it keeps them.
//
//     node tools/words/textLaws.ts   lists each breach
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { breaches, termsOf } from './breaches.ts';
import { gameWords } from './gameWords.ts';

/** The mission's own lines that no one hears: the client's radio edit (client/src/mission/dialogue.ts) says its own in
 *  their place. Rewording one would move the campaign's fingerprint for nothing. */
const UNHEARD = [/^Search Four, this is Command\. /, /^Something big in the vault\. /];

/** Every breach in the repository at `root`, each with its place. */
export function textLaws(root: string): string[] {
  const terms = termsOf(readFileSync(join(root, 'bible/01-Rules/Terms.md'), 'utf8'));
  const heard = gameWords(root).filter(({ text }) => !UNHEARD.some((line) => line.test(text)));
  return heard.flatMap((word) =>
    breaches(word, terms).map((breach) => `${word.file}:${word.line} "${word.text}": ${breach}`),
  );
}

if (import.meta.main) {
  const found = textLaws(process.cwd());
  for (const breach of found) process.stdout.write(breach + '\n');
  process.exitCode = found.length ? 1 : 0;
}
