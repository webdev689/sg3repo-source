// Who does what: "i go in loud, you stay up high and cover me". A job belongs to one of them, so giving it to another
// takes it from whoever had it, and whoever loses their only job takes over the other's.
import { isRule } from './planIfs.ts';
import { placeIn } from './planOrder.ts';
import type { Plan } from './planState.ts';
import {
  actOf,
  bare,
  BOTH,
  type Cast,
  core,
  MINE,
  PLAYER,
  type Sentence,
  shared,
  turn,
  type Who,
  whoStarts,
} from './planWords.ts';
import { piecesIn } from './planWords.ts';
import { pattern } from './planRe.ts';

const AUX = pattern`^(?:will|can|could|should|would|shall|must|am|is|are|be|to|going to|have to|need to|want to
  |got to|get to
    |better|rather|just|also|always|still|then|now|only|actually|please|instead|maybe|probably|both|too|like to
    |trying to|try to|even|might|may|does) (?=\S)`;
const SPOT = pattern`\b(?:left|right|center|middle|front|back|rear|top|bottom|upper|lower|outer|inner|north|south
  |east|west
    |gates?|doors?|roof|breaker|core|stairs|wall|road|window|ring|pad|relay|machine|nests?|turret|gun|wheel|cell
    |log|console|transmitter|bridge|hall|ladder|engine|trucks?|crowds?|shoulders|legs|medic|scout|gunner|driver
    |lead|bait|point|lookout|sides?|flank|flanks|entrance|exit|corridor|lights?|tunnel|ridge|hill|tower|boxes
    |ammo|medpatch(?:es)?|patches|kits?)\b`;
const LITTLE =
  /^(?:hardly|no|few|little|low|only|left|nothing|lost|a (?:couple|few|feeling|point|question|minute|bit))\b/;
const HOLDS = /^(?:got|has|have|had got|with|bringing|bring|brings|packing|running) (.+)$/;
const STANDS_ON = /^(?:on|at|in|by|near|up|over|under|inside|outside|behind|beside|next to|with|to the|down|around) /;
const NOT_ONE =
  /^(?:sure|ok|okay|ready|there|serious|kidding|mad|good|wrong|in|up|down|right|here|alive|alright|around)$/;
const TAIL = pattern`(?: (?:then|ok|okay|yeah|(?<!\b(?:the|take|takes|go|goes|on|stay|cover|hold|guard|my|your
  |watch|get|do|have
    |me|you|i) )right|though|too|instead|actually|now|please|this time|next time|again|alright|as well|got it
    |obviously|for now|myself|yourself|anymore|the whole time|lol|coming|today|tonight|maybe|if you (?:want
    |like)|, please))+$`;
const FRESH = /\binstead\b|\bactually\b|\bon second thought\b|\bno longer\b|\bchange(?:d)?\b/;
const OPPOSITES = [
  'left right center',
  'front back rear middle behind',
  'top bottom',
  'high low',
  'loud quiet quietly',
  'inside outside',
  'open shut close',
  'north south east west',
  'upper lower',
  'outer inner',
].map((row) => row.split(' '));
const WIDE = new Set('do take have hold be stay go sit stand get work cover guard watch handle man'.split(' '));

/** What somebody is to do, in plain words, if the piece says so. */
function jobOf(rest: string, context: boolean, sentence: Sentence): string | undefined {
  // What somebody always does, or does better, is no order.
  if (
    pattern`^(?:always|usually|often|normally|never)\b|\b(?:better|worse|faster|stronger|good|bad) (?:at|than)\b
      |\b(?:what|where)(?: exactly| now)?$`.test(rest)
  )
    return undefined;
  let body = rest;
  for (let cut = AUX.exec(body); cut; cut = AUX.exec(body)) body = body.slice(cut[0].length);
  body = body
    .replace(/ so (?:i|he|she|we|they|you|that|it) .*$/, '')
    .replace(TAIL, '')
    .replace(/^(?:the|a) (?=left|right|center|middle)/, '');
  if (!body || NOT_ONE.test(body)) return /^(?:left|right|center)$/.test(body) && context ? `take ${body}` : undefined;
  const gear = sentence.entities.some(({ kind }) => kind === 'gear' || kind === 'vehicle');
  if (/ (?:was|were|is|are) /.test(body.replace(/\b(?:when|while|until|what|who|where|that|if)\b.*/, '')))
    return undefined;
  const holds = HOLDS.exec(body);
  if (holds && (LITTLE.test(holds[1]!) || /^(?:have|got|has) (?:better |more |the best )?armor\b/.test(body)))
    return undefined;
  if (holds && /^br/.test(body)) return `bring ${holds[1]}`;
  if (holds) return gear ? `bring ${holds[1]}` : SPOT.test(holds[1]!) && context ? `take ${holds[1]}` : undefined;
  const [first = '', ...more] = body.split(' ');
  const act = actOf(first);
  if (act) {
    // "you have a minute" and "you come here often" are no jobs.
    if (
      !more.length &&
      pattern`^(?:go|be|do|have|get|give|put|count|mind|look|walk|come|head|call|start|finish|place|sweep|tell
        |heal up|meet|find|argue|land)$`.test(act)
    )
      return undefined;
    if (
      IDIOM.test(body) ||
      sentence.entities.some(
        ({ kind, text }) => /^(?:day|date|time)$/.test(kind) && body.endsWith(text.toLowerCase()) && more.length < 3,
      )
    )
      return undefined;
    if (/^(?:come|go) (?:along|with (?:me|us|you)|too)\b/.test(body)) return undefined;
    return [act, ...more].join(' ');
  }
  if (STANDS_ON.test(body)) return SPOT.test(body) || context ? body : undefined;
  if (
    !SPOT.test(body) ||
    body.split(' ').length > 4 ||
    /\b(?:is|are|was|were|not|said|did|woke|ran|went|got|keeps?|\w{3,}ed)\b/.test(body)
  )
    return undefined;
  return /^(?:medic|scout|gunner|driver|lookout|bait|lead|point)$/.test(body)
    ? `be ${body}`
    : `take ${/^(?:left|right|center|the|my|your|both|all) ?/.test(body) ? body : `the ${body}`}`;
}

const verb = (job: string) => job.split(' ')[0]!;
/** Two ways to say one task: the same things, and no two different ways to go about them. */
function isSame(one: string, other: string): boolean {
  const [a, b] = [core(one), core(other)];
  const both = shared(one, other);
  if (!both || clash(one, other)) return false;
  const own = actOf(verb(one)) && !WIDE.has(verb(one)) && actOf(verb(other)) && !WIDE.has(verb(other));
  return (
    both >= Math.min(a.length, b.length) &&
    !(own && verb(one) !== verb(other)) &&
    (both > 1 || a.length < 3 || b.length < 3)
  );
}
function clash(one: string, other: string): boolean {
  const [a, b] = [one.split(/\W+/), other.split(/\W+/)];
  return OPPOSITES.some(
    (row) =>
      row.some((word) => a.includes(word)) &&
      row.some((word) => b.includes(word)) &&
      !row.some((word) => a.includes(word) && b.includes(word)),
  );
}

const ABOUT: Readonly<Record<string, string>> = {
  me: 'you',
  i: 'you',
  you: 'me',
  my: 'your',
  your: 'my',
  mine: 'yours',
  yours: 'mine',
};
/** A job told of the commander, told of the player: "cover you" is "cover me". */
const mirror = (job: string) =>
  job.replace(/\b(?:me|i|you|my|your|mine|yours)\b/gi, (word) => ABOUT[word.toLowerCase()]!);

function give(plan: Plan, who: Who, job: string, how: { also: boolean; fresh: boolean; both: boolean }): void {
  const { also, fresh, both } = how;
  const { jobs } = plan;
  const own = jobs[who] ?? [];
  if (own.some((one) => isSame(one, job) && core(one).length > core(job).length)) return;
  if (/\bboth (?:sides|gates|doors|ends|jobs)\b/.test(job)) {
    // Both sides are everybody's left and right.
    for (const other of Object.keys(jobs))
      jobs[other] = jobs[other]!.filter((one) => !/\b(?:left|right|top|bottom)\b/.test(one));
    jobs[who] = [...(jobs[who] ?? []), job];
    return;
  }
  for (const [other, theirs] of Object.entries(jobs)) {
    if (other === who || both) continue;
    const left = theirs.filter((one) => !isSame(one, job));
    if (left.length === theirs.length) continue;
    if (!left.length && own.length && !also) {
      jobs[other] = own.map((one) =>
        (other === MINE || other === PLAYER) && (who === MINE || who === PLAYER) ? mirror(one) : one,
      );
      jobs[who] = [job];
      return;
    }
    jobs[other] = left;
  }
  jobs[who] = [...(fresh ? [] : own.filter((one) => !isSame(one, job) && !clash(one, job))), job];
}

const IDIOM = pattern`^(?:get (?!(?:the|that|my|your|his|her|in|out|up|down|to|on|behind|back|into|them|him
  |one)\b)|get (?:that
    |it)(?: straight| right)?$|do not\b|(?:go|come|be|do (?:it|this)|stick) together\b|(?:go|come) in$|go with\b
    |pick (?!up|off|the lock)|do (?:what|it\b)|leave it\b|keep up$|(?:hold|handle|manage) (?:it|that)\b
    |.*\b(?:anything|something)\b|(?:keep|get|take|have|need|use|give) (?:\d+|one|two|three|four|five|six|more
    |none|even)(?: max)?$|take it even$|(?:tell|give|talk|remind) me\b(?! when)|take (?:one|two|three|care
    |it easy|turns|a (?:break|look|minute|second))\b|drive (?:me|you|us) |give (?:me|it) a|do (?:that|this|it)$
    |have (?:to|a|no)\b|hold on|call it)`;
/** "That escort was close" gives nobody anything to do. */
const DEMONSTRATED = pattern`^(?:(?:and|but|so|ok) )?(?:(?:good|nice|great|cool|so|well|very|such|fine) (?!,)
  |that|this|these|those
    |it is|it will)\b`;
const ORDINAL = /^(?:\w+ ){0,3}(?:first|last|second|third|fourth|next)$/;
const PUT = pattern`^(?:i (?:will |would |am going to |want to |wanted to )?)?(?:put|stick|want|have|send|leave
  |need|place|keep
    |let) (?=\S)`;
/** "you left me right" has two people in it and no comma. */
const parted = (text: string, cast: Cast) => {
  const words = text.split(' ');
  const names = (word: string) => /^(?:i|you)$/.test(word) || cast.names.has(word);
  let out = words[0]!;
  for (let index = 1; index < words.length; index++) {
    const [word, before, next = ''] = [words[index]!, words[index - 1]!, words[index + 1] ?? ''];
    const free =
      !pattern`^(?:and|if|when|while|that|where|what|with|for|to|behind|on|of|than|until|then|before|after|as|by|me
        |put|want|have|need|let|can|could|will|would|do|did|are|should)$`.test(before) && !before.endsWith(',');
    const starts =
      (names(word) &&
        (actOf(next) ||
          pattern`^(?:will|can|am|are|on|take|left|right|at|in|the|go|got|guard|medic|gunner|scout|driver|lead|bait
            |lookout|point)$`.test(next))) ||
      (word === 'me' &&
        /^(?:left|right|center|on|at|medic|gunner|scout|driver|lead|bait|lookout|point)$/.test(next) &&
        !actOf(before));
    out += index > 1 && free && starts && next ? `, ${word}` : ` ${word}`;
  }
  return out;
};

/** What a sentence says of a job before it says whose: "the log is with me", "that door is yours". */
function belongs(piece: string, speaker: Sentence['by']): { who: Who; job: string } | undefined {
  const [self, other] = speaker === 'you' ? [PLAYER, MINE] : [MINE, PLAYER];
  const [, whose, part] =
    pattern`^(my|your|mine|yours)(?: (?:job|part|bit|side|role))? is (?!to |not |very |so |too )(.+)$`.exec(piece) ??
    [];
  if (part && part.split(' ').length < 5)
    return {
      who: whose!.startsWith('m') ? self : other,
      job: actOf(part.split(' ')[0]!) ? part : `take ${part}`,
    };
  const found =
    /^(.+?) (?:is|are|stays?|goes?|go) (?:with |on |for |to )?(me|you|mine|yours|my job|your job)$/.exec(piece) ??
    /^leave (.+?) (?:to|for) (me)$/.exec(piece);
  if (!found || /^(?:it|that|this|what|who|he|she|how)$|\b(?:choice|call|decision|turn|pick)$/.test(found[1]!))
    return undefined;
  const with_ = / (?:with) (?:me|you)$/.test(piece);
  return {
    who: /^(?:me|mine|my)/.test(found[2]!) ? self : other,
    job: `${with_ ? 'carry' : 'take'} ${/^(?:the|my|your|that) /.test(found[1]!) ? '' : 'the '}${found[1]}`,
  };
}

/** "I swap it for a boost pack": what they brought before goes, and the other comes. */
function exchanged(plan: Plan, piece: string, speaker: Sentence['by']): string {
  const found = /^(?:i (?:will |would )?)?(?:swap|change|trade) (.+?) for (?:a |an |the )?(.+)$/.exec(piece);
  if (!found) return piece;
  const who = speaker === 'you' ? PLAYER : MINE;
  const kept = (plan.jobs[who] ?? []).flatMap((job) => {
    if (!job.startsWith('bring ')) return [job];
    const items = job
      .slice(6)
      .split(/, | and /)
      .filter((item) => !shared(item, found[1]!));
    return [`bring ${[...items, found[2]!].join(', ').replace(/, (?=[^,]*$)/, ' and ')}`];
  });
  plan.jobs[who] = kept;
  return kept.some((job) => job.startsWith('bring ')) ? '' : `i bring ${found[2]}`;
}

export function changeJobs(plan: Plan, sentence: Sentence, cast: Cast): boolean {
  const { text, by } = sentence;
  const line = parted(bare(text), cast);
  const pieces = piecesIn(line);
  const started = pieces.filter(({ text: piece }) => whoStarts(bare(piece).replace(PUT, ''), by, cast)).length;
  const context =
    started > 1 ||
    Object.values(plan.jobs).some((jobs) => jobs.length) ||
    plan.order.length > 0 ||
    Boolean(plan.choice);
  let who: Who | undefined;
  let told = false;
  let fresh = FRESH.test(text);
  for (const { text: whole } of pieces) {
    if (isRule(whole)) continue;
    const piece = exchanged(plan, bare(whole), by);
    if (!piece) {
      told = true;
      continue;
    }
    const own = belongs(piece, by);
    const put = PUT.test(piece) ? piece.replace(PUT, '') : piece;
    const starts = own ? undefined : (whoStarts(put, by, cast) ?? whoStarts(piece, by, cast));
    const asked = /^(?:can|could|will|would) (?:you|u) /.test(piece)
      ? whoStarts(piece.replace(/^\w+ /, ''), by, cast)
      : undefined;
    const from = asked ?? starts;
    const next = own?.who ?? from?.who;
    const rest = own?.job ?? from?.rest ?? piece;
    if (next) who = next;
    else if (
      !who &&
      by === 'you' &&
      actOf(piece.split(' ')[0]!) === piece.split(' ')[0] &&
      !sentence.marked &&
      !DEMONSTRATED.test(text) &&
      !pattern`^(?:let|have|get|look|come|count|go|start|mind|call|leave|run for|bail|stop|turn|say|tell|split
        |push it|pull|drop|repeat|make|keep up)\b`.test(piece)
    )
      who = MINE;
    if (!who) continue;
    const place = placeIn(rest, by, cast);
    if (who === BOTH && place !== undefined) continue;
    if (place !== undefined && (ORDINAL.test(rest) || (plan.order.includes(who) && !/ with /.test(rest)))) {
      plan.jobs[who] = (plan.jobs[who] ?? []).filter((one) => placeIn(one, 'me', cast) === undefined);
      if (!plan.jobs[who]!.length) delete plan.jobs[who];
      continue;
    }
    const job = own ? own.job : jobOf(rest, context || told, sentence);
    const list = plan.jobs[who];
    if (job) {
      const said =
        plan.about && /^(?:take|do|have|carry|get) (?:it|that|this)$/.test(job) ? plan.about : turn(job, by, cast);
      for (const one of who === BOTH ? [PLAYER, MINE] : [who])
        give(plan, one, said, { also: /\b(?:too|also|as well|both|and)\b/.test(text), fresh, both: who === BOTH });
      fresh = false;
      told = true;
    } else if (
      !next &&
      told &&
      list?.length &&
      piece.split(' ').length < 5 &&
      !/\b(?:is|are|was|ok|good)\b/.test(piece)
    ) {
      list.push(`${list.pop()} and ${turn(piece, by, cast)}`);
    }
  }
  return told;
}

/** The two change places, or two others by name, or what they do is turned round. */
export function swapJobs(plan: Plan, text: string, cast: Cast, speaker: Sentence['by']): boolean {
  const named = /\bswap (\S+) (?:and|with) (\S+)/.exec(text);
  const people = named && [named[1]!, named[2]!].map((one) => whoStarts(one, speaker, cast)?.who);
  const [a, b] = people?.[0] && people[1] ? (people as [Who, Who]) : [MINE, PLAYER];
  const own = [a, b].every((one) => one === MINE || one === PLAYER);
  const whose = (who: Who) => (plan.jobs[who] ?? []).map((job) => (own ? mirror(job) : job));
  const has = Boolean(whose(a).length || whose(b).length);
  const inOrder = plan.order.includes(a) && plan.order.includes(b);
  const things =
    plan.steps.length > 1 && (!has || plan.latest === 'steps') && !/\b(?:us|sides|jobs|roles|places)\b/.test(text);
  if (things && !people?.[0]) {
    plan.steps.reverse();
    plan.turned = true;
    return true;
  }
  if (has) [plan.jobs[a], plan.jobs[b]] = [whose(b), whose(a)];
  if (inOrder && (named || !has || plan.latest === 'order'))
    plan.order = plan.order.map((who) => (who === a ? b : who === b ? a : who));
  return has || inOrder;
}
