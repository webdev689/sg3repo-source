// The words of a line that plans something: its sentences and the pieces they fall into, whom each piece is about, and
// the player's words turned round so that the commander can say them: "cover me" is "cover you".
import { isWordy, look, verbOf } from './hearLexicon.ts';
import type { Entity, HeardTurn, Turn } from './types.ts';
import { pattern } from './planRe.ts';

/** Who does something: the player, the commander, both, or somebody by name. Seen from the commander. */
export type Who = string;
export const PLAYER: Who = 'you';
export const MINE: Who = 'me';
export const BOTH: Who = 'us';

/** Who is talked of: names as they are written, by how they are typed, and whom "she" or "him" last meant. */
export interface Cast {
  readonly names: Map<string, string>;
  /** "he" or "she", for whoever was called so. */
  readonly sex: Map<string, string>;
  last?: string | undefined;
}

export interface Sentence {
  readonly by: Turn['by'];
  readonly text: string;
  /** It is a question, and no proposal with a question mark. */
  readonly asks: boolean;
  readonly marked: boolean;
  readonly entities: readonly Entity[];
}

const PEOPLE = /^(?:person|soldier|commander)$/;
const QUESTION_WORD = /^(?:who|what|which|where|when|why|how|whose)\b/;
const ASKING = pattern`^(?:do|does|did|is|are|am|was|were|have|has|had|should|shall|can i|can we|could i|could we|may i
    |would (?:it|that|you (?:rather|pick|go|say)|we)|will (?:it|that|this|there|you (?:be|still be))
    |you (?:think|reckon|understand|know|remember)|any|anything|ever)\b(?<!^do(?= not\b))`;
const LEAD = pattern`^(?:ok(?:ay)?|so|right|alright|all right|and|but|well|actually|no|nah|nope|wait|hm+|huh|lol
  |haha|yeah|yes|yep|cool|fine|sure|good|great|nice|maybe|also|plus|oh|ah|crap|damn|sorry|please
  |change(?! of)|change of plan|(?:(?:house|first|second|one|new|simple|last|golden) )?rule|new plan
  |i (?:would |want to )?(?:suggest|propose|recommend)(?: that)?|bet|lovely|deal|never mind|true|um|uh|ugh
  |hey|yo|listen up|listen|very well|understood|i (?:think|say|guess|mean|reckon|would say|was thinking
  |am thinking|figure)|thinking|that(?! (?:is|was|will|one)\b)|my (?:idea|plan) is|(?:the )?plan is
  |you know what|how about|what about|let us say|say(?= (?:we|i|you|there)\b)|let me get this straight
  |remind me(?= (?:who|what|which|where|when)\b)|this time|next time|here is the (?:order|plan)
  |order of entry|it is|because|just|not tonight|(?:on |this |next )?(?:tomorrow|tonight|today|(?:mon|tues
  |wednes|thurs|fri|satur|sun)day)(?: (?:morning|evening|night))?|of course|road is clear|hang on|hold on
  |come on|on second thought|on reflection|then|instead|now|anyway),? `;

/** "..., ok?" and "lol" at the end say nothing of the plan. */
const TAG = pattern`(?:(?<!\b(?:is|are|be|it|that|this|you|am|sound|sounds)),? (?:ok|okay|pls|please|lol|lmao|haha)
    |, (?:easy|good|yes|yeah|got it|simple))+$`;
/** A sentence without what people say before the thing they mean. */
export function bare(text: string): string {
  let rest = `${text.trim()} `;
  for (let cut = LEAD.exec(rest); cut; cut = LEAD.exec(rest)) rest = rest.slice(cut[0].length);
  return rest.trim() || text.trim();
}

/** The sentences of a line, each with what it names. */
export function sentencesOf({ by, heard }: Pick<HeardTurn, 'by' | 'heard'>): Sentence[] {
  const found: Sentence[] = [];
  let from = 0;
  const { words } = heard;
  /** A comma before a question or before a second condition parts two sentences. */
  const parts = (index: number) => {
    const next = words.slice(index + 1, index + 4).map(({ word }) => word);
    const soFar = words
      .slice(from, index)
      .map(({ word }) => word)
      .join(' ');
    if (words[index]!.word !== ',' || /\b(?:if|when|unless|once|should)\b/.test(soFar)) return false;
    return (
      (/^(?:what|which|where|when|who|how)$/.test(next[0]!) &&
        /^(?:do|does|is|are|was|should|would|did|goes|has|'s|will)$/.test(next[1] ?? '')) ||
      (/^(?:and|but)$/.test(next[0]!) && /^(?:if|unless|when)$/.test(next[1] ?? ''))
    );
  };
  for (let place = 0; place <= words.length; place++) {
    const word = words[place]?.word;
    if (word !== undefined && !/^[.?!;:…\n]+$/.test(word) && !parts(place)) continue;
    const own = words.slice(from, place);
    const text = own
      .map(({ word }) => word)
      .join(' ')
      .replace(/ ([,)])/g, '$1')
      .replace(/^[, ]+|[, ]+$/g, '')
      .replace(TAG, '')
      .replace(/\b(you|us|we) two\b/g, '$1')
      .replace(/\bill (?=(\w+))/g, (ill, next: string) => (actOf(next) === next ? 'i will ' : ill))
      .replace(/\bonly then (?:do|can|will) (?=we\b|i\b|you\b)/g, 'then ')
      .replace(/\bstep (?:one|1)\b,?/g, 'first')
      .replace(/,? \bstep (?:two|three|four|\d)\b,?/g, ' then')
      .replace(/\border is (?=\w+,)/, 'plan is first ');
    if (/[\p{L}\p{N}]/u.test(text)) {
      const said = bare(text);
      const marked = word?.includes('?') ?? false;
      const entities = heard.entities.filter((one) => one.from >= from && one.to <= place);
      found.push({ by, text, asks: QUESTION_WORD.test(said) || ASKING.test(said), marked, entities });
    }
    from = place + 1;
  }
  return found;
}

/** Takes in who a line names. */
export function meet(cast: Cast, { heard }: Pick<HeardTurn, 'heard'>, own: readonly string[]): void {
  for (const { text, named, kind } of heard.entities) {
    if (!named || !PEOPLE.test(kind) || own.includes(text.toLowerCase())) continue;
    cast.names.set(text.toLowerCase(), text);
    cast.last = text;
  }
  const friend = pattern`\bmy (?:friend|mate|buddy|brother|sister|son|daughter|cousin|kid|boy|girl|wife|husband
    |girlfriend
      |boyfriend|dad|mom|mum)\b(?! (?:says|said|thinks|wants))`.exec(heard.clean);
  if (friend) cast.last = friend[0].replace('my', 'your');
  const shouted = heard.words.every(({ raw }) => raw === raw.toUpperCase());
  for (const [spot, { raw, word, tag }] of heard.words.entries()) {
    // A word nobody knows, with a capital, is somebody's name, unless it was heard as something else.
    const other = heard.entities.some(
      ({ kind, from, to }) => from <= spot && spot < to && /^(?:faction|planet|place)$/.test(kind),
    );
    if (shouted || other || word === 'the' || isWordy(word) || look(word) || own.includes(word)) continue;
    if (/^\p{Lu}\p{Ll}+$/u.test(raw) && /^(?:name|noun)$/.test(tag)) cast.names.set(word, raw);
  }
  for (const { word } of heard.words) {
    const name = cast.names.get(word.replace(/'s$/, ''));
    const sex = /^(?:he|him|his)$/.test(word) ? 'he' : /^(?:she|her|hers)$/.test(word) ? 'she' : undefined;
    if (name) cast.last = name;
    else if (sex && cast.last && !cast.sex.has(cast.last)) cast.sex.set(cast.last, sex);
    else if (sex && cast.last && cast.sex.get(cast.last) !== sex)
      cast.last = [...cast.sex].findLast(([, one]) => one === sex)?.[0] ?? cast.last;
  }
}

const FRIEND = pattern`^(my|the) (friend|mate|buddy|brother|sister|son|daughter|cousin|kid|lad|boy|girl|rookie
  |recruit|medic
    |new (?:one|guy|girl|kid))\b`;

/** Whom the words begin with, and what stands after. */
export function whoStarts(text: string, speaker: Turn['by'], cast: Cast): { who: Who; rest: string } | undefined {
  const [first = ''] = text.split(/[ ,]/);
  const after = (words: string) => text.slice(words.length).replace(/^[ ,]+/, '');
  const self = speaker === 'you' ? PLAYER : MINE;
  const other = speaker === 'you' ? MINE : PLAYER;
  const both = pattern`^(?:we both|both of us|you and (?:me|i)|me and you|we all|all of us|everyone|everybody)\b`.exec(
    text,
  );
  if (both) return { who: BOTH, rest: after(both[0]) };
  if (/^(?:i|me|myself)$/.test(first)) return { who: self, rest: after(first) };
  if (/^(?:you|yourself)$/.test(first)) return { who: other, rest: after(first) };
  const own = /^(my|your) (?:guy|man|one|soldier|trooper)\b/.exec(text);
  if (own) return { who: own[1] === 'my' ? self : other, rest: after(own[0]) };
  const name = cast.names.get(first.replace(/'s$/, ''));
  if (name) return { who: name, rest: after(first) };
  const friend = FRIEND.exec(text);
  if (friend) {
    const next = after(friend[0]);
    const named = cast.names.get(next.split(/[ ,]/)[0]!);
    return named
      ? { who: named, rest: next.slice(named.length).trim() }
      : { who: `${friend[1] === 'my' ? 'your' : 'the'} ${friend[2]}`, rest: next };
  }
  if (/^(?:he|she|they|him|her|them)$/.test(first) && cast.last) return { who: cast.last, rest: after(first) };
  return undefined;
}

const ACTS = new Set(
  `go stay cover take hold watch keep bring carry drive shoot push lead guard sit do run stand wait hide fix
   repair reset grab get draw open shut close clear kill handle hang move fall pull give put use save throw
   call drop start set mark scout flank bait distract heal revive patch check follow protect defend block pick
   plant man break hit lure tank snipe rush look deal fight search camp charge stick walk head work kick mind
   operate pilot fly fire plug press hack escort help tail sweep dig load climb jump stop build place shout
   crack aim leave enter count have spot pin slow relay hunt lay burn blow smash pack gather loot buy hire tow
   park creep sneak circle come finish copy speak paint refill stack weld cut arm disarm defuse wire unlock
   lock trigger activate boot send signal wave deliver drag haul roll slide swim peel flush rig tag steal heat
   spread chuck toss lob yell remind wake ping tell swing cook bail try skip squeeze flip turn catch unload
   hook tie jam force pry lift lower raise dive duck crawl warn feed free untie chase reach scan hammer knock
   split land argue meet find`.split(/\s+/),
);

/** A verb of doing in its plain form, where the word is one and is not in the past. */
export function actOf(word: string): string | undefined {
  if (word === 'left' || word === 'got') return undefined;
  const plain = [verbOf(word), word.replace(/s$/, ''), word.replace(/(?:es|ing)$/, '')].find((one) => ACTS.has(one));
  return plain && (word === plain || /(?:s|ing)$/.test(word)) ? plain : undefined;
}

const PIECES = pattern`, (?:and |then |and then )?|(?: and| then| and then| while| but| plus|, and|, then) (?=\S)`;
/** The pieces of a sentence, with whether each came after a "then". */
export function piecesIn(text: string): { text: string; then: boolean }[] {
  const found: { text: string; then: boolean }[] = [];
  let [rest, then] = [text.replace(/^(?:and|but|so|ok) (?=then )/, ''), false];
  for (;;) {
    const cut = PIECES.exec(rest);
    const piece = (cut ? rest.slice(0, cut.index) : rest).trim();
    const opens = /^(?:and )?(?:then|next(?= (?:we|the|do|go)\b)|after that|afterwards|finally) /.exec(piece);
    if (piece) found.push({ text: opens ? piece.slice(opens[0].length) : piece, then: then || Boolean(opens) });
    if (!cut) return found;
    then = /then/.test(cut[0]);
    rest = rest.slice(cut.index + cut[0].length);
  }
}

const TURN: Readonly<Record<string, string>> = {
  i: 'you',
  me: 'you',
  my: 'your',
  mine: 'yours',
  myself: 'yourself',
  your: 'my',
  yours: 'mine',
  yourself: 'myself',
};
const BEFORE_I =
  /^(?:if|when|while|until|that|before|after|as|because|and|where|what|once|unless|whoever|whatever|then|,)$/;

/** Words of the player as the commander says them, and names with their capitals. The commander's own stay. */
export function turn(text: string, speaker: Turn['by'], cast: Cast): string {
  const words = text.split(' ');
  return words
    .map((word, index) => {
      const [, core = word, mark = ''] = /^(.*?)([,.?!]*)$/.exec(word)!;
      const before = words[index - 1] ?? 'and';
      const name = cast.names.get(core) ?? (core.endsWith("'s") && cast.names.get(core.slice(0, -2)));
      if (name) return name + (core.endsWith("'s") ? "'s" : '') + mark;
      if (speaker === 'me') return word;
      if (core === 'you') return (BEFORE_I.test(before) || before.endsWith(',') ? 'I' : 'me') + mark;
      if (before === 'i' && core === 'am') return `are${mark}`;
      if (before === 'you' && core === 'are') return `am${mark}`;
      // "The mine" is a place.
      if (core === 'mine' && /^(?:the|a|that|this|old|bell)$/.test(before)) return word;
      return (TURN[core] ?? core) + mark;
    })
    .join(' ');
}

const SMALL = new Set(
  `a an the my your his her our their its this that these those one ones thing things stuff side some any of to on in at
   for with and or from by up out off it them they he she we us i me you be is are am was do does go get take have then
   first last second next just now again back into onto over right there here will can would should not no guy guys big
   bit lot all both still if when until while so too very who what which`.split(/\s+/),
);
const stem = (word: string) =>
  word
    .replace(/'s$/, '')
    .replace(/(?:ies|y)$/, 'i')
    .replace(/(?:ing|ed|es|s|e)$/, '');

/** The words that tell one thing from another. Where only small words stand, they are all there is to go by. */
export function core(text: string): string[] {
  const words: string[] = text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  const own = words.filter((word) => !SMALL.has(word) || (word === 'right' && !words.includes('left')));
  return (own.length ? own : words.filter((word) => !/^(?:the|a|an|one|it|to|is|go|do)$/.test(word))).map(stem);
}
export const shared = (one: string, other: string): number => {
  const has = new Set(core(other));
  return core(one).filter((word) => has.has(word)).length;
};
