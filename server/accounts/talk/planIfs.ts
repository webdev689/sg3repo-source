// "If we get jumped, drop it and run", "no kits on the outer gate", "3 minutes, tops": what the two agreed for when
// something happens, and what nobody is to do. It also tells when what they spoke of has come to pass.
import type { Plan } from './planState.ts';
import { actOf, bare, type Cast, core, piecesIn, type Sentence, shared, turn } from './planWords.ts';
import { pattern } from './planRe.ts';

const ASKED = pattern`^(?:and |then )?(?:who|what|which|where|when|why|how|do we|should|shall|are we|can|could
  |would|will)\b`;
const TIME_LEFT = pattern` ?\bif (?:there is|there's|we (?:still )?(?:have|got|get)|we have got
  |still got) (?:any |some |the 
    |enough )?time(?: left)?\b`;
/** "if we have time" is no condition worth a word. */
export const withoutIdle = (text: string) =>
  text
    .replace(TIME_LEFT, '')
    .replace(/ while (?:we|i|you|it|there) .+$/, '')
    .trim();

const STARTS = new Set(
  `we you i just do go fall pull run drop shout call leave use get keep hold then lets let shoot tell meet
   jump come cover stand stay stop turn take throw wait fight grab`.split(/\s+/),
);
/** Orders that end a condition by themselves: "if i am not back in two minutes leave". */
const ALONE = /^(?:leave|run|go|stop|jump|shoot|wait)$/;
const HELD = pattern`^(?:we|you|i|he|she|they|it|to|not|and|or|will|can|could|should|would|must|if|have|has|the|a
  |that|what)$`;

/** Where what they do begins, in a condition with no comma: at the next "we", "you" or order. */
function split(text: string, cast: Cast): readonly [string, string] | undefined {
  const comma = /^(.+?)(?:, (?:then )?| then )(.+)$/.exec(text);
  // "You turn, i dont" says it twice.
  if (comma && /^(?:i|you) (?:do|will|can) not$/.test(comma[2]!)) return split(comma[1]!, cast);
  if (comma && !/^(?:not|and not|no) /.test(comma[2]!)) return [comma[1]!, comma[2]!];
  const words = text.split(' ');
  for (let index = 2; index < words.length; index++) {
    if (index === words.length - 1 && !(index > 3 && ALONE.test(words[index]!))) break;
    const [word, before] = [words[index]!, words[index - 1]!];
    const starts = STARTS.has(word) || cast.names.has(word);
    if ((starts || (index > 2 && /^(?:he|she|they)$/.test(word))) && !HELD.test(before))
      return [words.slice(0, index).join(' '), words.slice(index).join(' ')];
  }
  return undefined;
}

const clean = (text: string) => text.replace(/ (?:though|tho|then|ok|okay)$/, '').trim();

/** "Should the relay stop, restart it" is an "if". */
const plainIf = ({ text, marked }: Sentence) =>
  withoutIdle(
    marked || !text.includes(',')
      ? text
      : text.replace(
          pattern`^(?:and )?should ((?:the|a|an|my|your) \S+|it|that|this|he|she|they|anything|anybody|someone
            |something) (\w+)`,
          'if $1 $2s',
        ),
  );

/** The question in a line that asks what happens if something does: "what if they flank us", "and if i go down". */
export function asksIf(sentence: Sentence, cast: Cast): string | undefined {
  const text = plainIf(sentence);
  // "What would you do if it was your crew" asks for a view and not for a way out.
  if (/\bif (?:it|this|that) (?:was|were) (?:you|your|up to you)\b/.test(text)) return undefined;
  const found =
    pattern`(?:^|.*?\b)(?:if|when(?! (?:do|does|are|is|was|were|will|should|can|did|we (?:get|are) (?:there|in|down
      |inside))\b)|once(?! more| again| to\b| i (?:was|had)\b)|should(?= (?:that|it|they|he|she)\b)
    |in case) (.+)$`.exec(text);
  const what = pattern`\b(?:what if|what happens (?:if|when)|what then if|what (?:do|would|should) (?:we|you
    |i) do (?:if|when
      |once)) (.+)$`.exec(text)?.[1];
  if (what) return clean(what);
  if (!found || !/\b(?:if|when|in case)\b|^(?:and )?should\b/.test(text)) return undefined;
  const asks = pattern` (?:what|who|where|how) (?:do|does|would|should|will|then)\b.*$| (?:how (?:much|many)
    |(?:do|does|am
      |should|can|will) (?:i|you|we|he|she|it|they)\b).*$`.exec(found[1]!);
  if (asks) return clean(found[1]!.slice(0, asks.index).replace(/,$/, ''));
  const parts = split(found[1]!, cast);
  if (parts && ASKED.test(parts[1])) return clean(parts[0]);
  if (/^(?:(?:and|but|ok|so|then|also) )*(?:if|when|should) /.test(text) && (!parts || sentence.marked))
    return clean(found[1]!);
  return undefined;
}

const NOT = /\bnot\b/;
const UNSURE = pattern`\b(?:do not know|dunno|not sure|no idea|wonder|wondering|ask|asked|see|check|doubt|matter|care
    |remember) (?:if|when)\b`;
/** Keeps a condition. Without an "if" of its own, "unless" lifts the rule before it. */
export function ifsIn(plan: Plan, sentence: Sentence, cast: Cast): boolean {
  const text = plainIf(sentence);
  if (
    !/\b(?:if|unless|in case|once(?! more| again| to\b| i (?:was|had)\b)|when)\b/.test(text) ||
    asksIf(sentence, cast)
  )
    return false;
  // "Does it annoy you when people ask" and "no idea if he is right" agree on nothing.
  if (
    (sentence.asks &&
      !/^(?:if|when(?! (?:do|does|did|is|are|will|can|should|was)\b)|should|once)\b/.test(bare(text))) ||
    UNSURE.test(text) ||
    /^(?:tell me|let me know|say) if (?:it|that|this)\b/.test(bare(text))
  )
    return false;
  const say = (words: string) =>
    turn(
      clean(words.replace(/^(?:and|but|so|ok|then|just|maybe|only) /, '')).replace(/^meet\b/, 'we meet'),
      sentence.by,
      cast,
    );
  const keep = (when: string, then: string) => {
    plan.ifs = plan.ifs.filter(
      (one) => shared(one.when, when) < Math.max(1, core(when).length) || NOT.test(one.when) !== NOT.test(when),
    );
    plan.ifs.push({
      when: say(when).replace(/^of (?=\w+$)/, 'there is '),
      then: say(
        then
          .replace(/(?<!\b(?:do|does|will|can)),? (?:and )?not (?:\S+|the \S+)$/, '')
          .replace(/^i (?:want|pick) (?=\S+(?: \S+)?$)/, ''),
      ),
    });
  };
  const other = /^(.*?),? (?:and )?(?:if not|otherwise|or else|else),? (.+)$/.exec(text);
  const first = other?.[1] ?? text;
  const opens = /^(?:.*?\b)??(?:only )?(if|unless|in case|once|when) (.+)$/.exec(first);
  const before = /^(.+?),? (?:but )?(?:only )?(if|unless|in case|once|when) (.+)$/.exec(first);
  const leads = before ? bare(before[1]!) : '';
  if (
    before &&
    (leads.split(' ').length > 1 || actOf(leads) === leads) &&
    !/^(?:only|but|and)$|^(?:next|this|on|at|tomorrow|tonight|\w+day)\b/.test(leads) &&
    !ASKED.test(leads)
  ) {
    if (/\b(?:ready|done|time)$/.test(before[3]!)) return false;
    keep(before[3]!.replace(/, (?:i|but|because|you) .*$/, ''), before[2] === 'unless' ? `${leads} is off` : leads);
  } else {
    const parts = opens && split(opens[2]!, cast);
    if (!parts) {
      if (opens?.[1] !== 'unless') return false;
      keep(opens[2]!, 'that rule is off');
    } else
      keep(
        opens[1] === 'unless' && !/, then /.test(first) ? `unless ${parts[0]}` : parts[0],
        opens[1] === 'unless' && actOf(bare(parts[1]).split(' ')[0]!) ? `we ${bare(parts[1])}` : parts[1],
      );
  }
  if (other) keep(denied(plan.ifs.at(-1)!.when), other[2]!);
  return true;
}

/** "it is raining" as "it is not raining". */
const denied = (when: string) =>
  /\b(?:is|are|will|can|do|does)\b/.test(when)
    ? when.replace(/\b(?:is|are|will|can|do|does)\b/, '$& not')
    : 'it does not come to that';

/** What they agreed for something, by the words that tell it. */
export function ifFor(plan: Plan, what: string): Plan['ifs'][number] | undefined {
  const near = plan.ifs
    .map((one) => ({
      one,
      fits: shared(one.when, what) / Math.max(1, Math.min(core(one.when).length, core(what).length)),
    }))
    .toSorted((a, b) => b.fits - a.fits);
  return near[0] && near[0].fits >= 0.5 ? near[0].one : undefined;
}

/** What they agreed for a thing that is now said to be so: "it's the mine" after "if it's the mine, I want Bram". */
export function cameTrue(plan: Plan, { text, asks }: Sentence): Plan['ifs'][number] | undefined {
  if (asks || /\b(?:if|unless|when|no|make it|let us)\b/.test(text) || text.split(' ').length > 12) return undefined;
  const found = ifFor(plan, text);
  const not = /\bnot\b/.test(text) && !/\bnot\b/.test(found?.when ?? '');
  return not && found ? plan.ifs.find(({ when }) => when === denied(found.when)) : found;
}

const LIMIT = pattern`\b((?:\d+|one|two|three|four|five|ten|half an?) ?(?:min|mins|minutes?|secs?|seconds?
  |hours?)) (?:max|tops
    |at (?:most|the most)|only|and no more|no more|maximum)\b`;
const NEVER = /^(?:and |but )?(?:never(?! mind)|nobody|no one|do not|you do not|we do not|not) (?:ever )?(\S+)/;
const NONE = pattern`^(?:and |but |also )?no (.+?) (?:on|in|at|until|till|before|after|for|near|by|to) .+|^(?:and |but 
    |also )?no (.+?) (?:indoors|inside|outside|in here|ever|this time)\b`;

/** Whether a piece says what is not to be done, or for how long. */
export function isRule(piece: string): boolean {
  const text = bare(piece);
  return (
    LIMIT.test(piece) ||
    (NONE.test(piece) && !/^no (?:wait|need|idea|one)\b/.test(piece)) ||
    Boolean(NEVER.exec(text) && actOf(NEVER.exec(text)![1]!))
  );
}

export function ruleIn(plan: Plan, { text, by }: Sentence, cast: Cast): boolean {
  let done = false;
  for (const { text: piece } of piecesIn(text)) {
    if (!isRule(piece)) continue;
    const limit = LIMIT.exec(piece);
    const rule = limit ? `${limit[1]} at most` : turn(piece.replace(/^(?:and|but|also|ok|so) /, ''), by, cast);
    plan.rules = plan.rules.filter((one) => one !== rule && !(limit && / at most$/.test(one)));
    plan.rules.push(rule);
    done = true;
  }
  return done;
}
