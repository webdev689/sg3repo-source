// How a line sounds for the one who says it, from -1 to 1, and whether it puts right what was said before. Sayings
// are weighed first, then single words, with what stands before a word turning it round: "not bad", "didnt make it".
import { any, feelOf } from './hearLexicon.ts';
import type { Token } from './hearWords.ts';
import type { Entity } from './types.ts';

/** Sayings whose words mean something else together, each with its weight. */
const SAYINGS: readonly (readonly [RegExp, number])[] = [
  [
    any(
      /\b(?:has|have|did|does|do|will) not (?:touch(?:ed)?|eat(?:en|ing)?|drink)(?: (?:her|his|its|any|much))?\b/g,
      /\boff (?:her|his|their|its) food\b|\bnot eating\b/,
    ),
    -2,
  ],
  [
    any(
      /\b(?:did|does|do|will|could) not (?:quite )?(?:make it|work out|go well|come back)\b/g,
      /\b(?:did|does|do|will|could) not (?:quite )?(?:get (?:it|in|the)|pass|win|hold)\b/,
    ),
    -2,
  ],
  [
    any(
      /\b(?:passed away|put (?:him|her|it|them) down|had to be put down|put to sleep)\b/g,
      /\blost (?:my|our|his|her) (?:dad|mum|mom|dog|cat|nan|gran|grandad|grandma|grandpa|brother|sister)\b/,
      /\blost (?:my|our|his|her) (?:friend|job|baby)\b/,
    ),
    -3,
  ],
  [
    /\b(?:let|lay|laid) (?:\w+ ){1,3}(?:go|off)\b|\blet go\b|\bdumped me\b|\bleft me\b|\bstood me up\b|\bkicked out\b/g,
    -2,
  ],
  [
    any(
      /\b(?:can|could) not (?:sleep|cope|afford|face|stand|breathe|take it|fly|even)\b|\bfreeze up\b/g,
      /\bworn out\b|\bgive up\b|\bgave up\b|\bfell (?:down|off|out)\b/,
    ),
    -1.3,
  ],
  [
    any(
      /\b(?:moved away|moved out|stopped (?:talking|coming|replying)|no one (?:came|cares))\b/g,
      /\b(?:nobody (?:came|cares|showed up|did anything)|on my own|by myself|all alone)\b/,
    ),
    -1.3,
  ],
  [
    any(
      /\btoo (?:old|late|much|tired|far|hard|expensive|loud|hot|cold)\b|\bsick of\b|\bfed up\b/g,
      /\bhad enough\b|\bin hospital\b|\bin the hospital\b|\bwent wrong\b|\bbroke down\b|\bthrew up\b/,
    ),
    -1.6,
  ],
  [
    any(
      /\bit is a (?:boy|girl)\b/g,
      /\bgoing to be (?:a|an) (?:dad|mum|mom|uncle|auntie|aunt|grandad|grandma|father|mother)\b/,
      /\bi am an? (?:auntie|aunt|uncle|dad|mum|mom)\b/,
    ),
    3,
  ],
  [
    any(
      /\b(?:can|could) not wait\b|\bover the moon\b|\bon the mend\b|\ball clear\b/g,
      /\b(?:could|can) not be (?:happier|better|prouder)\b/,
      /\bgot (?:the|a|my|our) (?:job|flat|house|place|promotion|keys|part|raise)\b|\bsaid yes\b/,
    ),
    2.5,
  ],
  [
    any(
      /(?<!\bif )\b(?:we|i|she|he|they) (?:finally )?(?:got|did|held|made|nailed|smashed|aced|passed|beat|won) it\b/g,
      /\bkill(?:ed|ing) it\b|\bmade it\b|\bno one died\b|\bnobody died\b|\bgoes? well\b|\bwent well\b/,
    ),
    2,
  ],
  [
    any(
      /\b(?:will|does|did|would) not stop \w+ing\b|\b(?:is|are) killing me\b|\bin a cast\b|\bflattened me\b/g,
      /\bdo not (?:know what to do|understand|get it)\b|\b(?:i|we) not understand\b/,
      /\bneeds? (?:an operation|surgery|a doctor)\b/,
    ),
    -1.5,
  ],
  [
    any(
      /\bnot (?:too |so |that |half |all )?bad\b|\b(?:fine|ok|okay|alright) (?:here|by me)\b/g,
      /\bi am (?:fine|ok|okay|alright)\b|\bcan not complain\b/,
    ),
    0.7,
  ],
  [
    any(
      /\bwhat a (?:game|win|shot|save|night|team|run|legend)\b|\bcrack shot\b|\bbig fan\b/g,
      /\b(?:it is|is) my birthday\b|\bso excited\b|\bgg\b|\bgood game\b/,
    ),
    1.5,
  ],
  [/\bcould be worse\b/g, 0],
  [/\bcan not stop (?:crying|smiling|laughing)\b|\btears of joy\b|\bhappy tears\b/g, 1],
  [
    any(
      /\b(?:that|this) (?:is|was) (?:so |kind of |actually |really )?sick\b|^ sick\b/g,
      /\b(?:bought me|this rules|nothing serious|carried us|out of hospital|good news)\b/,
    ),
    1.5,
  ],
  [
    any(
      /\b(?:said no|nothing to do|not a fan|got a headache|had to sell|no longer|dropped my|took out half)\b/g,
      /\b(?:closing (?:my|our|down)|not slept|beat me|can not find)\b/,
      /\b(?:nothing (?:ever )?goes right)\b/,
    ),
    -1.3,
  ],
  [
    any(
      /\bgood (?:night|morning|evening|afternoon|bye|luck|idea or)\b|\bdead (?:serious|ahead|end)\b/g,
      /\bthank you\b|\bthanks\b|\bno (?:problem|worries|rush)\b|\bwell done\b|\bbad idea\b|\bcold harbor\b/,
      /\bice house\b|\b(?:lost|lose) track\b|\bserious question\b|\b(?:to )?be honest\b|\bpass out\b/,
      /\bbreak a leg\b|\bdead (?:band|battery|freight)\b|\blost (?:the )?count\b|\bof course\b/,
      /\bjust kidding\b|\bbest (?:soldier|way|friend)\b|\bhappy birthday\b|\bhot dog\b/,
      /\bwhat is (?:wrong|best)\b|\bkill(?:ed|s|ing)? (?:the|a|an|\d+|it|them)\b|\bbroken column\b/,
      /\bif (?:you|i) (?:like|want)\b/,
    ),
    0,
  ],
];
const TURNS = /^(?:not|never|no|without|hardly|nothing|nobody|none|neither|barely)$/;
const STRONG = /^(?:so|very|really|absolutely|totally|extremely|too|super|fucking|bloody|proper|completely)$/;
const LAUGH = /^(?:lol|lmao|lmfao|rofl|(?:ha){2,}|hehe|jk|[:;]'?-?[)DPp]|😂|🤣)$/u;
const SAD = /^(?::'?-?\(|😢|😭|💔)$/u;
const GLAD = /^(?:<3|❤|🎉|🥳|😊)$/u;

export function feelOfLine(words: readonly Token[], entities: readonly Entity[]): number {
  let line = ` ${words.map(({ word }) => word || '_').join(' ')} `;
  let sum = 0;
  for (const [saying, weight] of SAYINGS)
    line = line.replace(saying, (found) => {
      sum += weight;
      return found.replace(/\S+/g, '_');
    });
  const left = line.trim().split(' ');
  const but = left.findLastIndex((word) => word === 'but');
  let [good, bad] = [Math.max(sum, 0), Math.min(sum, 0)];
  words.forEach((token, spot) => {
    if (left[spot] === '_' || token.tag === 'name' || token.tag === 'mark') return;
    const weight = feelOf(token.word, token.lemma);
    if (!weight) return;
    let turned = false;
    for (
      let back = spot - 1;
      back >= Math.max(0, spot - 3) && words[back]!.tag !== 'mark' && !/^(?:but|and|because)$/.test(words[back]!.word);
      back--
    )
      if (TURNS.test(words[back]!.word)) turned = true;
    const strong = STRONG.test(words[spot - 1]?.word ?? '') ? 1.3 : 1;
    const place = but < 0 ? 1 : spot > but ? 1.3 : 0.6;
    const value = weight * strong * place * (turned ? (weight > 0 ? -0.8 : -0.2) : 1);
    if (value > 0) good += value;
    else bad += value;
  });
  // A soldier lost is the worst a player brings from the game.
  if (/\blost\b/.test(left.join(' ')) && entities.some(({ kind, named }) => kind === 'soldier' && named)) bad -= 2;
  const marks = words.filter(({ tag }) => tag === 'mark').map(({ word }) => word);
  if (marks.some((mark) => SAD.test(mark))) bad -= 1;
  if (marks.some((mark) => GLAD.test(mark))) good += 1.5;
  let total = good + bad;
  if (marks.some((mark) => mark.includes('!')) && total > 0) total += 0.6;
  // Both at once, or said with a laugh, is neither.
  if (good > 0.8 && bad < -0.8) total *= 0.6;
  if (words.some(({ word, raw }) => LAUGH.test(word) || LAUGH.test(raw))) total *= 0.35;
  return Math.round(Math.tanh(total / 2.4) * 100) / 100 || 0;
}

const ASKS =
  '(?:are|do|does|did|can|could|is it|is that|what|who|why|how|where|when|which|should|would|will|have|has)\\b';
/** Where something may begin: the line, or after a stop or a word that only leads in. */
const STARTS = '(?:^|[.!?,…] |\\b(?:ok|oh|ugh|ah|lol|hm|yeah|hmm|then) )';
const RIGHTS: readonly RegExp[] = [
  /^\* ?[\w']+/,
  new RegExp(`${STARTS}(?:no,? wait|wait,? no|wait,? actually)\\b(?!,? ${ASKS})`),
  new RegExp(`${STARTS}oh wait,? (?:it|that|no|not|we|i am|i will|sorry|\\d)\\b(?!,? ${ASKS})`),
  any(
    /\b(?:scrap|scratch|strike) (?:that|it|this)\b/,
    /(?:^|[.!?,…] |\b(?:ok|haha|hm|lol|no|then|and) )forget (?:that|what i said|the|it)\b/,
    /\bi (?:will )?take (?:that|it|my \w+) back\b/,
    /\bi (?:misread|misheard|misspoke|mistyped|miscounted|misspelled)\b/,
    /(?:^|[.!?,…] |\b(?:oh|sorry|oops) )(?:my mistake|my bad|correction|typo)\b/,
  ),
  any(
    /\b(?:i|sorry,?|typo,?|oops,?) meant\b(?! (?:to|it|every|what|well))|\bi said (?:\w+ )?\w+,? not \w+/,
    /\bi mean[.!,]|\bi mean$/,
  ),
  /(?:^|[.!?,…] )(?:sorry,? (?:no|not|it is|i mean)|no,? sorry|[\w:]+,? sorry[.,!])/,
  /\bi (?:read|said|typed|wrote|got|heard|had|counted)\b.{0,30}\bwrong\b|\bi read (?:\w+ ){1,3}again\b/,
  /\b(?:change|changed|changing) my mind\b|\bchange of plans?\b|\bon (?:second thoughts?|reflection)\b/,
  any(
    /(?:^|[.!?,…] )(?:\w+ )?actually,? (?:no|not|swap|make|it|let us|scrap|forget|change|put|\d|\w+day)\b/,
    /(?:^|[.!?,…] )(?:\w+ )?actually,? (?:i (?:take|will|would rather)|you (?:take|go|drive|lead|do))\b/,
  ),
  /(?:^|[.!?,…] |\b(?:no|ok|oh) )make (?:it|that) (?!up|out|through|back|home|to|quick|worse|better|easy|stop|work)/,
  /^(?:no|nope),? (?:it|that|he|she|they|i said|not|the|my|on|at) (?:is|was|are|\w+day|said|\w+ \w+ not)\b/,
  /\bi will (?:\w+ ){1,8}instead\b|^(?:do|go|take|put|use|try) (?:\w+ ){1,6}instead\b/,
  /^change[.,!]/,
  /\bi lied\b/,
  /^(?:no,? |ok,? )?not [\w.:]+, [\w.:]+/,
  /(?:^|[.!?,…] )hang on,? (?:no|it is|i)\b|\bi was wrong\b(?!.*\?)/,
  /^(?:no,? |oh,? |ok,? )?it is (?:an? |the |my )?[\w.:]+,? not (?:an? |the |my )?[\w.:]+$/,
  /\blet us (?:\w+ ){1,5}actually\b/,
];

/** Whether it puts something said before right. */
export function correctsIn(line: string, words: readonly Token[], entities: readonly Entity[]): boolean {
  const calm = line.replace(/\b(?:no|nah)\b(?= (?:wait|sorry|actually))/g, 'no');
  // A reversal that is a question asks; "wait no, is it tuesday?" still puts right.
  if (RIGHTS.some((right, nth) => right.test(calm) && !(nth === 7 && /\?$/.test(calm)))) return true;
  // "it is his wrist not his hip": two of one kind with "not" between them.
  return entities.some((one) =>
    entities.some((other) => {
      if (other === one || other.kind !== one.kind || other.from <= one.to) return false;
      const between = words.slice(one.to, other.from).map(({ word }) => word);
      return (
        between.includes('not') &&
        between.length <= 3 &&
        /^(?:,|not|my|his|her|the|a|an|their|your)+$/.test(between.join(''))
      );
    }),
  );
}
