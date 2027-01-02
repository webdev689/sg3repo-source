// A question as the facts take it: its plain words, what they name, what was named before it, and whom "we" means. The
// answers about the war, the guns and the prices are each a list of topics, tried in order.
import { type Foundry, FACTION_NAMES } from '../../../shared/armory.ts';
import { FACTIONS } from '../../../shared/war/territory.ts';
import { type Names, namesIn, plain } from './factsNames.ts';
import { ANYONE, NOBODY, type WarScene } from './sceneOf.ts';
import type { Ask, Moment } from './types.ts';

export interface Asked {
  readonly line: string;
  readonly names: Names;
  /** It asks something, or is so short that it can only be the rest of a question. */
  readonly asks: boolean;
  /** The lines before it, the latest first, with what each names and whether the commander said it. */
  readonly before: readonly { readonly line: string; readonly names: Names; readonly mine: boolean }[];
  /** The war may know more than the contract asks of it. */
  readonly scene: Ask['scene'] & Partial<Omit<WarScene, 'fronts' | 'now' | 'planets' | 'mission'>>;
  readonly fronts: WarScene['fronts'];
  /** Each side by its short name: the commander's own, and the player's where they have one. */
  readonly mine: string;
  readonly yours: string;
}

export interface Topic {
  readonly move: string;
  readonly is: (asked: Asked) => boolean;
  /** Ways to answer it, or nothing where the game does not say. */
  readonly say: (asked: Asked) => readonly string[] | undefined;
  /** Why, for an answer that holds a view. */
  readonly why?: (asked: Asked) => string | undefined;
}

const REACH = 6;
const SHORTLY = 6;
const ASKS = new RegExp(
  String.raw`\b(?:who|what|which|whose|when|where|why|how|tell me|remind me|give me|got any)\b|` +
    String.raw`^(?:\w+ ){0,2}(?:is|are|do|does|did|can|could|has|have|will|would)\b`,
);
/** Somebody's own life: its guns, levels and prices are not the game's. */
const HOME = new RegExp(
  String.raw`\b(?:mum|mom|dad|dog|cat|brother|sister|family|wedding|wife|husband|daughter|doctor|` +
    String.raw`hospital|surgery|landlord|rent|football|exams?|school|college|car|train|ticket|` +
    String.raw`front (?:door|yard|desk|seat|wheel|garden|room)|party|holiday|my (?:boss|job|work|son|kids?|` +
    String.raw`knee|back|leg|ankle|head))\b`,
);
/** What they ask of the commander's own life, which is not the game's to answer either. */
const YOU = new RegExp(
  String.raw`\b(?:your (?!faction|side|guns?|regions?|planets?|front)|(?:did|have|were|are|make|` +
    String.raw`made) you\b|youve\b|you (?:have|make|made|been|spend)\b|would you (?:miss|be|have)|` +
    String.raw`you would fight|what rank are you|like you$|cost you\b|youd fight\b|what does it feel)`,
);

const shortSide = (faction: string) => FACTIONS.find((one) => faction.startsWith(one)) ?? faction;

/** The question as it was typed, and once more with its typos put right where that reads otherwise. */
export function askedOf({ ask, heard, past }: Moment): readonly Asked[] {
  const before = past
    .slice(-REACH)
    .toReversed()
    .map(({ text, by }) => ({ line: plain(text), names: namesIn(plain(text)), mine: by === 'me' }));
  const mine = shortSide(ask.self.faction);
  const yours = ask.listener.faction ? shortSide(ask.listener.faction) : mine;
  const { scene } = ask;
  return [...new Set([plain(heard.text), plain(heard.clean)])]
    .filter((line) => !HOME.test(line) && !YOU.test(line))
    .map((line) => ({
      ...{ line, names: namesIn(line), before, scene, mine, yours },
      asks: heard.text.includes('?') || ASKS.test(line) || line.split(' ').length <= SHORTLY,
      fronts: scene.fronts,
    }));
}

const SHORT: Readonly<Record<string, string>> = {
  Jovian: 'the Syndicate',
  Saturnian: 'the Collective',
  Lattice: 'the Lattice',
};

/** A side as the commander speaks of it: "we", "you", "Crimson" or "the Syndicate". */
export const called = (side: string, { mine, yours }: Asked): string =>
  side === mine ? 'we' : side === yours ? 'you' : (SHORT[side] ?? side);
/** The same where something is done to them. */
export const calledTo = (side: string, asked: Asked): string => called(side, asked).replace(/^we$/, 'us');
/** A verb after it: "we have", "Crimson has". */
export const verb = (side: string, asked: Asked, one: string, many: string): string =>
  /^(?:we|you)$/.test(called(side, asked)) || side === ANYONE ? many : one;
export const has = (side: string, asked: Asked): string => `${called(side, asked)} ${verb(side, asked, 'has', 'have')}`;
export const isNobody = (side: string) => side === NOBODY;

/** Whose numbers they ask for: the side they name, or the player's own for "we". */
export const sideAsked = ({ names, line, yours }: Asked): string | undefined =>
  names.sides[0] ?? (/\b(?:we|us|our|ours|my (?:faction|side|lot))\b/.test(line) ? yours : undefined);

/** The foundry whose guns they would carry: the player's, or the commander's own. */
export const foundryOf = ({ yours, mine }: Asked): Foundry | undefined =>
  [yours, mine].find((side): side is Foundry => Object.hasOwn(FACTION_NAMES, side));

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
export const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
/** "one, two and three". */
export const listed = (items: readonly string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

export const withA = (word: string) => `${/^(?:[aeiou](?!n[iI])|un[a-h]|ho)/i.test(word) ? 'an' : 'a'} ${word}`;
