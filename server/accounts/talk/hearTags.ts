// What each word does in its sentence: a noun, a verb, a name. The closed kinds of word are listed here; for the rest
// the lexicon says what a word can be, and the words beside it decide.
import { look, set, verbOf } from './hearLexicon.ts';
import type { Token } from './hearWords.ts';
import type { Tag } from './types.ts';

export const BEING = set('be am is are was were been being');
export const DOING = set('do does did');
export const HAVE = set('have has had');
export const MODAL = set('will would can could shall should may might must');
/** Who speaks, who is spoken to, and both. */
export const PLAYER = set('i me my mine myself');
export const COMMANDER = set('you your yours yourself');
export const BOTH = set('we us our ours ourselves');
export const OTHERS = set('he him his himself she her hers herself they them their theirs themselves it its itself');
export const OWNERS = set('my your his her our their its');
const SUBJECTS = set('i you he she it we they who everyone everybody someone somebody nobody anyone');
const PRONOUNS = set(
  [...PLAYER, ...COMMANDER, ...BOTH, ...OTHERS].join(' ') +
    ' someone somebody something anyone anybody anything everyone everybody everything nobody noone nothing ' +
    'whatever ones',
);

const CLOSED: readonly (readonly [Tag, ReadonlySet<string>])[] = [
  ['article', set('a an the this that these those each every some any another')],
  ['not', set('not no never none neither nor nope')],
  ['helper', set([...BEING, ...DOING, ...HAVE, ...MODAL].join(' '))],
  ['question', set('who whom whose what which when where why how')],
  ['pronoun', PRONOUNS],
  [
    'preposition',
    set(
      'of in on at to for from by with about into onto over under up down out off after before during without ' +
        'through between against behind near around across along since until till inside outside above below ' +
        'beside past like than as per',
    ),
  ],
  ['joiner', set('and or but so if because while though although unless than whether')],
  [
    'shout',
    set(
      'lol lmao lmfao rofl haha hahaha hehe omg wtf ugh hmm hm huh oh ah aw aww yo hey hi hello wow yay yikes ' +
        'oops whoops meh nah yeah yes ok bruh btw uh um er eh ooh oof phew shh psst argh gah bye goodbye thanks ' +
        'please cheers damn welcome',
    ),
  ],
  [
    'adverb',
    set(
      'very really just still already always often sometimes maybe probably actually finally too also even ' +
        'again here there now then soon later ever yet almost nearly only quite pretty rather anyway instead ' +
        'away back together today tonight tomorrow yesterday once twice definitely basically honestly literally ' +
        'alone ago',
    ),
  ],
];
const closed = new Map<string, Tag>();
for (const [tag, words] of CLOSED) for (const word of words) if (!closed.has(word)) closed.set(word, tag);

const COUNTS =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen ' +
  'seventeen eighteen nineteen twenty';
/** Numbers written out, with what each is. */
export const NUMBERS: ReadonlyMap<string, number> = new Map([
  ...COUNTS.split(' ').map((word, value) => [word, value] as const),
  ...'thirty forty fifty sixty seventy eighty ninety'.split(' ').map((word, spot) => [word, (spot + 3) * 10] as const),
  ['hundred', 100],
  ['thousand', 1000],
  ['dozen', 12],
]);
export const ORDINALS = 'first second third fourth fifth sixth seventh eighth ninth tenth'.split(' ');

const named: Readonly<Record<string, Tag>> = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb' };

/** Which of the things a word can be it is here, from the words before and after it. */
function chosen(can: string, token: Token, before: Token | undefined, after: Token | undefined): Tag {
  const has = (letter: string) => can.includes(letter);
  const pick = (letters: string): Tag => named[[...letters].find(has) ?? can[0] ?? 'n']!;
  const nounNext = !!after && !closed.has(after.word) && (look(after.word)?.can.includes('n') ?? !look(after.word));
  const objectNext = !!after && (after.tag === 'article' || after.tag === 'pronoun' || OWNERS.has(after.word));
  if (!before || before.tag === 'mark' || before.tag === 'joiner' || before.tag === 'shout')
    return objectNext && has('v') ? 'verb' : nounNext && has('a') ? 'adjective' : pick(can);
  if (OWNERS.has(before.word) && !(before.word === 'her' && objectNext))
    return nounNext && has('a') ? 'adjective' : pick('nav');
  if (before.tag === 'article' || before.tag === 'number')
    return nounNext && has('a')
      ? 'adjective'
      : /^(?:this|that)$/.test(before.word) && objectNext
        ? pick('vna')
        : pick('nav');
  if (BEING.has(before.word)) return token.word.endsWith('ing') ? 'verb' : nounNext ? pick('anv') : pick('avn');
  if (HAVE.has(before.word)) return pick(token.word === token.lemma ? 'anv' : 'van');
  if (MODAL.has(before.word) || DOING.has(before.word) || before.word === 'to' || before.tag === 'not')
    return pick('vanr');
  if (SUBJECTS.has(before.word)) return pick('vrna');
  if (before.word === 'who') return pick('vanr');
  if (before.tag === 'preposition') return nounNext && has('a') ? 'adjective' : pick('nav');
  if (before.tag === 'adjective') return nounNext && has('a') ? 'adjective' : pick('navr');
  const past = /(?:[^e]ed)$/.test(token.word) && token.word.length > 4;
  if (past && (before.tag === 'noun' || before.tag === 'name') && !after?.word.match(/^(?:$|and|but)$/)) return 'verb';
  if (before.tag === 'noun' || before.tag === 'name') {
    // "the school play": nothing follows that it could be done to.
    if (has('n') && token.word === token.lemma && !/s$/.test(before.word) && (!after || after.tag === 'mark'))
      return 'noun';
    if (has('v') && (objectNext || token.word !== token.lemma || !has('n'))) return 'verb';
    return pick(can);
  }
  if (before.tag === 'verb')
    return objectNext && !has('n') ? pick('vrna') : nounNext && has('a') ? 'adjective' : pick('nrav');
  return nounNext && has('a') ? 'adjective' : pick(can);
}

export function tag(words: readonly Token[]): void {
  for (const token of words) {
    if (token.tag === 'mark') continue;
    const known = look(token.word);
    token.can = known?.can ?? '';
    if (/^(?:[$£€]?\d|@\d)/.test(token.word) || NUMBERS.has(token.word)) token.tag = 'number';
    else token.tag = closed.get(token.word) ?? 'noun';
    if (known) token.lemma = known.lemma;
    if (BEING.has(token.word)) token.lemma = 'be';
    else if (DOING.has(token.word)) token.lemma = 'do';
    else if (HAVE.has(token.word)) token.lemma = 'have';
    else if (closed.has(token.word)) token.lemma = token.word;
  }
  /** The word "waiting" hangs on in "were you just waiting": the last that is no "not", "just" or "you". */
  const hangsOn = (spot: number) => {
    let back = spot - 1;
    while (/^(?:adverb|not)$/.test(words[back]?.tag ?? '') || (SUBJECTS.has(words[back]?.word ?? '') && back > 0))
      back--;
    return words[back]?.word ?? '';
  };
  words.forEach((token, spot) => {
    const after = words[spot + 1];
    // "do i just farm": what "just" stands before is as it would be without it.
    const before = /^(?:just|even|really|actually|always|never|still|only|probably|also)$/.test(
      words[spot - 1]?.word ?? '',
    )
      ? words[spot - 2]
      : words[spot - 1];
    const open = token.tag === 'noun' && !closed.has(token.word);
    if (
      open &&
      /^(?:kind|sort)$/.test(token.word) &&
      after?.word === 'of' &&
      before?.tag !== 'article' &&
      before?.tag !== 'question'
    )
      token.tag = 'adverb';
    else if (
      open &&
      verbOf(token.word) !== token.word &&
      ((/ing$/.test(token.word) &&
        BEING.has(hangsOn(spot)) &&
        !/^(?:boring|annoying|amazing|exciting|interesting|missing|confusing|tiring|worrying|willing)$/.test(
          token.word,
        )) ||
        (/ed$/.test(token.word) && HAVE.has(hangsOn(spot)) && look(after?.word ?? '')?.can[0] !== 'n'))
    )
      token.tag = 'verb';
    // "missed my bus", with whoever missed it left out.
    else if (
      open &&
      (!before || /^(?:mark|joiner|shout)$/.test(before.tag)) &&
      /ed$/.test(token.word) &&
      verbOf(token.word) !== token.word &&
      after &&
      (OWNERS.has(after.word) || /^(?:article|pronoun)$/.test(after.tag))
    )
      token.tag = 'verb';
    else if (token.tag === 'noun' && token.can && !closed.has(token.word))
      token.tag =
        token.word === 'way' && /^(?:too|more|better|worse|less|\w+er)$/.test(after?.word ?? '')
          ? 'adverb'
          : chosen(token.can, token, before, after);
    // "have got to" and "do the dishes" are verbs of their own; "like" is one after a subject, "no" a shout alone.
    else if (
      token.word === 'like' &&
      before &&
      ((SUBJECTS.has(before.word) && !/body$|one$/.test(before.word)) ||
        DOING.has(before.word) ||
        before.word === 'would')
    )
      token.tag = 'verb';
    else if ((HAVE.has(token.word) || DOING.has(token.word)) && after && /^(?:article|number)$/.test(after.tag))
      token.tag = 'verb';
    else if (
      token.tag === 'article' &&
      (!after || after.tag === 'mark' || after.tag === 'helper' || after.tag === 'joiner')
    )
      token.tag = 'pronoun';
    // "so tired" and "talks so fast", not "so i left" or "so dinner is off".
    else if (
      token.word === 'so' &&
      before &&
      !/^(?:mark|joiner|shout)$/.test(before.tag) &&
      after &&
      /^(?:much|many|few)$|^[^n]*[ar][^n]*$/.test(
        after.word === 'much' || closed.get(after.word) === 'adverb' ? 'much' : (look(after.word)?.can ?? ''),
      )
    )
      token.tag = 'adverb';
    if (token.tag === 'verb') token.lemma = verbOf(token.word);
  });
  mend(words);
}

/** A part of a sentence with no verb has one that was taken for something else: "i burned the rice", "my dog barks". */
function mend(words: readonly Token[]): void {
  let from = 0;
  for (let to = 0; to <= words.length; to++) {
    if (to < words.length && words[to]!.tag !== 'mark' && words[to]!.tag !== 'joiner') continue;
    const part = words.slice(from, to);
    from = to + 1;
    if (part.some((token) => token.tag === 'verb' || token.tag === 'helper')) continue;
    const found = part.findIndex((token, spot) => {
      if (spot === 0 || !/^(?:noun|adjective)$/.test(token.tag) || !/[^s]s$|ed$/.test(token.word)) return false;
      let back = spot - 1;
      while (back > 0 && part[back]!.tag === 'adverb') back--;
      const does = part[back]!;
      const subject = SUBJECTS.has(does.word) || (does.tag === 'noun' && back > 0 && !/s$/.test(does.word));
      return subject && verbOf(token.word) !== token.word;
    });
    const token = part[found];
    if (!token) continue;
    token.tag = 'verb';
    token.lemma = verbOf(token.word);
  }
}
