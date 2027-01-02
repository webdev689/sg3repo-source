// Numbers shared out between people and places: "2 for my gate, 2 for yours, out of 6". Whatever is left over goes to
// whoever gets the rest, and is counted again when a part changes.
import { NUMBERS } from './hearTags.ts';
import type { Plan } from './planState.ts';
import { type Cast, MINE, PLAYER, type Sentence, shared, turn, whoStarts } from './planWords.ts';
import { raw, pattern } from './planRe.ts';

export interface Share {
  total?: number;
  /** What is shared, in the plural: "kits". */
  unit: string;
  parts: { to: string; count: number; rest?: boolean }[];
  /** Whom or what it is shared between, before anybody said how. */
  between?: string[];
  /** How it stood at first. */
  first?: string;
}

const COUNT = raw`(?<!\b(?:the|that|this|big|small|last|first|next|other|than) )(\d+|two|three|four|five|six
  |seven|eight|nine|ten|twelve|one|none|zero)`;
const UNITS = raw`(?:repair )?(kits?|grenades?|frags?|mags?|magazines?|rounds?|medpatch(?:es)?|patches
  |revives?|points?|shells?|credits?|alloy|charges?|strikes?|shots?|rockets?|boxes)`;
const TOTAL = [
  pattern`\b(?:there (?:is|are)|we (?:have|got|get)|we have got|say|out of|got|have
    |total of) (?:only )?${COUNT}(?: ${UNITS})?\b(?! (?:for|each|on|to|pile|way|piece|place|thing|time|shot
    |door|more)\b)`,
  pattern`\b${COUNT}(?: ${UNITS})? (?:to spend|in total|total|altogether|in all|between us|to share)\b`,
  pattern`, ${COUNT} ${UNITS}(?=,)`,
  pattern`^${COUNT} ${UNITS}(?: left)?(?: (?:for|between) (?:the whole squad|the squad|all of us|everybody
    |everyone|us))?$`,
];
const numberOf = (word: string) =>
  /^\d/.test(word) ? Number(word) : /^(?:none|zero)$/.test(word) ? 0 : (NUMBERS.get(word) ?? NaN);
const sum = ({ parts }: Share) => parts.reduce((all, { count, rest }) => all + (rest ? 0 : count), 0);

/** How many nobody has yet. */
export const leftOver = (share: Share): number | undefined =>
  share.total === undefined ? undefined : share.total - share.parts.reduce((all, { count }) => all + count, 0);
const partsText = ({ parts }: Share) => parts.map(({ to, count }) => `${count} ${forWhom(to)}`).join(', ');
const POINTS = /^(?:damage|range|reload|mag|magazine|spread|accuracy|speed|handling|stability|health|recoil)\b/;
export const forWhom = (to: string) => (POINTS.test(to) ? `in ${to}` : `for ${to}`);

/** Who or what gets a part, as the commander names it. */
function receiver(text: string, speaker: Sentence['by'], cast: Cast): string | undefined {
  const words = text
    .replace(/^(?:the|for|to|on|in) /, '')
    .replace(/(?: then| now| instead| again| ok| and| thinking| left| tho(?:ugh)?)+$/, '')
    .trim();
  if (
    !words ||
    words.split(' ').length > 3 ||
    pattern`^(?:out\b|spend|share|use|go|split|play|work|max|pile|piece|way|time|min|mins|minutes?|seconds?|secs?
      |hours?|days?|each|all|us|weekend|\w+day)\b`.test(words)
  )
    return undefined;
  const who = whoStarts(words, speaker, cast);
  if (who && !who.rest) return who.who;
  if (/^(?:mine|yours)$/.test(words)) return turn(words === 'mine' ? 'my' : 'your', speaker, cast);
  return /^(?:dmg|damage points)$/.test(words) ? 'damage' : turn(words, speaker, cast);
}

/** The pairs of a number and who gets it. */
function pairs(text: string, share: Share, speaker: Sentence['by'], cast: Cast): { to: string; count: number }[] {
  const found: { to: string; count: number }[] = [];
  const add = (to: string | undefined, count: number) => to && !Number.isNaN(count) && found.push({ to, count });
  const end = raw`(?= ?,| ?\band\b| ${COUNT}\b|$)`;
  const each = pattern`\b${COUNT} each\b`.exec(text);
  if (each) return [PLAYER, MINE].map((to) => ({ to, count: numberOf(each[1]!) }));
  const towards = new RegExp(
    raw`\b${COUNT}(?: of (?:them|those|the \w+))?(?: ${UNITS})? (?:for|to|on|at|into|in(?= (?:mag|magazine
      |range|damage|reload|spread|the|dmg|accuracy|recoil|speed)\b)) (.+?)${end}`,
    'g',
  );
  for (const [, count, , to] of text.matchAll(towards)) {
    // "3 mags into a bulwark" is spent and not shared.
    if (share.total === undefined && /^an? /.test(to!)) continue;
    if (/^each (?:gate|side|end|door)$/.test(to!)) add(`the ${to!.slice(5)}s`, 2 * numberOf(count!));
    else add(receiver(to!, speaker, cast), numberOf(count!));
  }
  // "Take 2", of the six they have.
  const take =
    speaker === 'you' &&
    share.total !== undefined &&
    pattern`^(?:you )?(?:take|have|get|keep) ${COUNT}(?: of (?:them|mine))?$`.exec(text);
  if (take) return [{ to: MINE, count: numberOf(take[1]!) }];
  const needs = pattern`^(.+?) (?:only |just )?(?:needs?|gets?|has|takes?|wants?) (?:only |just )?${COUNT}$`.exec(
    text.replace(/ (?:i (?:think|reckon|guess)|though|now|then|instead)$/, ''),
  );
  if (needs && share.total !== undefined && !whoStarts(needs[1]!, speaker, cast))
    add(receiver(needs[1]!, speaker, cast), numberOf(needs[2]!));
  if (!found.length) {
    for (const piece of text.split(/, | and /)) {
      const who = whoStarts(piece, speaker, cast);
      const takes =
        who &&
        pattern`^(?:(?:will|can|should|just|use|take|get|have|carry|keep|hold|only|goes?)s? )*${COUNT}\b(?! (?:to
          |more|min))`.exec(who.rest);
      if (takes) add(who.who, numberOf(takes[1]!));
    }
  }
  if (!found.length && share.total !== undefined) {
    const plain = new RegExp(
      raw`\b(\d+) (?!${UNITS}\b)([a-z]+(?: (?!and\b|then\b|now\b
      |again\b)[a-z]+)?)${end}`,
      'g',
    );
    for (const [, count, , to] of text.matchAll(plain)) add(receiver(to!, speaker, cast), Number(count));
  }
  return found;
}

const sameTo = (one: string, other: string) =>
  one === other ||
  (!/^(?:me|you)$/.test(`${one}`) && one.replace(/ gate$/, '') === other.replace(/ gate$/, '')) ||
  (one.length > 3 && other.length > 3 && !/^(?:my|your)\b/.test(one) && shared(one, other) > 0);

function set(share: Share, to: string, count: number, rest = false) {
  const has = share.parts.find((part) => sameTo(part.to, to));
  if (has) Object.assign(has, { count, rest });
  else share.parts.push({ to, count, rest });
}

/** "one of mine", given to the other: what one has less, the other has more. */
function moved(share: Share, text: string, speaker: Sentence['by']): boolean {
  const found = pattern`\b(take|have|give me|i take|i will take) ${COUNT} (?:of|from|off) (mine|yours)\b`.exec(text);
  const mine = speaker === 'you' ? PLAYER : MINE;
  const other = speaker === 'you' ? MINE : PLAYER;
  if (!found) return false;
  const [from, to] = found[3] === 'mine' ? [mine, other] : [other, mine];
  const [less, more] = [share.parts.find((one) => one.to === from), share.parts.find((one) => one.to === to)];
  if (!less || !more) return false;
  less.count -= numberOf(found[2]!);
  more.count += numberOf(found[2]!);
  return true;
}

export function shareOut(plan: Plan, { text, by, asks }: Sentence, cast: Cast): boolean {
  const found = TOTAL.map((one) => one.exec(text)).find(Boolean);
  const few = found && numberOf(found[1]!) < 2;
  const unit = pattern`\b${UNITS}\b`.exec(text)?.[1];
  const known = plan.share;
  const spent = /to spend|between us|in total|altogether|out of|to share/.test(text);
  const share: Share = structuredClone(known ?? { unit: unit ? unit.replace(/([^s])$/, '$1s') : 'of them', parts: [] });
  if (found && !few && (unit || spent || known || /\bsay\b|\bout of\b/.test(text))) {
    share.total = numberOf(found[1]!);
    plan.share = share;
  }
  const used = !found && pattern`\b(?:used|spent|burned|lost|threw|wasted) ${COUNT}\b`.exec(text);
  if (used && known?.total !== undefined) {
    share.total = known.total - numberOf(used[1]!);
    plan.share = share;
    return true;
  }
  const among = /\b(?:split|share|divide|between)\b.*?\b(?:between )?((?:my|your|the|me|you)\b.+)$/.exec(text)?.[1];
  if (among && plan.share) {
    plan.share = share;
    share.between = among.split(/,? and |, | (?=(?:my|your|the)\b)/).flatMap((one) => receiver(one, by, cast) ?? []);
  }
  if (asks && !/^(?:what|how) /.test(text)) return false;
  const before = text.replace(/(?:^| )(?:what|how) (?:does|do|is|many)\b.*$/, '');
  if (known && moved(share, before, by)) return Boolean((plan.share = share));
  const bareCounts = before.match(/^(?:.*?\b(?:do|go|say) )?((?:\d+(?:, | and | )?)+)$/)?.[1]?.match(/\d+/g);
  const parts =
    bareCounts && share.between?.length === bareCounts.length
      ? share.between.map((to, index) => ({ to, count: Number(bareCounts[index]) }))
      : pairs(found && !spent ? before.replace(found[0], '') : before, share, by, cast);
  const rest = pattern`\b(?:the )?(?:rest|remaining|remainder|what is left)(?: of (?:it|them))? (?:goes? |is |are 
      |stays? )?(?:for|to|on|in|with)? ?(?:the )?(.+)$`.exec(before)?.[1];
  if (!parts.length && !rest) return false;
  // One pair with no total is no sharing out: "2 for my gate" is, "i take 2" is not.
  if (!plan.share && parts.length < 2 && !unit) return false;
  if (known?.parts.length) share.first = known.first ?? partsText(known);
  for (const { to, count } of parts) set(share, to, count);
  const to = rest && receiver(rest, by, cast);
  if (to) set(share, to, 0, true);
  const last = share.parts.find((part) => part.rest);
  if (last && share.total !== undefined) last.count = share.total - sum(share);
  plan.share = share;
  return true;
}
