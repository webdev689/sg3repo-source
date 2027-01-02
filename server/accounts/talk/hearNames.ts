// Who and what a line gives a name to. A name is known by how it is introduced ("her name is Pepper", "my friend
// Jonas", "a band called Wet Cement", "@Harlan"), by a capital inside a sentence, or by being a name people have that
// is no common word. Anything less sure is left alone.
import { entity, type Found, type Finding } from './hearFinding.ts';
import { gameNameAt } from './hearGame.ts';
import { genderOf, isWordy, kindOf, look, nameOf, rankOf, set } from './hearLexicon.ts';
import { BEING, OWNERS } from './hearTags.ts';
import { CLOSED, type Token } from './hearWords.ts';
import type { Kind } from './types.ts';

/** What is never a name, however it is written. */
const NEVER = set(
  'i im monday tuesday wednesday thursday friday saturday sunday january february march april may june ' +
    'july august september october november december sir madam ma dude bro man mate evening morning ' +
    'afternoon ok intel english dog cat after before again back today tomorrow tonight yesterday sick it me ' +
    'him her them that this by in',
);
const SOLDIERS = set('soldier medic recruit trooper corporal sergeant gunner sharpshooter sniper engineer scout');
const HIRED = set('hire hired recruit recruited train trained deploy deployed');
const CREW = /^(?:soldier|recruit|medic|sharpshooter|gunner|bunk|crew|hire|deploy|trooper)$/;
/** What only somebody alive does. */
const LIVES = /^(?:says|said|wants|loves|hates|sends|misses|thinks|reckons|sleeps|snores|ate|hid|ran)$/;
const TITLES = set('sir mr mrs ms miss dr lady lord captain professor king queen princess prince uncle aunt auntie');
/** What stands before a planet that is an everyday word too. */
const HELD = set(
  'on to at from in fly flying do run land visit try take hold hit lost lose has have took for of near ' +
    'attack defend save',
);
const COMMANDS = set('commander captain pilot');
const ROLES = set('girl guy boy man woman one person lad bloke kid name');
/** What a name is given to that is neither person nor animal. */
const PLACES = set('town village city street place bakery cafe restaurant bar pub shop club school country island');
const THINGS = set(
  'squad team crew band song album book game show film movie series car boat van play poem channel server ' +
    'podcast project ship',
);

const shouted = (token: Token) =>
  token.raw.length > 1 && token.raw === token.raw.toUpperCase() && /\p{Lu}{2}/u.test(token.raw);
const capped = (token: Token) => token.cap && !token.first && !shouted(token) && token.raw !== 'I';
const isName = (token: Token | undefined): boolean =>
  !!token && token.tag !== 'mark' && !CLOSED.has(token.word) && !NEVER.has(token.word) && /^\p{L}/u.test(token.word);
/** A name people have that is no common word. */
const sure = (token: Token | undefined): boolean =>
  isName(token) && nameOf(token!.word) !== undefined && !isWordy(token!.word);

/** Who a name belongs to, from the words of its line. */
function kindFor(finding: Finding, spot: number, near?: Token): Kind {
  const { words, entities } = finding;
  const word = near?.lemma ?? '';
  if (near) {
    if (kindOf(near.word, word) === 'animal') return 'animal';
    if (SOLDIERS.has(word)) return 'soldier';
    if (COMMANDS.has(word)) return 'commander';
    if (word === 'union') return 'union';
    if (PLACES.has(word)) return 'place';
    if (THINGS.has(word)) return 'thing';
    if (kindOf(near.word, word) === 'person') return ROLES.has(word) && crewLine(words) ? 'soldier' : 'person';
  }
  const before = words[spot - 1]?.word ?? '';
  if (/^(?:lost|lose)$/.test(before) || HIRED.has(before) || crewLine(words)) return 'soldier';
  if (/^(?:flies|flew|commands)$/.test(words[spot + 1]?.word ?? '')) return 'commander';
  const pet = words.find(
    (token) =>
      kindOf(token.word, token.lemma) === 'animal' &&
      token.tag === 'noun' &&
      /^(?:my|our|his|her|their|your|a|one|the|new)$/.test(words[words.indexOf(token) - 1]?.word ?? ''),
  );
  const person = words.some((token) => kindOf(token.word, token.lemma) === 'person' && token.tag === 'noun');
  const owned =
    /^(?:name|names|called|named|him|her|it|them)$/.test(words[spot - 1]?.word ?? '') ||
    words[spot - 2]?.word === 'name';
  return (pet && !person && owned) ||
    entities.some((one) => one.named && one.kind === 'animal' && one.head === words[spot]!.lemma)
    ? 'animal'
    : 'person';
}
const crewLine = (words: readonly Token[]) => words.some(({ lemma, tag }) => CREW.test(lemma) && tag !== 'mark');

/** Where a name of one to four words that begins here ends. Long names are for things, which are not one person's. */
function nameEnd(words: readonly Token[], from: number, most: number): number {
  let to = from + 1;
  while (to < from + most) {
    const token = words[to];
    if (!token || !isName(token) || (token.cap !== words[from]!.cap && most < 4)) break;
    if (most < 4 && !capped(token)) break;
    if (most >= 4 && /^(?:verb|helper)$/.test(token.tag) && token.word !== token.lemma) break;
    to++;
  }
  return to;
}

function give(finding: Finding, from: number, to: number, kind: Kind, more: Partial<Found> = {}): Found {
  const { words } = finding;
  for (const token of words.slice(from, to)) [token.tag, token.lemma] = ['name', token.word.replace(/^@|'s$/g, '')];
  const gender = /^(?:thing|place|union|gear|vehicle)$/.test(kind) ? undefined : nameOf(words[from]!.word);
  const head = words
    .slice(from, to)
    .map(({ word }) => word.replace(/^@/, '').replace(/'s$/, ''))
    .join(' ');
  return entity(finding, kind, from, to, {
    head,
    named: true,
    ...(gender === 'she' || gender === 'he' ? { pronoun: gender } : {}),
    ...more,
  });
}

/** The game's own names first: nobody's sister is a Bulwark. */
export function findGame(finding: Finding): void {
  const { words, taken } = finding;
  for (let spot = 0; spot < words.length; spot++) {
    const found = taken[spot] ? undefined : gameNameAt(words, spot);
    if (!found) continue;
    const [name, size] = found;
    const [before, after] = [words[spot - 1], words[spot + size]];
    if (name.kind === 'money' && before?.tag === 'number') continue;
    // "she is a rifle": nobody is one.
    if (
      before?.tag === 'article' &&
      BEING.has(words[spot - 2]?.word ?? '') &&
      /^(?:he|she|i|you)$/.test(words[spot - 3]?.word ?? '')
    )
      continue;
    const inside = words.slice(spot, spot + size).some((token) => capped(token));
    // "her name is Juniper" and "my friend Flint" are people; "the moth", "a thorn in my foot" are words.
    const given =
      /^(?:called|named)$/.test(before?.word ?? '') ||
      (BEING.has(before?.word ?? '') && words[spot - 2]?.word === 'name');
    const kin =
      !!before &&
      kindOf(before.word, before.lemma) === 'person' &&
      !!name.common &&
      OWNERS.has(words[spot - 2]?.word ?? '');
    if (given || kin) continue;
    if (name.common && !inside) {
      const open =
        !before ||
        before.tag === 'mark' ||
        before.word === 'fly' ||
        /^(?:preposition|joiner|verb|helper|shout|adverb)$/.test(before.tag);
      const ends = !after || after.tag !== 'noun' || /^(?:first|tonight|tomorrow|today)$/.test(after.word);
      const plural = words[spot]!.word !== name.head;
      // "is thorn still ours", "wanna fly ember?".
      const asked =
        BEING.has(before?.word ?? '') &&
        !words[spot - 2] &&
        /^(?:still|ours|safe|gone|ok|under|taken|held|free|lost)$/.test(after?.word ?? '');
      const place =
        asked || HELD.has(before?.word ?? '') || !before || before.tag === 'joiner' || before.tag === 'mark';
      if (!open || !ends || plural || !place || (name.kind === 'gear' && !before)) continue;
      if (
        /^(?:earth|mars)$/.test(name.head) &&
        /^(?:on)$/.test(before?.word ?? '') &&
        /^(?:what|how|why)$/.test(words[spot - 2]?.word ?? '')
      )
        continue;
    }
    if (name.kind === 'gear' && !name.name && words[spot]!.tag === 'verb' && size === 1) continue;
    if (
      name.head === 'operation' &&
      words.some(({ word }) =>
        /^(?:need|needs|needed|had|having|vet|doctor|hospital|surgeon|surgery|recover\w*)$/.test(word),
      )
    )
      continue;
    if (/^(?:operation|defense|escort|convoy|quarantine)$/.test(name.head) && OWNERS.has(before?.word ?? '')) continue;
    if (name.name)
      for (const token of words.slice(spot, spot + size))
        [token.tag, token.lemma] = ['name', size > 1 ? token.word : name.head];
    else if (size > 1) for (const token of words.slice(spot, spot + size)) token.tag = 'noun';
    entity(finding, name.kind, spot, spot + size, {
      head: name.head,
      ...(name.name ? { named: true, text: name.name } : {}),
      ...ownerOf(ahead(words, spot)),
    });
    spot += size - 1;
  }
}

/** Whose a thing is, from the word before it. */
export function ownerOf(before: Token | undefined): { readonly of?: string } {
  if (before?.word === 'my' || before?.word === 'our') return { of: 'you' };
  return before?.word === 'your' ? { of: 'me' } : {};
}
/** The word before a thing, past "last", "first" and "only": "your" of "your last mission". */
export const ahead = (words: readonly Token[], spot: number): Token | undefined =>
  /^(?:last|first|next|own|only|other|second)$/.test(words[spot - 1]?.word ?? '') ? words[spot - 2] : words[spot - 1];

export function findNames(finding: Finding): void {
  const { words, taken } = finding;
  for (let spot = 0; spot < words.length; spot++) {
    const token = words[spot]!;
    if (taken[spot] || token.tag === 'mark') continue;
    if (token.word.startsWith('@')) {
      give(finding, spot, spot + 1, 'commander');
      continue;
    }
    // "my squad is called the soggy biscuits".
    const the = words[spot - 1]?.word === 'the' && /^(?:called|named)$/.test(words[spot - 2]?.word ?? '') ? 1 : 0;
    const [one, two] = [words[spot - 1 - the], words[spot - 2 - the]];
    // "her name is Pepper", "the vet is called Ms Rao", "a cat named Smoky", "we call her Biscuit".
    const isCalled = /^(?:called|named)$/.test(one?.word ?? '') || (one?.word === 'by' && two?.lemma === 'go');
    // "my old boss Mr Hale", "a cat called Sir Pounce".
    if (TITLES.has(token.word) && isName(words[spot + 1]) && (capped(words[spot + 1]!) || isCalled)) {
      const to = nameEnd(words, spot + 1, 2);
      const holder = isCalled ? (BEING.has(two?.word ?? '') ? words[spot - 3] : two) : one;
      const pronoun = /^m(?:rs|s|iss)$/.test(token.word) ? 'she' : token.word === 'mr' ? 'he' : undefined;
      give(finding, spot, to, kindFor(finding, spot, holder), pronoun ? { pronoun } : {});
      spot = to - 1;
      continue;
    }
    const nameIs = !!one && (BEING.has(one.word) || one.word === ':') && two?.word === 'name';
    const callHer =
      /^(?:her|him|it|them)$/.test(one?.word ?? '') &&
      /^(?:call|called|name|named|calls|calling|naming)$/.test(two?.word ?? '');
    if (isName(token) && (isCalled || nameIs || callHer)) {
      const holder =
        isCalled && one?.word !== 'by'
          ? BEING.has(two?.word ?? '')
            ? words[spot - 3 - the]
            : two
          : nameIs
            ? owner(words, spot - 3)
            : undefined;
      const passive =
        !isCalled ||
        one?.word === 'by' ||
        BEING.has(two?.word ?? '') ||
        (!!two && /^(?:noun|pronoun)$/.test(two.tag) && !/^(?:i|he|she|we|they|you|who)$/.test(two.word));
      const fits = capped(token) || sure(token) || !look(token.word) || !look(token.word)!.can.startsWith('r');
      const plain =
        token.tag === 'adverb' || (nameIs && token.tag === 'adjective' && !isWordy(token.word) && !token.cap);
      if (passive && fits && !plain && !(callHer && !capped(token) && !sure(token) && !isWordy(token.word))) {
        const kind = kindFor(finding, spot, holder && holder.tag === 'noun' ? holder : undefined);
        const long = kind === 'thing' || kind === 'place' || kind === 'union';
        const to = nameEnd(words, spot, long ? 4 : 3);
        const pronoun =
          nameIs && !long
            ? (pronounOf(words[spot - 3]) ?? genderOf(holder?.lemma ?? ''))
            : callHer
              ? pronounOf(one)
              : undefined;
        give(finding, spot, to, kind, pronoun ? { pronoun } : {});
        spot = to - 1;
        continue;
      }
    }
    // "darren his name is".
    if (
      isName(token) &&
      !/^(?:verb|helper)$/.test(token.tag) &&
      OWNERS.has(words[spot + 1]?.word ?? '') &&
      words[spot + 2]?.word === 'name' &&
      BEING.has(words[spot + 3]?.word ?? '')
    ) {
      const pronoun = pronounOf(words[spot + 1]);
      give(finding, spot, spot + 1, kindFor(finding, spot), pronoun ? { pronoun } : {});
      continue;
    }
    if (!isName(token)) continue;
    // "my union... old dogs", where nothing but the stop says that it is its name.
    if (/^(?:\.{2,}|…|:)$/.test(one?.word ?? '') && two?.word === 'union') {
      const to = nameEnd(words, spot, 4);
      if (!words[to] || words[to].tag === 'mark') {
        give(finding, spot, to, 'union', { of: 'you' });
        spot = to - 1;
        continue;
      }
    }
    // "biscuit says hi": no biscuit does.
    const starts = !one || one.tag === 'mark' || one.tag === 'joiner' || one.tag === 'shout';
    if (starts && isWordy(token.word) && LIVES.test(words[spot + 1]?.word ?? '') && nameOf(token.word) !== 'they') {
      give(finding, spot, spot + 1, kindOf(token.word) ? 'animal' : kindFor(finding, spot));
      continue;
    }
    // "i named my rifle Gertrude".
    const holds = taken[spot - 1];
    if (
      capped(token) &&
      typeof holds === 'object' &&
      /^(?:gear|vehicle)$/.test(holds.kind) &&
      !holds.named &&
      holds.of
    ) {
      give(finding, spot, spot + 1, holds.kind);
      continue;
    }
    // "my friend Jonas", "the new girl, Petra", "my brother lee".
    const comma = one?.word === ',' ? 1 : 0;
    const kin = words[spot - 1 - comma];
    const role = kin && kin.tag === 'noun' ? kindOf(kin.word, kin.lemma) : undefined;
    const known =
      role === 'person' ||
      role === 'animal' ||
      SOLDIERS.has(kin?.lemma ?? '') ||
      COMMANDS.has(kin?.word ?? '') ||
      ROLES.has(kin?.word ?? '');
    if (
      known &&
      (capped(token) ||
        sure(token) ||
        (!comma && isWordy(token.word) && OWNERS.has(words[spot - 2]?.word ?? '') && follows(words, spot))) &&
      kin!.word === kin!.lemma
    ) {
      const to = nameEnd(words, spot, 3);
      const pronoun = genderOf(kin!.word);
      give(finding, spot, to, kindFor(finding, spot, kin), pronoun === 'she' || pronoun === 'he' ? { pronoun } : {});
      spot = to - 1;
      continue;
    }
    if (one?.tag === 'article' && !capped(token)) continue;
    if (
      capped(token) &&
      (nameOf(token.word) !== undefined || !look(token.word) || isUnusual(token) || isCappedPair(words, spot))
    ) {
      const to = nameEnd(words, spot, 3);
      const place =
        !nameOf(token.word) &&
        /^(?:in|near|at|from|to)$/.test(one?.word ?? '') &&
        !/^(?:talk|spoke|speak|talking|said|lie|gave|married)$/.test(two?.word ?? '');
      // "my best sniper is Yuki".
      const role = BEING.has(one?.word ?? '') && SOLDIERS.has(two?.lemma ?? '') ? two : undefined;
      give(finding, spot, to, place ? 'place' : kindFor(finding, spot, role));
      spot = to - 1;
    } else if (sure(token) && !(token.tag === 'verb' && !token.cap)) {
      const to = token.cap ? nameEnd(words, spot, 3) : spot + 1;
      give(finding, spot, to, kindFor(finding, spot));
      spot = to - 1;
    } else if (
      token.cap &&
      token.first &&
      !shouted(token) &&
      (isWordy(token.word.replace(/'s$/, '')) || !look(token.word)) &&
      (acts(words[spot + 1]) || token.word.endsWith("'s"))
    ) {
      give(finding, spot, spot + 1, kindFor(finding, spot));
    }
  }
  again(finding);
}

/** A word few players would write, so that its capital is a name's. */
const isUnusual = ({ word, lemma }: Token) => rankOf(word) === undefined && !kindOf(word, lemma) && word.length < 9;
/** Two words with capitals in a row are a name, whatever they mean: "Old Dogs". */
const isCappedPair = (words: readonly Token[], spot: number) =>
  capped(words[spot]!) && isName(words[spot + 1]) && words[spot + 1]!.cap && !shouted(words[spot + 1]!);
/** Whether a word is what somebody named before it does. */
const acts = (next: Token | undefined) =>
  !!next &&
  (/^(?:is|was|has|had|does|did|says|said|will|can|and|wants|just|never|always|keeps|got|went)$/.test(next.word) ||
    (next.tag === 'verb' && /(?:s|ed)$/.test(next.word)));
/** "my dog pepper is ill" gives a name, "my dog will eat anything" does not. */
const follows = (words: readonly Token[], spot: number) =>
  !/^(?:will|may|can|bit|hit|got|rocks)$/.test(words[spot]!.word) &&
  words[spot]!.tag !== 'verb' &&
  (!words[spot + 1] || words[spot + 1]!.tag === 'mark' || acts(words[spot + 1]));

const pronounOf = (token: Token | undefined) =>
  /^(?:her|she)$/.test(token?.word ?? '') ? 'she' : /^(?:his|him|he)$/.test(token?.word ?? '') ? 'he' : undefined;
/** What "the band's name is" or "my dog's name is" names. */
const owner = (words: readonly Token[], spot: number) =>
  words[spot]?.word.endsWith("'s") || kindOf(words[spot]?.word ?? '') ? words[spot] : undefined;

/** A name given once in a line is the same name wherever the line has it again: "biscuit … and biscuit says hi". */
function again(finding: Finding): void {
  const { words, taken, entities } = finding;
  for (const found of entities.filter(({ named, head }) => named && !head.includes(' ')))
    words.forEach((token, spot) => {
      if (!taken[spot] && token.word === found.head && token.tag !== 'mark') {
        const { kind, pronoun } = found;
        give(finding, spot, spot + 1, kind, pronoun ? { pronoun } : {});
      }
    });
}
