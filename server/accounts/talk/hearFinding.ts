// The entities of a line while they are being found: each part of hearing adds its own, and the words one has taken
// are not taken again by the next.
import type { Token } from './hearWords.ts';
import type { Entity, Kind } from './types.ts';

export type Found = { -readonly [Key in keyof Entity]: Entity[Key] };

/** Kinds that are somebody. */
export const LIVING: ReadonlySet<Kind | undefined> = new Set<Kind>(['person', 'animal', 'soldier', 'commander']);

export interface Finding {
  readonly words: readonly Token[];
  readonly entities: Found[];
  /** The entity that holds each word, or true for a word that stands for nothing by itself. */
  readonly taken: (Found | true | undefined)[];
}

const capital = (word: string) => word.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());

/** The words of an entity as they are said again: typos put right, and a name with its capital. */
function textOf(words: readonly Token[], from: number, to: number, named = false): string {
  return words
    .slice(from, to)
    .filter(({ word }) => word)
    .map(({ raw, word, lemma }) => {
      const own = raw.replace(/^[@]/, '').replace(/['’]s?$/, '');
      if (!named) return word.replace(/'s$/, '');
      return own.toLowerCase() === lemma || own.toLowerCase() === word ? capital(own) : capital(word);
    })
    .join(' ');
}

/** Adds what the words from one place up to another name. It takes only the words up to `held`, where that is given. */
export function entity(
  { words, entities, taken }: Finding,
  kind: Kind,
  from: number,
  to: number,
  more: Partial<Found> & { readonly head: string },
  held = to,
): Found {
  const found: Found = { text: textOf(words, from, to, more.named), kind, from, to, ...more };
  entities.push(found);
  for (let spot = from; spot < held; spot++) taken[spot] = found;
  return found;
}
