// What a well-read commander knows by heart: capitals, planets, animals, old riddles, what a word means, and which side
// they take in the debates nobody wins. A question is one of these only where hardly a word of it is left over, so that
// "the biggest planet Dorset holds" is not taken for a question about Jupiter.
import { roll } from '../commandTemper.ts';
import { look, nameOf, set } from './hearLexicon.ts';
import facts from './quizFacts.json' with { type: 'json' };
import { capital, type Line, numeral, type Solved } from './quizWords.ts';
import type { Moment } from './types.ts';

const STOP = set(
  'a an the is are was were be been am do does did done what which whats of in on at to for you we i me us it its ' +
    'that this there these those has have had s with by one 1 called call named as if can could ' +
    'would should get gets ' +
    'got his her my our your and or from so they their then know think tell say about take just ' +
    'than answer please your',
);
/** Words that may stand in a question and ask nothing more. */
const SOFT = set(
  'world earth ever time all exist exists english known human people real really today currently history man woman ' +
    'kind type solar system number old big sort place old normal average adult right still actually technically ' +
    'thing out make mean usually also part look kingdom like stay into happen',
);
const SAME: Readonly<Record<string, string>> = {
  ...{ largest: 'biggest', greatest: 'biggest', massive: 'big', nearest: 'closest', farthest: 'furthest' },
  ...{
    quickest: 'fastest',
    tiniest: 'smallest',
    highest: 'tallest',
    wrote: 'write',
    written: 'write',
    author: 'write',
  },
  ...{ writer: 'write', autumn: 'fall', grey: 'gray', hottest: 'hottest', bigger: 'bigger', soccer: 'soccer' },
  ...{
    discovered: 'discover',
    invented: 'invent',
    made: 'make',
    consist: 'make',
    consists: 'make',
    composed: 'compose',
  },
  ...{ painted: 'paint', built: 'build', sank: 'sink', sunk: 'sink', fell: 'fall', ended: 'end', began: 'start' },
  ...{ started: 'start', begin: 'start', happened: 'happen', died: 'die', dead: 'dead', lives: 'live', tea: 'tea' },
  ...{
    geese: 'geese',
    goose: 'goose',
    feathers: 'feather',
    wolves: 'wolf',
    teeth: 'teeth',
    feet: 'feet',
    rhinos: 'rhino',
  },
  ...{ hippos: 'hippo', octopuses: 'octopus', octopi: 'octopus', tshirt: 'tshirt', hotdog: 'hotdog', bricks: 'brick' },
  ...{ wars: 'war', walked: 'walk', landed: 'land', landing: 'landing', freezing: 'freezing', boiling: 'boiling' },
  ...{
    lying: 'lie',
    humans: 'human',
    bats: 'bat',
    temp: 'temperature',
    temps: 'temperature',
    pounds: 'pound',
    lbs: 'pound',
    kgs: 'kg',
    kilos: 'kilo',
    wwii: 'ww2',
    wwi: 'ww1',
    whose: 'who',
  },
};
/** Names of one thing that come in two words, or in several ways. */
const PAIRS: readonly (readonly [RegExp, string])[] = [
  [/\b(?:world war|ww) (?:one|1)\b/g, 'ww1'],
  [/\b(?:world war|ww) (?:two|2)\b/g, 'ww2'],
  [/^(?:what|which) (?:country|city|town|place|part of the world) (?:is|are|was) (.+) in$/g, 'where $1'],
  [/\bh 2 o\b/g, 'h2o'],
  [/\bco 2\b/g, 'co2'],
  [/\bwhen (?:you|u|i|we) (?:mix|combine|blend|add)\b|\bcombine\b|\bblend\b/g, 'mix'],
];
const sameAs = (word: string): string | undefined => (Object.hasOwn(SAME, word) ? SAME[word] : undefined);
const canonical = (word: string): string => {
  if (word.endsWith('est') || /^\d/.test(word)) return sameAs(word) ?? word;
  const plain = sameAs(word) ?? look(word)?.lemma ?? word.replace(/(?<=..[^s])s$/, '');
  return sameAs(plain) ?? plain;
};
const SOFTEST = new Set([...SOFT].flatMap((word) => [word, canonical(word)]));
const tokensOf = (text: string): string[] =>
  (text.match(/[a-z]+\d?\b|\d+(?:\.\d+)?/g) ?? []).filter((word) => !STOP.has(word)).map(canonical);

interface Entry {
  readonly tokens: readonly string[];
  readonly says: string;
  readonly why?: string;
  readonly move: string;
}
const entries = (list: Readonly<Record<string, string | readonly string[]>>, move: string): Entry[] =>
  Object.entries(list).flatMap(([keys, told]) => {
    const [says, why] = typeof told === 'string' ? [told] : told;
    return keys
      .split('|')
      .map((key) => ({ tokens: [...new Set(tokensOf(key))], says: says!, move, ...(why && { why }) }));
  });
const TRIVIA = Object.entries(facts.trivia).flatMap(([move, list]) => entries(list, move));
const DEBATES = entries(facts.debates, 'play.debate');
const RIDDLES = entries(facts.riddles, 'play.riddle_told');

/** One letter more, less or other. */
function isNear(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let spot = 0;
  while (spot < a.length && a[spot] === b[spot]) spot++;
  const [restA, restB] = [a.slice(spot), b.slice(spot)];
  return (
    restA.slice(1) === restB.slice(1) ||
    restA === restB.slice(1) ||
    restA.slice(1) === restB ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
}
/** The same word, or a typo of it that is no word itself. */
const isSoft = (word: string) => SOFTEST.has(word);
const isSame = (typed: string, known: string) =>
  typed === known || (typed.length > 4 && known.length > 4 && !look(typed) && isNear(typed, known));

/** The entry a question is, with the fewest words left over, none of which may be one that counts. */
function best(tokens: readonly string[], list: readonly Entry[]): Entry | undefined {
  let found: { entry: Entry; rest: number } | undefined;
  for (const entry of list) {
    if (!entry.tokens.length || !entry.tokens.every((known) => tokens.some((word) => isSame(word, known)))) continue;
    const over = tokens.filter((word) => !entry.tokens.some((known) => isSame(word, known)));
    if (!over.every(isSoft)) continue;
    const isBetter = !found || over.length < found.rest;
    if (isBetter || (over.length === found?.rest && entry.tokens.length > found.entry.tokens.length))
      found = { entry, rest: over.length };
  }
  return found?.entry;
}

const firstOf = (say: string) => (/^.*?[.?!](?= |$)/.exec(say)?.[0] ?? say).replace(/[.?!]$/, '');
const solved = ({ move, says, why }: Entry): Solved => ({
  move,
  says: [says],
  short: firstOf(says),
  ...(why && { work: why }),
});

const ASKING = new RegExp(
  String.raw`\b(?:what|which|who|whose|when|where|why|how)\b|^(?:is|are|was|were|do|does|did|can|` +
    String.raw`could|has|name|list|explain|describe|define|mix|mixing|would|will)\b`,
);
/** Words of somebody telling something, where a line asks nothing outright: "fastest land animal" does ask. */
const PERSONAL = new RegExp(
  String.raw`\b(?:i|you|we|he|she|they|my|your|our|his|her|me|us|is|are|was|were|am|this|that|` +
    String.raw`not|got|today|like|love|want|need)\b`,
);
const LONE = /^(?:what|who) (?:is|are|was|were|does|do)\b|^(?:explain|describe|define)\b|\b(?:mean|stand for)$/;

/** What everybody learned once. */
export function solveTrivia({ parts, text }: Line, asks: boolean): Solved | undefined {
  if (/\bjoke\b/.test(text)) return undefined;
  for (const part of parts) {
    if (!ASKING.test(part) && !asks && (parts.length > 1 || PERSONAL.test(part))) continue;
    const tokens = tokensOf(PAIRS.reduce((now, [from, to]) => now.replace(from, to), part));
    if (!tokens.length || tokens.length > 12) continue;
    const entry = best(tokens, TRIVIA);
    if (entry && (entry.tokens.length > 1 || LONE.test(part))) return solved(entry);
  }
  const whole = tokensOf(text);
  const entry = parts.length > 1 && whole.length < 12 && asks ? best(whole, TRIVIA) : undefined;
  return entry && entry.tokens.length > 2 ? solved(entry) : undefined;
}

/** A debate nobody wins, and the side they take. */
export function solveDebate({ parts }: Line, asks: boolean): Solved | undefined {
  for (const part of parts) {
    // Their own pet is somebody, and no side to take.
    if (/\bmy (?:dog|cat)\b/.test(part)) continue;
    const text = part.replace(
      /\b(?:settle (?:this|it)|honest(?:ly)?|debate|better|team|prefer|favorite|favourite|important|opinion)\b/g,
      (word) => (word === 'better' ? word : ' '),
    );
    if (!asks && !/^(?:is|are|does|do|should|which|would|how)\b|\bor\b/.test(text)) continue;
    const entry = best(tokensOf(text), DEBATES);
    if (entry && entry.tokens.length > 1) return solved(entry);
  }
  return undefined;
}

/** What ties a riddle together, and is no part of what it turns on. */
const LINKS = /^(?:not|but|no|never|without|only|then|when|while)$/;
/** How a short riddle turns: "runs but never walks", "the more it dries". */
const TURNS =
  /\b(?:but|never|not|no|without|more|always|yet|while|when)\b|^(?:how much dirt|(?:what|which) building|where|if)\b/;
/** An old riddle, told in whatever words: everything it turns on must be there, and not much else. */
export function solveRiddle({ text, raw }: Line, reads: Moment['reads']): Solved | undefined {
  const tokens = tokensOf(text.replace(/\bbackward\w*/g, ''));
  const told = /\briddle\b|\bwhat am i\b|\bwho am i\b/.test(text) || reads[0]?.move === 'play.riddle_told';
  if (tokens.length < 2 || tokens.length > 60 || (!told && !/\b(?:what|who|how|which|where|why)\b/.test(text)))
    return undefined;
  const fit = RIDDLES.filter((entry) => entry.tokens.every((known) => tokens.some((word) => isSame(word, known))));
  const entry = fit.toSorted((a, b) => b.tokens.length - a.tokens.length)[0];
  if (!entry) return undefined;
  const over = tokens.filter((word) => !entry.tokens.includes(word) && !isSoft(word) && !LINKS.test(word)).length;
  const size = entry.tokens.length;
  if (size === 2 && !told && !TURNS.test(text)) return undefined;
  // Two words are a riddle only in a short line that says it is one. Five of them are hard to say by chance.
  const allowed = size >= 5 ? 40 : size === 4 ? 12 : size === 3 ? (told ? 8 : 4) : told ? 4 : 1;
  if (over > allowed || (size < 4 && /\b(?:my|our|his|her)\b/.test(raw) && !told)) return undefined;
  return solved(entry);
}

const FIGURES = new RegExp(
  String.raw`^(?:what is |how (?:big|large) is )?(?:the )?(?:population|area|gdp|size) of (?:the ` +
    String.raw`)?[a-z ]+$|^how many people (?:live|are (?:there )?) (?:in|on) [a-z ]+$|^who was ` +
    String.raw`(?:the )?(?:(?!1st)\d+(?:st|nd|rd|th)) [a-z ]+ of [a-z ]+$|^who won the .*(?:cup|` +
    String.raw`final|league|oscar|medal|race)\b`,
);
/** Figures and names nobody carries about. The commander says so, and leaves room for a part that does know. */
export function solveUnknown({ parts }: Line): Solved | undefined {
  if (!parts.some((part) => FIGURES.test(part))) return undefined;
  const says = ["I don't carry that one around. I'd only be guessing.", "No idea. That one you'd have to look up."];
  return { move: 'quiz.trivia', says, short: 'no idea', sure: 0.6 };
}

/** What a word means. */
export function solveWord({ parts }: Line): Solved | undefined {
  for (const part of parts) {
    const found =
      new RegExp(
        String.raw`^(?:.* )?what (?:does|do) (?:the word |the term )?(?:it mean when something is |)([a-z ]+?) ` +
          String.raw`(?:even |actually )?mean(?:s)?(?: in english| exactly)?$`,
      ).exec(part) ??
      /^(?:what is the )?(?:meaning|definition) of (?:the word )?([a-z ]+)$/.exec(part) ??
      /^define ([a-z ]+)$/.exec(part) ??
      /^what (?:is|are) (?:a |an |the )?([a-z ]+)$/.exec(part);
    const word = found?.[1]?.replace(/^(?:a|an|the|being|to) /, '');
    const key = word && [word, word.replace(/s$/, '')].find((one) => Object.hasOwn(facts.words, one));
    if (!key) continue;
    const says = facts.words[key as keyof typeof facts.words];
    return { move: 'quiz.words', says: [says], short: firstOf(says) };
  }
  return undefined;
}

interface Country {
  readonly name: string;
  readonly capital: string;
  readonly continent: string;
  readonly language: string;
  readonly currency: string;
}
const fold = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z ]/g, (mark) => (mark === '-' ? ' ' : ''));
const COUNTRIES = new Map<string, Country>();
const PLACES = new Map<string, string>();
const CAPITALS = new Map<string, string>();
for (const row of facts.countries) {
  const [names, city, continent, language, currency] = row.split(';') as [string, string, string, string, string];
  const country = { name: names.split(',')[0]!, capital: city, continent, language, currency };
  for (const name of names.split(',')) {
    COUNTRIES.set(fold(name), country);
    COUNTRIES.set(fold(name).replace(/^the /, ''), country);
  }
  CAPITALS.set(fold(city.split(',')[0]!), country.name);
}
CAPITALS.delete('none on paper');
for (const row of facts.cities) {
  const [names, country] = row.split(';') as [string, string];
  for (const name of names.split(',')) PLACES.set(fold(name), country);
}
const STATES = new Map(
  facts.states.flatMap((row) =>
    row
      .split(';')[0]!
      .split(',')
      .map((name) => [fold(name), row.split(';')] as const),
  ),
);

/** A name in one of these lists, typed right or one letter off where that leaves no doubt. */
function findName<Value>(typed: string, list: ReadonlyMap<string, Value>): Value | undefined {
  const name = typed.replace(/^the /, '').trim();
  const exact = list.get(name) ?? list.get(`the ${name}`);
  if (exact || name.length < 5) return exact;
  const near = new Set(
    [...list].filter(([known]) => known.length > 4 && isNear(name, known)).map(([, value]) => value),
  );
  return near.size === 1 ? [...near][0] : undefined;
}

const capitalSaid = (place: string): Solved | undefined => {
  const move = 'quiz.capital';
  const say = (short: string, says: readonly string[]) => ({ move, short, says });
  const split = findName(place, new Map(Object.entries(facts.split)));
  if (split) return say(split.replace(/\.$/, ''), [split]);
  if (facts.quarrels.includes(place))
    return say('I am sitting that one out', ["That one starts arguments. I'll sit it out."]);
  const country = COUNTRIES.get(place) ?? (STATES.get(place) ? undefined : findName(place, COUNTRIES));
  if (country) {
    const note = facts.capitalNotes[country.name as keyof typeof facts.capitalNotes] as string | undefined;
    const city = country.capital;
    return say(
      firstOf(note ?? city),
      note ? [note] : [`${capital(city)}.`, `That would be ${city}.`, `${capital(city)}, last I looked.`],
    );
  }
  const state = findName(place, STATES);
  if (state) return say(state[1]!, [`${state[1]!}.`, `That would be ${state[1]!}.`]);
  return undefined;
};

/** Countries that stand in Europe and in Asia, or that people put in either. */
const BETWEEN = /^(?:Turkey|Russia|Georgia|Azerbaijan|Armenia|Cyprus|Kazakhstan)$/;
/** Capitals, where a place is, and what they speak and pay with there. */
export function solvePlace({ parts }: Line): Solved | undefined {
  for (const given of parts) {
    const part = given.replace(/^(?:the )?(capital (?:of|for) .+?)(?: is(?: what)?| not [a-z]+)$/, '$1');
    const check =
      /^(?:is|isnt|was) (?:it )?([a-z .]+?) (?:the |not the )?capital(?: city)? (?:of|in) ([a-z ]+)$/.exec(part) ??
      /^([a-z ]+) is the capital(?: city)? of ([a-z ]+?)(?: right| correct| yes| no| isnt it)$/.exec(part);
    const asked = check
      ? undefined
      : (/\bcapital(?: city)?(?: of| in| for| is)? (?:the (?:country|state) (?:of )?)?([a-z ]+)$/.exec(part)?.[1] ??
        /^(?:what is )?([a-z ]+?)s? capital(?: city)?$/.exec(part)?.[1]);
    if (check && !/^(?:what|which)/.test(check[1]!)) {
      const real = capitalSaid(check[2]!);
      if (!real) continue;
      const right = fold(real.says[0]!).split(/ not /)[0]!.includes(fold(check[1]!));
      return { ...real, says: right ? [`Yes. ${real.short}.`] : [`No. ${capital(real.short)}.`] };
    }
    const turned =
      /^([a-z ]+?) is the capital(?: city)? of (?:what|which)(?: country)?$/.exec(part) ??
      /^(?:what|which) country (?:has|is) ([a-z ]+?) (?:as (?:it is |its |the |a )?capital|the capital of)$/.exec(
        part,
      ) ??
      /^(?:what|which) country(?: is)? capital is ([a-z ]+)$/.exec(part);
    if (turned) {
      const country = findName(turned[1]!, CAPITALS);
      if (country) return { move: 'quiz.country', says: [`${capital(country)}.`], short: capital(country) };
    }
    if (asked && !/^(?:what|which|it|that|this|letters?|gains?|one|city|cities|punishment)$/.test(asked)) {
      const found = capitalSaid(asked.replace(/ (?:again|called|now|these days|right now)$/, ''));
      if (found) return found;
      if (
        /^(?:(?:what|which|name) (?:is |city is )?)?(?:the )?capital(?: city)? of/.test(part) &&
        asked.split(' ').length < 4
      )
        return {
          move: 'quiz.capital',
          says: ["I don't have that one. I'd only be guessing."],
          short: 'no idea',
          sure: 0.6,
        };
    }
    const where = new RegExp(
      String.raw`^(?:where is|where in the world is|what (?:country|continent) is|which (?:country|` +
        String.raw`continent) is|where are|what part of the world is) ([a-z ]+?)(?: in| located| at| ` +
        String.raw`on a map| on the map)*$`,
    ).exec(part);
    if (where) {
      const [place, lone] = [where[1]!, part.startsWith('where')];
      if (lone && nameOf(place) !== undefined) continue;
      const country = COUNTRIES.get(place) ?? findName(place, COUNTRIES);
      if (country && !/\bcountry\b/.test(part)) {
        const say = BETWEEN.test(country.name) ? 'Between Europe and Asia' : country.continent;
        return { move: 'quiz.country', says: [`${say}.`], short: say };
      }
      const home = PLACES.get(place) ?? CAPITALS.get(place);
      if (home && home !== country?.name)
        return { move: 'quiz.country', says: [`${capital(home)}.`], short: capital(home) };
    }
    const inside = /^is ([a-z ]+?) in (europe|asia|africa|(?:north |south )?america|oceania)$/.exec(part);
    const home = inside && findName(inside[1]!, COUNTRIES);
    if (home) {
      const both = BETWEEN.test(home.name);
      if (both) return { move: 'quiz.country', says: ['Partly. It depends where you draw the line.'], short: 'partly' };
      const yes = home.continent.toLowerCase().endsWith(inside[2]!);
      return { move: 'quiz.country', says: [yes ? 'Yes.' : `No. ${home.continent}.`], short: home.continent };
    }
    const spoken =
      new RegExp(
        String.raw`^(?:what|which) (?:is the )?(?:official |main |national )?(?:language|languages|` +
          String.raw`tongue)(?:s)? (?:do |does |is |are )?(?:they |people )?(?:speak |spoken |used ` +
          String.raw`)?(?:in|of) ([a-z ]+)$`,
      ).exec(part) ?? /^what do (?:they|people) speak in ([a-z ]+)$/.exec(part);
    const tongue = spoken && findName(spoken[1]!, COUNTRIES);
    if (tongue)
      return { move: 'quiz.country', says: [`${capital(tongue.language)}.`], short: capital(tongue.language) };
    const paid = new RegExp(
      String.raw`^(?:(?:what|which) (?:is the )?)?(?:kind of )?(?:currency|money)(?: called)?(?: do| does|` +
        String.raw` is)?(?: they| ` +
        String.raw`people)?(?: use| have| used| pay with)? ?(?:in|of|does|has)? ([a-z ]+?)(?: use| ` +
        String.raw`have| used)?$`,
    ).exec(part);
    const purse = paid && findName(paid[1]!, COUNTRIES);
    if (purse) return { move: 'quiz.country', says: [`${capital(purse.currency)}.`], short: capital(purse.currency) };
  }
  return undefined;
}

const ELEMENTS = facts.elements.map((row, spot) => {
  const [name, symbol] = row.split(' ') as [string, string];
  return { name, symbol, number: spot + 1 };
});

/** The elements: their signs, their numbers, and which is which. */
export function solveElement({ parts }: Line): Solved | undefined {
  const named = (word: string) =>
    ELEMENTS.find(
      ({ name }) =>
        name.toLowerCase() ===
        word.replace('aluminium', 'aluminum').replace('sulphur', 'sulfur').replace('caesium', 'cesium'),
    );
  const told = (short: string): Solved => ({ move: 'quiz.science', says: [`${short}.`], short });
  for (const part of parts) {
    const sign =
      /\b(?:symbol|sign|abbreviation) (?:for|of) ([a-z]+)(?: on the periodic table| in chemistry)?$/.exec(part) ??
      /^what is (?:the )?(?:chemical |element )?(?:symbol|sign) ([a-z]+)$/.exec(part);
    const one = sign && named(sign[1]!);
    if (one) return told(one.symbol);
    const atomic = /\batomic number (?:of|for) ([a-z]+)$/.exec(part);
    const counted = atomic && named(atomic[1]!);
    if (counted) return { ...told(capital(numeral(counted.number))), value: counted.number };
    const which = /\b(?:atomic number|element(?: number)?)(?: is)? (\d+)$/.exec(part);
    const spot = which && ELEMENTS[+which[1]! - 1];
    if (spot) return told(spot.name);
    const letters =
      new RegExp(
        String.raw`^(?:what|which) (?:chemical )?element (?:is|has the symbol|has symbol|is the symbol|` +
          String.raw`does) ([a-z]{1,2})(?: stand for)?$`,
      ).exec(part) ??
      /^(?:what|which) element(?: is)? ([a-z]{1,2})$/.exec(part) ??
      /^what does ([a-z]{1,2}) stand for (?:in chemistry|on the periodic table)$/.exec(part);
    const step = letters && ELEMENTS.find(({ symbol }) => symbol.toLowerCase() === letters[1]);
    if (step) return told(step.name);
  }
  return undefined;
}

const QUIZ_ME = new RegExp(
  String.raw`\bquiz me\b(?! (?:on|about) (?:my|your))|\btrivia me\b|\b(?:(?:ask|give|hit|i want|` +
    String.raw`have)(?: me)?|try me with|make me) ` +
    String.raw`(?:with )?(?:a |an |another |some |one |1 )?(?:random |hard |easy |good |little )?(?:trivia|` +
    String.raw`quiz|general knowledge) (?:questions?|one|1)?\b|^(?:another|one more|1 more|next) (?:trivia|` +
    String.raw`quiz) question\b|\bask me (?:some )?trivia\b|\btest ` +
    String.raw`my (?:general )?knowledge\b|\btrivia (?:time|night)\b|\btest me on\b|\b(?:lets|let us|wanna|want ` +
    String.raw`to|can we) (?:do|play) (?:some |a )?(?:trivia|quiz)\b`,
);
const MORE =
  /^(?:(?:ok|and|now) )?(?:another(?: one| question| 1)?|one more|next(?: one| question)?|again|more|go on|1 more)$/;
const PASS = /\b(?:idk|do not know|no idea|no clue|dunno|pass|give up|tell me|what is it|not sure|you tell me)\b/;
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9 ]/g, '');

/** The commander asks, and says whether they had it right. */
export function solveAsked(line: Line, { past, ask }: Moment): Solved | undefined {
  const move = 'quiz.ask_me';
  const mine = past.filter(({ by }) => by === 'me');
  const asked = (text: string) => facts.asks.find(([question]) => plain(text).includes(plain(question as string)));
  const last = mine.at(-1);
  const open = last?.mark?.move === move ? asked(last.text) : undefined;
  if (QUIZ_ME.test(line.text) || (last?.mark?.move === move && !open && MORE.test(line.text.replace(/[ ?!.]+$/, '')))) {
    const fresh = facts.asks.filter(
      ([question]) => !mine.some(({ text }) => plain(text).includes(plain(question as string))),
    );
    const [question] = fresh[roll(ask.seed) % Math.max(1, fresh.length)] ?? [];
    return question ? { move, says: [question as string], short: question as string } : undefined;
  }
  if (!open) return undefined;
  const [, answer, accepted] = open as [string, string, string[]];
  const text = ` ${plain(line.text)} `;
  if (
    accepted.some(
      (one) =>
        text.includes(` ${one} `) ||
        (one.length > 4 &&
          plain(line.text)
            .split(' ')
            .some((word) => isNear(word, one))),
    )
  )
    return { move, says: [`Right. ${capital(answer)}.`, `${capital(answer)} it is. One to you.`], short: answer };
  if (PASS.test(text))
    return { move, says: [`${capital(answer)}. Now you'll never forget it.`, `It was ${answer}.`], short: answer };
  if (line.text.split(' ').length > 6 || line.asks) return undefined;
  return { move, says: [`No, ${answer}.`, `Not this time. It's ${answer}.`], short: answer };
}
