// The questions in a line, marked or not: "how many seats did i say", "you in?", "if i sleep now how many hours i
// have". Each says what it wants, whom it is about, what it offers to choose from, and whether it asks for something
// that was said before.
import { any, kindOf, set } from './hearLexicon.ts';
import { BEING, BOTH, COMMANDER, DOING, HAVE, MODAL, OTHERS, PLAYER } from './hearTags.ts';
import type { Token } from './hearWords.ts';
import type { Question } from './types.ts';

type Wants = Question['wants'];

/** What stands before a question and is no part of it. */
const OPENERS = set(
  'ok so and but by the way well wait hey lol yeah yes no also anyway then like now alright right honestly ' +
    'hm hmm oh um uh yo dude bro man mate commander sorry quick serious random question sir haha because ' +
    'seriously hello hi or',
);
const SUBJECT = set('i you he she it we they there this that these those anyone anybody someone everyone nobody');
/** Which subjects each form of "be" goes before: "is i" begins nothing. */
const AGREES: ReadonlyMap<string, RegExp> = new Map([
  ['am', /^i$/],
  ['is', /^(?:he|she|it|this|that|there|any\w+|some\w+|every\w+|nobody)$/],
  ['are', /^(?:you|we|they|these|those|there)$/],
  ['be', /^$/],
  ['been', /^$/],
  ['being', /^$/],
]);
/** After these, a question word opens no question of its own: "i know how many". */
const KNOWING = set(
  'know see tell ask guess remember forget wonder show sure matter not idea check care learn depend hear ' +
    'understand of about on',
);
const STATES = set(
  'in up there around on ready ok good coming sure done free busy serious awake alive alright here okay ' +
    'back down well',
);
const ASKING = set(
  'ready right deal really ok okay yeah yes no huh eh hm hmm seriously sure agreed understood coming clear ' +
    'you why what who when where how which',
);
const ANY =
  /^(?:tips?|ideas?|advice|chance|news|luck|thoughts|suggestions|plans|requests|good|questions|other|last|of)$/;

const said = (words: readonly Token[]) => words.map(({ word }) => word).join(' ');
const isAux = (word: string) => BEING.has(word) || DOING.has(word) || HAVE.has(word) || MODAL.has(word);

/** Whether a question begins at a word. `opens` says that nothing of the sentence comes before it. */
function begins(words: readonly Token[], spot: number, opens: boolean, leads: boolean, asked: boolean): boolean {
  const token = words[spot]!;
  const [next, second] = [words[spot + 1], words[spot + 2]];
  const before = words[spot - 1];
  if (opens && token.tag === 'preposition' && next?.tag === 'question')
    return begins(words, spot + 1, true, leads, asked);
  if (token.tag === 'question') {
    const embedded =
      !opens &&
      (/^(?:verb|preposition|pronoun|not|noun|name|adjective)$/.test(before?.tag ?? '') ||
        before?.word === 'so' ||
        before?.word === 'guess') &&
      !/^(?:me|then|thing|one|lol|ok)$/.test(before?.word ?? '');
    const inverted = !!next && isAux(next.word);
    const how =
      /^how$/.test(token.word) &&
      /^(?:many|much|long|old|far|often|big|come|about|hard|bad|deep|tall|fast|late|soon)$/.test(next?.word ?? '');
    const what =
      /^(?:what|which|whose)$/.test(token.word) &&
      (next?.tag === 'noun' || next?.tag === 'adjective') &&
      words.slice(spot + 2, spot + 6).some(({ word }) => isAux(word) || SUBJECT.has(word));
    if (/^what$/.test(token.word) && next?.word === 'a')
      return asked && opens && !/^(?:way|day|mess|shame|night|game|idiot)$/.test(second?.word ?? '');
    if (token.word === 'what' && /^(?:if|about)$/.test(next?.word ?? '')) return opens || !embedded;
    if (how && !KNOWING.has(before?.lemma ?? '')) return true;
    if (inverted && (!embedded || (SUBJECT.has(second?.word ?? '') && !KNOWING.has(before?.lemma ?? '')))) return true;
    // "when you say that, did you": what is asked comes after.
    if (
      opens &&
      token.word === 'when' &&
      words.some(({ word }, i) => i > spot + 1 && isAux(word) && SUBJECT.has(words[i + 1]?.word ?? ''))
    )
      return false;
    if (opens && token.word === 'which' && next?.word === 'of') return true;
    if (what && !embedded) return true;
    // "why you fight here", "how i can see it": a question of somebody whose English is a second language.
    if (SUBJECT.has(next?.word ?? '') && !/^(?:verb|preposition)$/.test(before?.tag ?? ''))
      return (opens && (asked || /^(?:how|why|where)$/.test(token.word))) || (leads && token.word !== 'when');
    if (
      opens &&
      /^(?:who|what|which)$/.test(token.word) &&
      (next?.tag === 'verb' || next?.word === 'means' || (next?.tag === 'adverb' && second?.tag === 'verb'))
    )
      return true;
    return (
      opens && (asked || !next || (token.word === 'why' && next.tag !== 'mark')) && !(token.word === 'when' && !asked)
    );
  }
  if (AGREES.get(token.word)?.test(next?.word ?? '') === false && SUBJECT.has(next?.word ?? '')) return false;
  if (
    isAux(token.word) &&
    next &&
    (SUBJECT.has(next.word) || (next.word === 'not' && SUBJECT.has(second?.word ?? '')))
  ) {
    if (/^(?:so|neither|nor|as|than|which|what|who|whom|where|how|when|that|if)$/.test(before?.word ?? ''))
      return opens;
    if (before && token.word !== 'am' && (/^(?:pronoun|not|helper)$/.test(before.tag) || before.word === 'there'))
      return false;
    if (HAVE.has(token.word) && next.word === 'it' && !asked) return false;
    // "is that" may say what was said before it: "my worry is that we lose".
    if (/^(?:is|was)$/.test(token.word) && next.word === 'that' && !opens) return false;
    return !(DOING.has(token.word) && next.word === 'it' && !second);
  }
  if (!opens) return false;
  if (/^(?:does|did)$/.test(token.word) && next && /^(?:article|noun|name)$/.test(next.tag)) return true;
  // "is stubborn a bad thing", but not "is my third time" or "is thursday not friday", which leave out who it is.
  if (/^(?:is|are|was|were)$/.test(token.word) && next && !asked)
    return (
      (next.tag === 'article' ||
        /^(?:still|ours)$/.test(words.at(-1)?.word ?? '') ||
        words[spot + 2]?.word === 'still' ||
        words.slice(spot + 2).some(({ tag }) => tag === 'article')) &&
      !words.some(({ tag }) => tag === 'not') &&
      !/^(?:my|number)$/.test(next.word)
    );
  if (isAux(token.word) && !(token.word === 'do' || token.word === 'have' || token.word === 'had') && next)
    return (
      /^(?:article|noun|name|pronoun|number|preposition)$/.test(next.tag) &&
      (asked || !/^(?:been|being|might|will|did|does)$/.test(token.word)) &&
      token.word !== 'been' &&
      (asked || next.tag !== 'preposition')
    );
  if (token.word === 'do' && next?.tag === 'noun' && next.word.endsWith('s') && second?.tag === 'verb') return true;
  if (/^(?:do|have)$/.test(token.word) && next) return asked && next.tag !== 'mark';
  if (token.word === 'you' && next) {
    if (STATES.has(next.word)) return asked || !second || second.tag !== 'verb';
    if (/^(?:ever|got|done|been)$/.test(next.word))
      return asked || next.word === 'ever' || /^(?:any|one|a)$/.test(second?.word ?? '');
    return (
      asked ||
      (next.tag === 'verb' &&
        next.word === next.lemma &&
        /^(?:today|tonight|tomorrow|any|anything|or)$/.test(second?.word ?? ''))
    );
  }
  if (token.word === 'any') return ANY.test(next?.word ?? '');
  if (/^(?:want|wants)$/.test(token.word)) return asked || /^(?:me|to|another|some|a)$/.test(next?.word ?? '');
  return false;
}

const WANTS: ReadonlyMap<string, Wants> = new Map([
  ['who', 'who'],
  ['whom', 'who'],
  ['whose', 'who'],
  ['what', 'what'],
  ['which', 'which'],
  ['when', 'when'],
  ['where', 'where'],
  ['why', 'why'],
  ['how', 'how'],
]);
function wanted(words: readonly Token[], spot: number): Wants {
  const [word, next] = [words[spot]?.word ?? '', words[spot + 1]?.word ?? ''];
  if (word === 'how') {
    if (next === 'about') return /^(?:you|me|yourself|us)$/.test(words[spot + 2]?.word ?? '') ? 'what' : 'yes';
    if (next === 'many' || next === 'old') return 'how many';
    if (next === 'long' || (next === 'much' && words[spot + 2]?.word === 'longer')) return 'how long';
    if (next === 'much' || next === 'far') return 'how much';
    return next === 'come' ? 'why' : 'how';
  }
  if (word === 'what' && /^(?:time|day|date|hour|month)$/.test(next)) return 'when';
  return WANTS.get(word) ?? 'yes';
}

/** Words that stand in a question and say nothing of what it is about. */
const EMPTY = set(
  'say tell remind know think mean lol thing stuff guess ask reckon remember mention going go get let ' +
    'please kind sort lot bit way one again like just much many long actually ok right first',
);

function aboutOf(words: readonly Token[]): string[] {
  const found = words.filter(
    ({ tag, lemma }, spot) =>
      /^(?:noun|verb|adjective|name|number)$/.test(tag) &&
      lemma &&
      !EMPTY.has(lemma) &&
      !isAux(lemma) &&
      words.findIndex((other) => other.lemma === lemma) === spot,
  );
  const all = found.map(({ lemma }) => lemma);
  return all.length
    ? all
    : words.filter(({ lemma }) => /^(?:go|first|one|mean|know|think)$/.test(lemma)).map(({ lemma }) => lemma);
}

/** Whom a question is about: the one who does or is, or whose the thing asked after is. */
function ofWhom(words: readonly Token[]): Question['of'] {
  if (/^(?:what|how) about$/.test(`${words[0]?.word} ${words[1]?.word}`) && words[2]?.word === 'me') return 'you';
  const aux = words.findIndex(({ word }) => isAux(word));
  // "does it scale if i go in alone" is about it, "does it bother you" about the one it bothers.
  if (aux >= 0 && /^(?:it|this|that|there)$/.test(words[aux + 1]?.word ?? ''))
    return words.some(
      ({ lemma }, spot) =>
        /^(?:annoy|bother|bug|hurt|scare|help|upset|offend|get)$/.test(lemma) && words[spot + 1]?.word === 'you',
    )
      ? 'me'
      : 'other';
  for (const [spot, { word, tag }] of words.entries()) {
    if (word === 'me' && words.length > 2) continue;
    const mine = /^(?:my|our)$/.test(word);
    if (mine || word === 'your') {
      let to = spot + 1;
      while (words[to]?.tag === 'adjective') to++;
      const person = kindOf(words[to]?.word ?? '', words[to]?.lemma) === 'person';
      return word === 'your' ? 'me' : person ? 'other' : word === 'my' ? 'you' : 'us';
    }
    if (PLAYER.has(word)) return 'you';
    if (COMMANDER.has(word)) return 'me';
    if (BOTH.has(word) || word === 'let') return 'us';
    if (OTHERS.has(word) && !/^(?:it|its)$/.test(word)) return 'other';
    // "the name of my cat" is the player's.
    if (word === 'name' && words[spot + 1]?.word === 'of' && /^(?:my|our)$/.test(words[spot + 2]?.word ?? ''))
      return 'you';
    if (word === 'the' && words[spot + 1]?.word === 'name') continue;
    if (tag === 'name' || (spot > 0 && tag === 'article' && isAux(words[spot - 1]!.word))) return 'other';
  }
  return 'other';
}

/** What a question offers: "hot or smoky", "you or me", "push on or pull back". */
function optionsOf(words: readonly Token[]): string[] | undefined {
  const either = words.findLastIndex(({ word }) => word === 'or');
  if (either < 1 || either === words.length - 1) return undefined;
  const text = (some: readonly Token[]) =>
    said(some)
      .replace(/ (?:do you think|lol|though|then|first|tonight)$/, '')
      .trim();
  let right = words.slice(either + 1);
  const stop = right.findIndex(({ tag }, spot) => tag === 'mark' && spot > 0);
  if (stop > 0) right = right.slice(0, stop);
  while (right[0] && /^(?:just|maybe|even|should|else)$/.test(right[0].word)) right = right.slice(1);
  if (!right.length || /^(?:no|not|what|nah|something|whatever|so|nothing|anything)$/.test(right[0]!.word))
    return undefined;
  let left = words.slice(0, either);
  const comma = left.findLastIndex(({ tag }) => tag === 'mark');
  const marked = comma >= 0 && comma < left.length - 1;
  if (marked) left = left.slice(comma + 1);
  const whole = isAux(right[0]!.word) && SUBJECT.has(right[1]?.word ?? '');
  const acts = left.some(({ word }, spot) => isAux(word) && SUBJECT.has(left[spot + 1]?.word ?? '') && left[spot + 2]);
  const takes = /^(?:article|pronoun)$/.test(right[1]?.tag ?? '') && right[0]!.can.includes('v');
  const action = right[0]!.word === right[0]!.lemma && (right[0]!.tag === 'verb' || (acts && takes));
  if (/^(?:as|to|with|for|i|only)$/.test(right[0]!.word) && right.length > 1) right = right.slice(1);
  if (whole) {
    const start = left.findIndex(({ word }, spot) => isAux(word) && SUBJECT.has(left[spot + 1]?.word ?? ''));
    return [text(left.slice(start < 0 ? 1 : start + 2)), text(right.slice(2))].filter(Boolean);
  }
  if (action) {
    const verb = left.findIndex(({ tag, word }, spot) => tag === 'verb' && !/^(?:want|think)$/.test(word) && spot >= 0);
    return verb < 0 ? undefined : [text(left.slice(verb)), text(right)];
  }
  // Two things of one kind: as much of what stands before "or" as is one thing.
  let from = left.length - 1;
  const inner = (spot: number) => /^(?:noun|name|adjective|number)$/.test(left[spot]?.tag ?? '');
  if (!marked || left.length > 6) {
    while (from > 0 && inner(from) && inner(from - 1)) from--;
    if (from > 0 && (left[from - 1]!.tag === 'article' || /^(?:my|your|his|her|our|their)$/.test(left[from - 1]!.word)))
      from--;
  } else {
    const verb = left.findLastIndex(
      ({ tag, word }) =>
        tag === 'helper' || (tag === 'verb' && word !== 'ing') || SUBJECT.has(word) || tag === 'question',
    );
    from = Math.min(verb + 1, left.length - 1);
  }
  while (from < left.length - 1 && /^(?:that|this|it)$/.test(left[from]!.word) && BEING.has(left[from - 1]?.word ?? ''))
    from++;
  return left[from]!.tag === 'adverb' || left[from]!.tag === 'preposition'
    ? undefined
    : [text(left.slice(from)), text(right)];
}

const SAID = any(
  /\bdid (?:i|you|we) (?:just |already |really )?(?:say|tell|call|ask|mention|promise|agree|decide|want|name|put)\b/,
  /\b(?:have|had) (?:i|you|we) (?:just |already |really )?(?:said|told)\b/,
  /\b(?:i|you|we) (?:said|told|asked|called|mentioned|promised|agreed|decided|gave|named)\b/,
);
const BACK = any(
  /\b(?:remind me(?! to)|repeat|recap|were you (?:even )?listening|you (?:still )?remember)/,
  /\b(?:say (?:it|that|this) (?:back|again)|did you (?:hear|catch|get) (?:that|what|who|all|me)|got (?:that|all that))/,
  /\b(?:where (?:were|was) (?:we|i)\b(?! standing)|where did (?:we|i) (?:leave|stop)|what was i (?:saying|talking))/,
);
/** "what is my dog called", "what pet have i got": nobody knows but by what the player said. */
const THEIRS = any(
  /\b(?:is|was|are|were) (?:my|our) (?:[\w']+ ){0,3}(?:called|named|name)\b|\bname of (?:my|our)\b/,
  /\b(?:have|had) (?:i|we) got\b/,
);
/** "might do that later, that is the long one is it not", "you would not do that would you". */
const TAILS = any(
  /(?:is|was|are|were|do|does|did|can|will|would|have|has) not (?:it|he|she|they|i|you|we)$/,
  /^\S+ (?:would|will|do|did|are|have) you$| right$/,
);
/** Whether it asks for something said before. */
function recallsIn(words: readonly Token[], wants: Wants): boolean {
  const line = said(words);
  if (BACK.test(line)) return !/\byou(?: still)? remember (?:your|yours)\b/.test(line);
  if (
    SAID.test(line) &&
    !/\b(?:why|should|if) (?:did )?(?:i|you|we) (?:say|call|put|said|called)|have you (?:ever )?(?:told|called)/.test(
      line,
    )
  )
    return true;
  const again = /\bagain$/.test(line.replace(/ (?:lol|please|though|haha|sorry)$/, ''));
  if (again && wants !== 'yes' && !/\b(?:go|do|try|happen|play|start|fly|come|see)\b.*again$/.test(line)) return true;
  if (/\b(?:say|list|give me|tell me|explain)\b.*\bagain\b/.test(line)) return true;
  if (wants === 'yes' || wants === 'why') return false;
  if (THEIRS.test(line)) return true;
  // "what was i pretending to be", "how old was she": a fact of the player's own that is past.
  return (
    (/\b(?:was|were) (?:i|we)\b/.test(line) && !/\b(?:wrong|doing|supposed|missing)\b/.test(line)) ||
    /\bdid (?:i|we) (?:pick|choose|forget|name|promise|plan|agree)\b/.test(line)
  );
}

/** A command that asks for an answer as a question does: "remind me …", "say it back", "list it for me". */
const COMMANDS = any(
  /^(?:remind me(?! to)|tell me (?:what|who|which|where|when|how|why|the|about)|explain|(?:pick|name) one|repeat)\b/,
  /^(?:(?:quick )?recap|say (?:it|that) (?:back|again)|give me (?:the .*again|(?:a|another) (?:clue|hint)))\b/,
  /^(?:list (?:it|them)|guess (?:who|what))\b/,
);

export function findQuestions(words: readonly Token[]): Question[] {
  const found: Question[] = [];
  let from = 0;
  const ends = (spot: number) =>
    spot >= words.length || (words[spot]!.tag === 'mark' && /^[.?!,;:…]+$|^-$/.test(words[spot]!.word));
  for (let spot = 0; spot <= words.length; spot++) {
    if (!ends(spot)) continue;
    const chunk = words.slice(from, spot);
    // "who, me or you?" and "one or the other?": what is offered after a stop belongs to the question before it.
    const mark = words[spot]?.word ?? '';
    let close = spot;
    while (close < words.length && words[close]!.word === ',') {
      close++;
      while (!ends(close)) close++;
    }
    const asked = mark.includes('?');
    const offers =
      chunk.some(({ word }) => word === 'or') &&
      !chunk.some(({ tag }, i) => tag === 'helper' && SUBJECT.has(chunk[i + 1]?.word ?? ''));
    const last = found.at(-1);
    // "aurum or rusk, which one" is one question.
    if (last?.options && /^which(?: one)?$/.test(said(chunk))) {
      found[found.length - 1] = { ...last, wants: 'which' };
      from = spot + 1;
      continue;
    }
    // "gates or the machine, what do i fix first": what is offered may come before the question too.
    if (offers && mark === ',' && !asked) {
      const options = optionsOf(chunk);
      const next =
        options?.length === 2 ? inChunk(words.slice(spot + 1, close), words[close]?.word.includes('?') ?? false) : [];
      if (next.length === 1 && !next[0]!.options) {
        found.push({ ...next[0]!, options: options! });
        spot = close;
        from = close + 1;
        continue;
      }
    }
    if (offers && last && !last.options && words[from - 1]?.word === ',') {
      const options = optionsOf(chunk);
      if (options) found[found.length - 1] = { ...last, options };
      from = spot + 1;
      continue;
    }
    found.push(...inChunk(chunk, asked));
    from = spot + 1;
  }
  return found;
}

/** What a question may be led in with and is no part of it. */
const LEADS =
  /^(?:be honest|to be honest|not going to lie|for real|real talk|no offense|by the way|i mean|you know)(?= )/;

/** The questions between two stops. */
function inChunk(chunk: readonly Token[], asked: boolean): Question[] {
  const words = chunk.filter(({ word, tag }) => word && tag !== 'mark');
  if (!words.length) return [];
  let open = 0;
  while (
    open < words.length - 1 &&
    OPENERS.has(words[open]!.word) &&
    !(words[open]!.word === 'right' && asked && words.length === 1)
  )
    open++;
  for (let lead = LEADS.exec(said(words.slice(open))); lead && open < words.length - 3;) {
    open += lead[0].split(' ').length;
    lead = LEADS.exec(said(words.slice(open)));
  }
  const starts: number[] = [];
  const leads = /^(?:when|if|once|after|before)$/.test(words[open]!.word);
  for (let spot = open; spot < words.length; spot++) {
    if (!begins(words, spot, spot === open, leads && spot > open + 1, asked)) continue;
    const last = starts.at(-1);
    // "what is the plan": the "is" after its question word is the same question, as are two that "or" joins.
    const waits =
      last !== undefined &&
      words[last]!.tag === 'question' &&
      !words.slice(last + 1, spot).some(({ word }) => isAux(word));
    if (
      last !== undefined &&
      (spot - last < 3 || (waits && words[spot]!.tag !== 'question') || words[spot - 1]!.word === 'or')
    )
      continue;
    starts.push(spot);
  }
  const make = (from: number, to: number): Question => {
    const own = words.slice(from, to);
    const spot = own.findIndex(({ tag }) => tag === 'question');
    const sought = /^(?:remind|tell|guess|(?:do )?you (?:still )?remember|say|list|give)\b/.test(said(own));
    const wants =
      spot === 0 || (spot === 1 && own[0]!.tag === 'preposition') || (spot > 0 && sought) ? wanted(own, spot) : 'yes';
    const options = optionsOf(own);
    return {
      wants,
      about: aboutOf(own),
      of: ofWhom(own),
      ...(options?.length === 2 ? { options } : {}),
      recalls: recallsIn(own, wants),
    };
  };
  const line = said(words.slice(open));
  if (COMMANDS.test(line)) return [make(open, words.length)];
  if (/^(?:can|may|could) i ask(?: you)?(?: something)?$/.test(line) && !asked) return [];
  if (starts.length) return starts.map((from, nth) => make(from, starts[nth + 1] ?? words.length));
  const tail = said(words.slice(-3));
  if (
    TAILS.test(` ${tail}`) &&
    (asked || !/(?:^right|\b(?:all|is|be|the|not|are|just|turn|go|going|that|to|my|your) right)$/.test(tail)) &&
    words.length > 3
  )
    return [make(open, words.length)];
  // "run or stay", "more of them or just tougher ones": a choice with nobody in it is a question too.
  const bare = words.slice(open);
  if (
    !asked &&
    bare.length <= 20 &&
    bare.length > 2 &&
    bare.some(({ word }) => word === 'or') &&
    !bare.some(({ word }, i) => (SUBJECT.has(word) && word !== 'that') || (isAux(word) && i < 2))
  ) {
    const offered = optionsOf(bare);
    if (offered?.length === 2) return [{ ...make(open, words.length), options: offered }];
  }
  if (!asked)
    return words.length === 1 && /^(?:why|what|who|when|where|how|which)$/.test(words[0]!.word) ? [make(0, 1)] : [];
  if (words.length === 1 && !ASKING.has(words[0]!.word) && words[0]!.tag === 'shout') return [];
  return [make(Math.min(open, words.length - 1), words.length)];
}
