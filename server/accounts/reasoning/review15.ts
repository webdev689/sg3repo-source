// A conclusion is a query to re-evaluate, never a second source. Calibration
// counts only predictions made BEFORE a new observation, at most once each.
import type { Notebook, Thought } from '../commandOpen.ts';
import { cap, trim, mentions, hit } from './schema.ts';
import { singular } from '../commandConceptGrammar.ts';
import { samples, trait, type Samples } from './discover13.ts';
import { facts12 } from './memory12.ts';
import { type Review, type Check, type Change, validCheck, resolve, open } from './review15State.ts';
export { type Review, validReview } from './review15State.ts';
function readable(note: Check) {
  const [name, relation, value, yes, reason] = note;
  if (reason === 'conflict' || reason === 'missing')
    return 'the evidence about ' + name + ' is ' + (reason === 'conflict' ? 'mixed' : 'missing');
  const words =
    relation === 'can'
      ? (yes ? 'can ' : 'can’t ') + value
      : relation === 'has'
        ? (yes ? 'has ' : 'doesn’t have ') + value
        : relation === 'kind'
          ? (yes ? 'is a kind of ' : 'isn’t a kind of ') + value
          : (yes ? 'is ' : 'isn’t ') + value;
  return (/^(?:kind|is|can|has)$/.test(relation) ? name : name + '’s ' + relation) + ' ' + words;
}
function confidence(review: Review, note: Check) {
  const [, , , , reason, via, day] = note;
  if (review.challenged) return 'You challenged that answer. I’d want a fresh observation before relying on it.';
  if (reason === 'missing') return 'I can’t back that up. I’m missing evidence about ' + note[0] + '.';
  if (reason === 'conflict')
    return 'I’ve got conflicting evidence about ' + note[0] + '. Which observation should I check?';
  if (reason === 'estimate') return 'It’s a guess. I’m using “' + trait(via) + '” as a clue. ' + scoreLine(review);
  if (reason === 'chain')
    return 'I inferred it through ' + via + '. I’d check ' + note[0] + ' directly in case it’s an exception.';
  return 'You told me on day ' + day + ' that ' + readable(note) + '. I haven’t independently checked it.';
}
function scoreLine(review: Review) {
  const [hits, total] = review.score;
  return total
    ? 'You’ve confirmed ' + hits + ' of ' + total + ' predictions we’ve checked.'
    : 'We haven’t checked any predictions yet.';
}
function explain(pair: Change) {
  const [previous, now] = pair;
  const cause =
    previous[4] === 'estimate'
      ? 'I guessed from “' + trait(previous[5]) + '”. '
      : previous[4] === 'chain'
        ? 'I relied on ' + previous[5] + '. '
        : '';
  const prior = readable(previous)
    .replace(/ can’t /, ' couldn’t ')
    .replace(/ can /, ' could ')
    .replace(/ is /, ' was ')
    .replace(/ has /, ' had ')
    .replace(/ isn’t /, ' wasn’t ')
    .replace(/ doesn’t /, ' didn’t ');
  return cause + 'I thought ' + prior + '. The latest evidence says ' + readable(now) + '.';
}
function same(a: Check, b: Check) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}
function remember(review: Review, note: Check) {
  if (!review.last || !same(review.last, note) || review.last[3] !== note[3]) delete review.challenged;
  review.last = note;
}
// Estimate a missing property from a different attribute. Exclude the target.
// Count explicit negatives, ignore unknowns and penalize past forecast errors.
function forecast(book: Notebook, line: string, rows: Samples): Thought {
  const targets = mentions(line, [...rows.keys()]);
  if (targets.length !== 1) return { kind: 'uncertain', text: 'Which example should I make a prediction about?' };
  const name = targets[0]!;
  const own = rows.get(name)!;
  let best: { note: Check; positive: number; total: number; score: number } | undefined;
  const keys = [...new Set([...rows.values()].flatMap((row) => [...row.keys()]))].filter((word) =>
    word.startsWith('can '),
  );
  const specified = keys.filter((key) => hit(line, key.slice(4)));
  if (
    !specified.length &&
    !/\b(?:what else|another ability|something|anything|about|other abilities|another prediction)\b/.test(line)
  )
    return { kind: 'uncertain', text: 'I don’t have enough examples of that ability to guess.' };
  for (const goal of specified.length ? specified : keys) {
    // A learned answer or a contradictory inheritance chain is not a
    // missing observation. Do not count it as a new out-of-sample bet.
    if (own.has(goal) || resolve(book, [name, 'can', goal.slice(4), false, 'missing', '', book.day])[4] !== 'missing')
      continue;
    for (const [feature, yes] of own) {
      if (!yes || feature === goal) continue;
      const cohort = [...rows].filter(([who, row]) => who !== name && row.get(feature) && row.has(goal));
      const total = cohort.length;
      const positive = cohort.filter(([, row]) => row.get(goal)).length;
      if (total < 2 || positive === total - positive) continue;
      const note: Check = [name, 'can', goal.slice(4), positive * 2 > total, 'estimate', feature, book.day];
      if (!validCheck(note, book.day)) continue;
      const score = (Math.max(positive, total - positive) + 1) / (total + 2);
      if (!best || score > best.score) best = { note, positive, total, score };
    }
  }
  if (!best)
    return {
      kind: 'uncertain',
      text: 'I don’t have a clear comparison for ' + name + '. Can you give me another example?',
    };
  const review = open(book);
  const { note, positive, total, score } = best;
  const [hits, count] = review.score;
  const caution = Math.min(0.9, 0.68 + 0.2 * ((count - hits + 1) / (count + 2) - 0.5));
  if (score < caution)
    return {
      kind: 'uncertain',
      text: 'I’d hold off on that guess. ' + scoreLine(review) + ' I need stronger evidence.',
    };
  remember(review, note);
  review.focus = book.turns;
  review.bets = [note, ...review.bets.filter((other) => !same(other, note))].slice(0, 4);
  return {
    kind: 'forecast',
    subject: name,
    answer: note[3] ? 'yes' : 'no',
    text:
      'My guess is that ' +
      readable(note) +
      '. Of ' +
      total +
      ' other examples matching “' +
      trait(note[5]) +
      '”, ' +
      positive +
      ' can ' +
      note[2] +
      '. Does that hold here?',
  };
}
export function review15(book: Notebook, line: string): Thought | undefined {
  const query = trim(line).replace(
    /^(?:(?:hey|so|ok|okay|huh|wait|actually|yeah|yo|well|nah|no|dude|man|but|and)[, ]+)+/,
    '',
  );
  if (
    /^(?:(?:can you |try to )?(?:predict|take a guess|make a prediction|guess (?:whether|what else|if|something about))\b|what else (?:might|could) .+ (?:do|be able to)$)/.test(
      query,
    )
  )
    return forecast(book, query, samples(book));
  const review = book.review;
  const last = review?.last;
  const related = !!review && review.focus !== undefined && review.focus + 1 === book.turns;
  const challenge =
    /^(?:that(?:'s| is| was) (?:wrong|incorrect|not right|false)|you(?:'re| are| were) wrong|i (?:don't think so|disagree)|wrong|nope[,]? wrong|i doubt that)$/.test(
      query,
    );
  // Disagreement is feedback. Never let the fact learner turn it into
  // an assertion such as "the sparrow is wrong" when context is stale.
  if (challenge && (!related || !last || book.day - last[6] > 180))
    return { kind: 'challenge', text: 'Which part should I check? Could you give me the correction?' };
  if (!review) return;
  if (
    /^(?:how (?:accurate|often|good|reliable).*?(?:predictions|guesses|right|wrong|guessing|you been)|what(?:'s| is) your (?:track record|hit rate|prediction record)|how did your predictions do)$/.test(
      query,
    )
  )
    return { kind: 'calibration', text: scoreLine(review) };
  if (
    /^(?:what (?:changed|made you change your mind|did you get wrong)|why (?:the change|did you (?:change your mind|say that (?:before|earlier)|think that|change your answer))|how did you get that wrong|where did you go wrong|explain your (?:mistake|correction))$/.test(
      query,
    ) &&
    review.changed &&
    ((related && last && same(last, review.changed[1]) && last[3] === review.changed[1][3]) ||
      /mistake|correction|did you get wrong/.test(query))
  ) {
    if (related && last && same(last, review.changed[1])) review.focus = book.turns;
    return { kind: 'revision', text: explain(review.changed) };
  }
  if (!related || !last || book.day - last[6] > 180) return;
  if (challenge) {
    review.focus = book.turns;
    review.challenged = true;
    return { kind: 'challenge', text: 'Let’s check that. I had “' + readable(last) + '”. What should I change?' };
  }
  if (
    /^(?:(?:are )?you (?:really )?sure(?: about that)?|how (?:sure|certain|confident) (?:are you|is that)(?: about (?:that|this|it))?|what makes you (?:think|say) that|how do you know that|is that a guess|why do you (?:believe|think) that|what(?:'s| is) your evidence|what are you basing that on|check (?:that|your answer) again|double[- ]check that|are you guessing)$/.test(
      query,
    )
  ) {
    review.focus = book.turns;
    return { kind: 'confidence', text: confidence(review, last) };
  }
  return;
}
function extract(book: Notebook, result: Thought): Check | undefined {
  const name = result.subject;
  if (!name || !result.answer || !['recall', 'detail', 'answer'].includes(result.kind) || result.source !== undefined)
    return;
  const [relation, object] = book.facts.last ?? [];
  const polar = result.answer === 'yes' || result.answer === 'no';
  const row = facts12(book).find(
    (item) =>
      item.subject === name &&
      !item.retired &&
      item.source === undefined &&
      item.object === (polar ? object : result.answer) &&
      item.relation !== 'message' &&
      (!polar || relation === 'is' || item.relation === relation),
  );
  const key =
    result.kind === 'answer' && relation && object && !row && (polar || object === result.answer)
      ? [relation, singular(object)]
      : row
        ? [row.relation, row.object]
        : undefined;
  if (!key) return;
  const note: Check = [name, key[0]!, key[1]!, true, 'direct', '', book.day];
  if (!validCheck(note, book.day)) return;
  const live = resolve(book, note);
  if (
    !validCheck(live, book.day) ||
    live[4] === 'missing' ||
    (live[4] !== 'conflict' &&
      ((result.answer === 'no' && live[3]) || (result.answer === 'yes' && !live[3]) || live[2] !== note[2]))
  )
    return;
  return live;
}
export function observe15(book: Notebook, line: string, result: Thought): Thought {
  if (/^forget\b/.test(line)) {
    delete book.review;
    return result;
  }
  if (!book.memory12 || result.source !== undefined) return result;
  if (
    /\b(?:originally|before|earlier|previously|yesterday|used to|previous|first|original|at first|old|initially)\b/.test(
      line,
    )
  )
    return result;
  let change: Change | undefined;
  const review = book.review;
  if (review && ['detail', 'learn', 'correction', 'conflict'].includes(result.kind) && !line.includes('?')) {
    review.bets = review.bets.filter((note) => {
      const outcome = resolve(book, note);
      if (outcome[4] !== 'direct' || outcome[6] < note[6] || !validCheck(outcome, book.day)) return true;
      if (review.score[1] < 10000000) {
        review.score[1]++;
        if (outcome[3] === note[3]) review.score[0]++;
      }
      if (outcome[3] !== note[3]) change = [note, outcome];
      if ((review.last && same(note, review.last)) || result.subject === outcome[0]) {
        remember(review, outcome);
        delete review.challenged;
        review.focus = book.turns;
      }
      return false;
    });
    const last = review.last;
    if (last && last[4] !== 'estimate') {
      const live = resolve(book, last);
      if (
        review.challenged &&
        validCheck(live, book.day) &&
        live[4] === 'direct' &&
        live[6] === book.day &&
        result.subject === live[0] &&
        hit(line, live[2]) &&
        /^(?:no[, ]+|actually[, ]+|correction[,: ]+|i meant )/.test(line)
      ) {
        delete review.challenged;
        review.focus = book.turns;
        remember(review, live);
      }
      if (
        validCheck(live, book.day) &&
        live[4] !== 'missing' &&
        (live[3] !== last[3] || live[2] !== last[2] || live[4] !== last[4])
      ) {
        if (live[3] !== last[3] || live[2] !== last[2] || live[4] === 'conflict') change = [last, live];
        remember(review, live);
      }
    }
    if (change) {
      change[1] = [...change[1]];
      change[1][6] = book.day;
      review.changed = change;
      remember(review, change[1]);
      review.focus = book.turns;
      const words = explain(change);
      if (words.length <= 230) return { ...result, text: words };
    }
  }
  const note = extract(book, result);
  if (note) {
    remember(open(book), note);
    open(book).focus = book.turns;
    if (note[4] === 'conflict') return { kind: 'uncertain', subject: note[0], text: confidence(open(book), note) };
    if (book.review?.challenged)
      return { ...result, text: 'You disputed that earlier. Can we check whether ' + readable(note) + '?' };
  }
  return result;
}
export function reviewNotes(book: Notebook): string[] {
  const review = book.review;
  if (!review) return [];
  return [
    ...(review.last ? [cap(readable(review.last)) + ' · ' + review.last[4]] : []),
    ...(review.changed ? [explain(review.changed)] : []),
    ...(review.score[1] ? [scoreLine(review)] : []),
  ];
}
