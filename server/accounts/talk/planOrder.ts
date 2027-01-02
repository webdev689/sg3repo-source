// Who goes first and who goes last, and what is done before what. Both are lists that a line sets whole ("Nils first,
// then me, then you") or changes in one place ("Nils drops to the back").
import { isRule, withoutIdle } from './planIfs.ts';
import type { Plan } from './planState.ts';
import {
  bare,
  BOTH,
  type Cast,
  core,
  MINE,
  piecesIn,
  PLAYER,
  type Sentence,
  shared,
  turn,
  type Who,
  whoStarts,
} from './planWords.ts';
import { raw, pattern } from './planRe.ts';

const GOES = raw`(?:(?:go|goes|going|come|comes|is|are|am|be|in|through|out|up|step|steps|walk|walks|head
  |heads|move|moves|stay|stays|drop|drops|fall|falls|get|gets|stand|want|like|to|will|shall|can|should|now
  |just|then|right|straight) )*`;
const FIRST = pattern`^${GOES}(?:first|in front|up front|front|the front|at the front|in the front)\b|^(?:will |can 
  |should )*(?:leads?|leading|(?:take|takes|on|have|has) (?:point|the lead)|starts?$|begins?$)(?: 
  |$)`;
const LAST = pattern`^${GOES}(?:last|(?:at |in )?the (?:very )?(?:back|rear|end)|at the back)\b|^(?:will |can 
  |should )*brings? up the rear|^(?:will |can |should )*takes? the rear\b|^(?:will |can 
  |should )*follows?$`;
const MIDDLE = pattern`^${GOES}(?:in )?the middle\b|^${GOES}in between\b`;
const NTH = pattern`^${GOES}(second|third|fourth)\b`;
const BESIDE = pattern`^${GOES}(?:directly |right |just )?(behind|after|in front of|ahead of|before) (.+)$`;
const OUT = pattern`^(?:is |are |am )?(?:out(?: of it)?$|not coming|not here
    |can not (?:come|make it|join)|stays? (?:home|behind)|stays? on the ship
    |dropped out|had to (?:leave|go)|has to go|gone$|left(?: us)?$|not with us)`;

interface Place {
  readonly who: Who;
  readonly at:
    'first' | 'last' | 'middle' | 'next' | 'out' | number | { readonly side: 'behind' | 'before'; readonly of: Who };
}

/** Where somebody is put in the line. */
export function placeIn(rest: string, speaker: Sentence['by'], cast: Cast): Place['at'] | undefined {
  const beside = BESIDE.exec(rest);
  const whose = beside && whoStarts(beside[2]!, speaker, cast)?.who;
  if (whose) return { side: /^(?:behind|after)$/.test(beside[1]!) ? 'behind' : 'before', of: whose };
  const nth = NTH.exec(rest);
  if (nth) return ['second', 'third', 'fourth'].indexOf(nth[1]!) + 1;
  if (OUT.test(rest)) return 'out';
  return FIRST.test(rest) ? 'first' : LAST.test(rest) ? 'last' : MIDDLE.test(rest) ? 'middle' : undefined;
}

const PUT = pattern`^(?:i (?:will |would |am going to |want to |wanted to )?)?(?:put|stick|want|have|send|leave
  |need|place
    |keep|let) `;

/** The places a sentence gives, in its own order. */
function placesIn(text: string, speaker: Sentence['by'], cast: Cast): { places: Place[]; listed: boolean } {
  const places: Place[] = [];
  let listed = false;
  const pieces = piecesIn(text);
  pieces.forEach(({ text: piece, then }, index) => {
    const own = bare(piece).replace(PUT, '');
    const order =
      speaker === 'you' && /^(?:walk|go|get|stay|step|move|drop|fall|stand) /.test(own) && placeIn(own, speaker, cast);
    const found = whoStarts(own, speaker, cast) ?? (order && { who: MINE, rest: own });
    if (!found) return;
    if (found.who === BOTH) {
      // "Everyone behind me" puts me in front.
      const place = placeIn(found.rest, speaker, cast);
      if (typeof place === 'object' && place.side === 'behind') places.push({ who: place.of, at: 'first' });
      return;
    }
    const rest = found.rest.replace(/^(?:then|and|also|both|will|can|should|goes|go) (?=\S)/, '').trim();
    const spot = placeIn(found.rest, speaker, cast) ?? placeIn(rest, speaker, cast);
    const alone = !rest || rest === 'next';
    if (spot !== undefined) places.push({ who: found.who, at: spot });
    else if (alone && (then || places.length || pieces.length > 1)) places.push({ who: found.who, at: 'next' });
    if (alone && (then || index > 0)) listed = true;
  });
  // A name on its own is a place only among others.
  if (places.length === 1 && places[0]!.at === 'next') return { places: [], listed: false };
  const marks = places.filter(({ at }) => at !== 'next').length;
  return { places, listed: places.length > 1 && (listed || marks > 1 || places.length > 2) };
}

function put(order: Who[], { who, at }: Place): Who[] {
  const others = order.filter((one) => one !== who);
  if (at === 'out') return others;
  if (at === 'first') return [who, ...others];
  if (at === 'last' || at === 'next') return [...others, who];
  if (at === 'middle') return others.toSpliced(Math.ceil(others.length / 2), 0, who);
  if (typeof at === 'number') return others.toSpliced(at, 0, who);
  const beside = others.indexOf(at.of);
  if (beside < 0) return at.side === 'behind' ? [at.of, who, ...others] : [who, at.of, ...others];
  return others.toSpliced(at.side === 'behind' ? beside + 1 : beside, 0, who);
}

export function changeOrder(plan: Plan, { text, by }: Sentence, cast: Cast): boolean {
  const { places, listed } = placesIn(text, by, cast);
  if (!places.length) return false;
  const whole =
    listed &&
    places.some(({ at }) => at === 'first' || at === 'next') &&
    places.length >= Math.max(2, plan.order.length);
  const was = plan.order.join();
  let order = whole ? [] : plan.order;
  // Whoever is last stays last while the others are put before them.
  const last = whole ? places.filter(({ at }) => at === 'last') : [];
  for (const place of [...places.filter((one) => !last.includes(one)), ...last]) order = put(order, place);
  const [only] = places;
  if (only!.at === 'out' && !plan.order.includes(only!.who)) return false;
  if (!plan.order.length && order.length === 1 && (only!.at === 'middle' || only!.at === 'out')) return false;
  // With nobody else along, whoever is not named has the other place.
  const two =
    order.every((who) => who === PLAYER || who === MINE) &&
    !Object.keys(plan.jobs).some((who) => cast.names.has(who.toLowerCase()));
  if (order.length === 1 && two)
    order = put(order, { who: order[0] === MINE ? PLAYER : MINE, at: only!.at === 'last' ? 'first' : 'last' });
  plan.order = order;
  return order.join() !== was || places.length > 0;
}

const MARKED = pattern`^(.+?)(?: (?:goes|go|comes?|is))?(?: for)? (?<!\b(?:the|a|at|this|my|your|his|her|last
  |first|every|each|per
    |split) )(first|last|second|third|next|after(?:wards| that)?|later)(?: (?:while|because|this time|now|then
    |ok|actually|instead|obviously|please)\b.*)?$`;
const OPENED = pattern`^(?:we (?:will |can |should )?)?(first|start(?:ing)? with|begin with|start on|starting on
  |then|next(?=,| we
    | the| do)|after that|last)\b(?! (?:time|night|week|year|month|one|mission|day)\b),? (.+)$`;
const WEAK_DO = /^(?:do|hit|deal with|start with|begin with|take on|go for|go to|tackle|we do|knock out) (?=\S+)/;
const thing = (text: string) =>
  bare(text)
    .replace(/^(?:we|let us|i say we|we will|we should|we can|we go|we go for) (?=\S)/, '')
    .replace(WEAK_DO, '')
    .replace(/ (?:can wait|comes? later|is for later|later)$/, '')
    .replace(/ (?:now|ok|okay|though|then|actually|obviously|please|while we .+|because .+)$/, '')
    .trim();

interface Step {
  readonly what: string;
  readonly at: 'first' | 'last' | 'next' | 'second';
}

/** The steps a sentence names, in order, if it is about the order of things and not of people. */
function stepsIn(text: string, speaker: Sentence['by'], cast: Cast): Step[] {
  const own = bare(text)
    .replace(/,? (?:and )?not (?:before|after)$/, '')
    .replace(/^(?:that is |it is |this is )?(?:wrong|not right|the wrong way),? /, '');
  const beside =
    pattern`^(.+?),? (before|after) (?!that\b|this\b|it\b|they\b|he\b|she\b|him\b|her\b|the mission|we touch|we\b|i\b
      |you\b|work|dinner|tomorrow|tonight|noon|midnight|everyone|everybody|\w+day\b|\d)(.+)$`.exec(own);
  if (
    beside &&
    !/\blook$|^(?:can|do|does|is|are|will|did|should)\b/.test(beside[1]!) &&
    !/\b(?:has|have|is|are|was)\b/.test(beside[3]!) &&
    !/[,]| and then | then /.test(own) &&
    !whoStarts(bare(beside[1]!), speaker, cast)
  ) {
    const [one, other] = [beside[1]!, beside[3]!].map((part) =>
      turn(thing(part), speaker, cast).replace(/^(?:the|a) /, ''),
    ) as [string, string];
    return (beside[2] === 'before' ? [one, other] : [other, one]).map((what, place) => ({
      what,
      at: place ? 'second' : 'first',
    }));
  }
  const found: Step[] = [];
  let marks = 0;
  const pieces = piecesIn(text).filter((piece) => !isRule(piece.text));
  for (const [index, { text: piece, then }] of pieces.entries()) {
    // "I want the cell last" is about the cell.
    const own = bare(piece).replace(
      pattern`^(?:we (?:will |can |should )?|i (?:would like|want|say|need) (?:to do )?(?!you\b|to\b)|(?:put
        |leave|save) )`,
      '',
    );
    if (/^(?:what|who|which|where|why|how|can|could|will|would|do|does|is|are)\b/.test(own)) return [];
    if (whoStarts(own, speaker, cast)) {
      if (marks) break;
      return [];
    }
    const opened = OPENED.exec(own);
    const marked = MARKED.exec(opened ? opened[2]! : own);
    const word = marked?.[2] ?? opened?.[1] ?? (/ can wait$/.test(own) ? 'later' : '');
    const spot = /^(?:first|start|begin)/.test(word)
      ? 'first'
      : word === 'last'
        ? 'last'
        : word === 'second'
          ? 'second'
          : 'next';
    const what = thing(marked?.[1] ?? opened?.[2] ?? own);
    if (!what || what.split(' ').length > 9 || /\b(?:which|let us|any)\b/.test(what)) continue;
    const joins = then || pieces[index + 1]?.then;
    if (!word && !joins && !found.length) continue;
    if (word || then) marks++;
    found.push({ what: turn(what, speaker, cast).replace(/^(?:the|a) /, ''), at: spot });
  }
  return marks ? found : [];
}

/** The same thing named twice: "the fat one" and "fat one first". */
const isSame = (one: string, other: string) =>
  shared(one, other) >= Math.min(core(one).length, core(other).length) && core(one).length > 0;

export function changeSteps(plan: Plan, sentence: Sentence, cast: Cast): boolean {
  const steps = stepsIn(withoutIdle(sentence.text), sentence.by, cast);
  if (!steps.length || (steps.length === 1 && steps[0]!.at === 'last' && !plan.steps.length && !plan.choice))
    return false;
  const known = (what: string) => plan.steps.find((one) => isSame(one, what) || shared(one, what) > 0);
  if (steps.length > 1 && !(steps.length < plan.steps.length && steps.every(({ what }) => known(what)))) {
    const last = steps.filter(({ at }) => at === 'last');
    plan.steps = [
      ...steps.filter(({ at }) => at === 'first'),
      ...steps.filter(({ at }) => at === 'next' || at === 'second'),
      ...last,
    ].map(({ what }) => what);
    return true;
  }
  for (const { what, at } of steps) {
    const has = known(what);
    // The last of some things they only listed has the others before it.
    const listed =
      plan.choice && plan.choice.options.length > 2 ? plan.choice.options.filter((one) => !shared(one, what)) : [];
    if (!plan.steps.length && listed.length > 1) {
      plan.steps = at === 'first' ? [what, ...listed] : [...listed, what];
      continue;
    }
    const other = plan.choice?.options.find((one) => !shared(one, what));
    if (!plan.steps.length && at === 'first' && plan.choice?.options.some((one) => shared(one, what)) && other)
      plan.steps = [what, other];
    else if (!plan.steps.length && at !== 'first' && plan.pick) plan.steps = [plan.pick, what];
    else {
      // Turned round just now, the first thing may only have got another name.
      if (!has && at === 'first' && plan.turned && plan.steps.length === 2) plan.steps = [what, plan.steps[1]!];
      else {
        const others = plan.steps.filter((one) => one !== has);
        plan.steps =
          at === 'first'
            ? [has ?? what, ...others]
            : at === 'second'
              ? others.toSpliced(1, 0, has ?? what)
              : [...others, has ?? what];
      }
    }
  }
  return true;
}
