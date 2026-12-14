// What a figure wears as it crosses the room: its dress and the sight on its rifle, written by its own page and passed
// on by the room as written, which reads none of it. Another page's is read here, each part kept only where it names
// one this page knows and else the figure's first, so nothing a page sends draws what this page cannot.
import { BODIES, type Dress, OUTFITS, SIGHTS, SKINS, type Sight } from '../platform/testground.ts';
import { FIRST_DRESS, FIRST_SIGHT } from './player.ts';

/** A figure's dress and sight. */
export interface Worn {
  readonly dress: Dress;
  readonly sight: Sight;
}

export const FIRST_WORN: Worn = { dress: FIRST_DRESS, sight: FIRST_SIGHT };

/** `worn` as the room passes it on. */
export function wornText({ dress, sight }: Worn): string {
  return JSON.stringify({ ...dress, sight });
}

/** One of `known` that `part` names, or `first`. */
function oneOf<Known extends string>(known: readonly Known[], part: unknown, first: Known): Known {
  return known.find((each) => each === part) ?? first;
}

/** What another page's `text` says its figure wears, each part this page does not know left as the first's. */
export function readWorn(text: string): Worn {
  let read: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object') read = parsed as Record<string, unknown>;
  } catch {
    // Not a dress this page writes: the first's, whole.
  }
  const dress: Dress = {
    body: oneOf(BODIES, read['body'], FIRST_DRESS.body),
    skin: oneOf(SKINS, read['skin'], FIRST_DRESS.skin),
    outfit: oneOf(OUTFITS, read['outfit'], FIRST_DRESS.outfit),
    helmet: typeof read['helmet'] === 'boolean' ? read['helmet'] : FIRST_DRESS.helmet,
  };
  return { dress, sight: oneOf(SIGHTS, read['sight'], FIRST_SIGHT) };
}
