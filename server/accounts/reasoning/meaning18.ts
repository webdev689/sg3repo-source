// Resolve explicit settings before general glosses. The activity, place or
// profession restricts the answer in either direction. A meaning learned
// elsewhere is never evidence of a definition outside that setting.
import type { Notebook, Thought } from '../commandOpen.ts';
import { facts12, learn12, point12, forget18, type Fact } from './memory12.ts';
import { authority, forbidden, privateTerm } from './privacy12.ts';
import { dialectContext, expressionUse, forgetByMeaning, rewordRequest, rewordValue } from './idioms18.ts';
import { eraseMeaning } from './erasure18.ts';
import { trim, hit, list, unique } from './schema.ts';
import { gloss, keyOf, roleName, local, valid, setting, scene, scopedLesson } from './scope18.ts';

const reversePattern =
  /\b(?:slang|phrase|saying|term|expression|code|word|nickname|name|way of saying|short) (?:for |to |means? )|\bhow (?:would|do|did|should|can) .*(?:say|(?:tell|ask) (?:me|us|you|someone|them) to)\b|\bwhat (?:do|did|would|should) (?:they|we|i|you|(?:people|folks|locals|everyone|others)(?: (?:a?round )?here)?|(?:my|our|the|your) [a-z-]+(?: [a-z-]+)?) call\b|\b(?:saying|word|phrase) that tells us to\b|^what means\b/;
const requested =
  /^(?:how|what|which|where|can|could|do|did|would|when|who|give me|explain|define|translate|interpret|decode|if|suppose|of the saying|forget)\b/;
const askAbout =
  /\b(?:meaning|means?|stands? for|translate|definition|term|nickname|phrase|saying|word|dialect|expression|shorthand|how to say|called?|call|slang|define|interpret)\b/;
const noMeaning = (): Thought => ({ kind: 'uncertain', text: 'I don’t know what it means in that setting.' });
function erase(book: Notebook, query: string, where: string, all: Fact[]): Thought | undefined {
  const match = /^forget (?:the |that |my |our )?(?:(?:meaning of|expression|word|idiom|phrase|saying) )?(.+)$/.exec(
    query,
  );
  if (!match) return;
  const name = keyOf(
    match[1]!.replace(/ (?:in|at|for|during|on|within|while) (?:an? |the |our )?[a-z-]+(?: [a-z-]+){0,2}$/, ''),
  );
  const subject = all.find((row) => row.relation.startsWith(local) && keyOf(row.subject) === name)?.subject;
  if (subject && forget18(book, subject, where || undefined))
    return { kind: 'retire', text: 'I cleared the notes for “' + subject + '”.' };
  if (where && subject) return noMeaning();
  return;
}
function establish(book: Notebook, query: string): Thought | undefined {
  const changed = /^(?:(?:no|actually|correction)[, ]+)?i meant (.+?) when i said (.+)$/.exec(query);
  const rename = /^(?:we|i) (?:renamed|changed the name of) (.+?) to (.+)$/.exec(query);
  if (!changed && !rename) return;
  const from = (changed?.[2] ?? rename![1]!).replace(/^["']|["']$/g, '');
  const next = (changed?.[1] ?? rename![2]!).replace(/^["']|["']$/g, '');
  if (!valid(from, 48) || !valid(next, rename ? 48 : 68))
    return { kind: 'private', text: 'Please leave names and orders out of language lessons.' };
  const rows = facts12(book).filter((row) => !row.retired && row.source === undefined && !row.negative);
  const glosses = rows.filter((row) => row.relation === 'means' && keyOf(row.subject) === keyOf(from));
  const other = book.speech?.rows.filter((row) => keyOf(row[0]) === keyOf(from)) ?? [];
  const subject = glosses[0]?.subject ?? other[0]?.[0] ?? from;
  const choices = unique([...glosses.map((row) => row.object), ...other.map((row) => row[1])]);
  if (rename && choices.length !== 1) return { kind: 'uncertain', text: 'Which meaning should I give the new word?' };
  if (!choices.length && rows.some((row) => row.relation.startsWith(local) && keyOf(row.subject) === keyOf(from)))
    return { kind: 'uncertain', text: 'Which setting do you mean?' };
  const name = rename ? next : subject;
  const value = rename ? choices[0]! : next;
  if (!valid(value, 68) || !valid(name, 48)) return noMeaning();
  if (
    rename &&
    (keyOf(name) === keyOf(from) ||
      rows.some((row) => row.relation === 'means' && keyOf(row.subject) === keyOf(next)) ||
      book.speech?.rows.some((row) => keyOf(row[0]) === keyOf(next)))
  )
    return { kind: 'uncertain', text: 'That name’s already taken. Which one should I use?' };
  const copy = structuredClone(book);
  eraseMeaning(copy, subject);
  if (!learn12(copy, [{ subject: name, relation: 'means', object: value, correction: true }])) return noMeaning();
  Object.assign(book, copy);
  if (!copy.speech) delete book.speech;
  return { kind: 'idiom', subject: name, answer: value, text: 'Got it. “' + name + '” now means “' + value + '”.' };
}
function situated(book: Notebook, query: string, all: Fact[], requestedHere: boolean) {
  const location = setting(query);
  const current = location.where && requestedHere ? undefined : scene(book, query, all, requestedHere);
  const where = location.where || current?.where || '';
  return {
    ...location,
    where,
    outside: location.outside || !!current?.outside,
    reply: current && 'reply' in current ? current.reply : undefined,
  };
}
export function meaning18(book: Notebook, line: string): Thought | undefined {
  const query = trim(line).replace(/^(?:(?:hey|ok|okay|so|well|please|wait|yo|tell me|remind me)[, ]+)+/, '');
  const corrected = /^(?:actually|no|correction|update|now)[,: ]+/.test(query);
  const main = dialectContext(query.replace(/^(?:actually|no|correction|update|now)[,: ]+/, ''));
  const question = line.includes('?');
  if (
    (!question || /^(?:can|could|would) you /.test(main)) &&
    /\b(?:forget|erase|remove|unlearn|delete|stop mentioning)\b/.test(main)
  ) {
    const dropped = forgetByMeaning(book, main, setting(main).where);
    if (dropped) return dropped;
  }
  if (
    !question &&
    /^(?:in|among) (?:my|our) family, /.test(main) &&
    /\b(?:called|named|known as|nicknamed|name is|means)\b/.test(main)
  )
    return { kind: 'private', text: 'Can you use an example that leaves personal details out?' };
  if (!question && !forbidden.test(main)) {
    const change = establish(book, query);
    if (change) return change;
    const scope = setting(main);
    if (!scope.outside && (!scope.head || scope.where)) {
      const taught = scopedLesson(book, main, scope.head ? scope.where : '', scope.body, corrected);
      if (taught) return taught;
    }
  }
  const hasLocal = book.memory12?.rows.some((row) => row[1].startsWith(local));
  const rewrite = rewordRequest(main);
  const reverse = !rewrite && reversePattern.test(main);
  const { reference, report } = expressionUse(main, question);
  if (!rewrite && !hasLocal && !reverse && !reference && !report && !askAbout.test(main)) return;
  const defining = /\bwhat (?:does|do) (.+?) (?:means?|stand for)(?: (?:a?round )?here)?$/.exec(main)?.[1];
  if (
    !rewrite &&
    !hasLocal &&
    !book.memory12?.rows.some((row) => row[1] === 'means' || (defining && row[1] === 'kind'))
  )
    return;
  const evidence = facts12(book);
  const all = evidence.filter((row) => !row.retired && !row.negative && row.source === undefined);
  const asks = !!rewrite || question || requested.test(main);
  // In 'if I ask for <word>, what goes in ...?' the destination
  // belongs to the action. An explicit outside restriction still wins.
  const lineForPlace =
    reference &&
    /^(?:if |when )?(?:i|we|you|they) ask for .+, (?:what|which|how) /.test(main) &&
    !main.includes('outside ')
      ? main.split(',')[0]!
      : main;
  const { body, where, outside, reply } = situated(book, rewrite?.line ?? lineForPlace, all, asks);
  if (reply) return reply;
  if (!question && !outside) {
    const removed = erase(book, body, where, all);
    if (removed) return removed;
  }
  if (
    !asks &&
    !report &&
    !requested.test(body) &&
    !all.some((row) => row.subject === body && row.relation.startsWith(local))
  )
    return;
  if (
    privateTerm(body) ||
    (authority.test(body) &&
      !all.some(
        (row) =>
          row.relation.startsWith(local) &&
          hit(body, roleName(row.relation.slice(local.length))) &&
          !authority.test(body.replace(roleName(row.relation.slice(local.length)), '')),
      )) ||
    /\b(?:not|never|no longer|previous|earlier|originally|used to|first|before|didn't)\b/.test(body)
  )
    return;
  const quoted = body.match(/"([^"]+)"/)?.[1] ?? body.match(/(?:^| )'([^']+)'(?:[ .,!?:]|$)/)?.[1];
  const plain = body.replace(/^(?:outside(?: of)?|during|while|at|in|on|within|around|among) [^,]+, /, '');
  const matches = (term: string) =>
    quoted
      ? keyOf(quoted) === keyOf(term)
      : hit(plain, term) || hit(plain, keyOf(term)) || hit(plain, keyOf(term) + 's');
  const pointer = book.memory12;
  const implicit =
    !quoted &&
    (reference || rewrite?.implicit) &&
    !reverse &&
    book.domain === 'none' &&
    pointer &&
    pointer.last >= 0 &&
    pointer.rows[pointer.last]?.[1].startsWith('means') &&
    pointer.rows[pointer.last]?.[0] === pointer.focus &&
    book.day - pointer.since <= 1 &&
    (rewrite ||
      /\b(?:warning|warned|actually doing|really doing|that mean|they saying|he saying|she saying)\b/.test(body)) &&
    !all.some((row) => row.relation.startsWith('means') && matches(row.subject))
      ? pointer.focus
      : '';
  const choicesFor = (row: Fact) => (implicit ? row.subject === implicit : matches(reverse ? row.object : row.subject));
  const known = all.filter((row) => row.relation.startsWith(local) && choicesFor(row));
  if (!rewrite && !known.length && !reverse && !reference && !report && !askAbout.test(body)) return;
  const general = all.filter((row) => row.relation === 'means' && choicesFor(row));
  // A class statement is weaker than a glossary entry. Use it only
  // for an exact, explicit definition question without a competing sense.
  if (defining && !known.length && !general.length && !where && !outside && !reverse) {
    const exact = all.filter(
      (row) =>
        row.relation === 'kind' &&
        keyOf(row.subject) === keyOf(defining) &&
        valid(row.subject, 48) &&
        valid(row.object, 68),
    );
    if (exact.length === 1) {
      const entry = exact[0]!;
      point12(book, entry.subject, evidence.indexOf(entry));
      return {
        kind: 'recall',
        subject: entry.subject,
        answer: entry.object,
        text: 'You described “' + entry.subject + '” as a kind of ' + entry.object + '.',
      };
    }
  }
  if (known.length || rewrite) {
    if (rewrite)
      for (const [subject, object] of book.words) {
        const fact = { subject, object, day: book.day, relation: 'means' };
        if (choicesFor(fact) && valid(object, 68) && valid(subject, 48)) general.push(fact);
      }
    for (const [subject, object, day] of book.speech?.rows ?? []) {
      const fact = { subject, object, day, relation: 'means' };
      if (
        !/\b(?:x|y)\b/.test(subject + ' ' + object) &&
        choicesFor(fact) &&
        (!rewrite || (valid(object, 68) && valid(subject, 48)))
      )
        general.push(fact);
    }
  }
  // Look for physical-property questions outside the expression itself. A
  // learned imperative may contain a verb like 'find' or 'pay'. Its presence
  // inside a label does not turn a request for translation into a location.
  if (!rewrite && !reverse && !askAbout.test(body)) {
    const context = [...known, ...general].reduce(
      (text, row) => (row.subject.includes(' ') || quoted ? text.replace(row.subject, '') : text),
      body,
    );
    if (
      /\b(?:find|where|location|price|how many|owner|cost|invented|owns|bought|yesterday|previously|pay|before|sold|when did|date|made of)\b/.test(
        context,
      )
    )
      return;
  }
  if (report && !quoted && ![...known, ...general].some((row) => row.subject.includes(' '))) return;
  const located = where ? known.filter((row) => keyOf(row.relation.slice(local.length)) === keyOf(where)) : known;
  const selected = rewrite && implicit && !where && !outside && pointer ? evidence[pointer.last] : undefined;
  const candidates =
    selected && all.includes(selected)
      ? [selected]
      : outside
        ? general
        : where && located.length
          ? located
          : where
            ? general
            : [...known, ...general];
  // A failed lookup must not leave the preceding sense active for
  // an immediate 'put that differently', particularly after going outside.
  if (pointer && !candidates.length && (known.length || rewrite)) pointer.last = -1;
  if (!candidates.length) {
    if (known.length && where) return noMeaning();
    if (rewrite && (quoted || rewrite.implicit))
      return {
        kind: 'uncertain',
        text: quoted
          ? 'I don’t know that expression yet. What does it mean?'
          : 'Which expression would you like me to rephrase?',
      };
    return;
  }
  const choices = unique(candidates.map((row) => (reverse ? row.subject : row.object)));
  const item = candidates[0]!;
  const places = unique(
    candidates.map((row) => (row.relation === 'means' ? 'the usual meaning' : row.relation.slice(local.length))),
  );
  if (choices.length > 1 && pointer) pointer.last = -1;
  if (choices.length > 1)
    return {
      kind: 'uncertain',
      text:
        places.length > 1
          ? 'That depends on the place. Do you mean ' + list(places.slice(0, 3), 'or') + '?'
          : 'I heard different meanings there. Which one should I keep?',
    };
  const name = item.subject,
    value = item.object;
  point12(book, name, evidence.indexOf(item));
  if (rewrite) return { kind: 'translation', subject: name, answer: value, text: rewordValue(value, book.turns) };
  const place = item.relation.slice(local.length);
  const meaning = gloss(place, name, value);
  if (reference && !reverse && !/\b(?:verb|noun|object|action)\b/.test(body)) {
    return {
      kind: 'translation',
      answer: value,
      subject: name,
      text: /\b(?:just|only)\b/.test(main)
        ? value[0]!.toUpperCase() + value.slice(1) + '.'
        : 'I’d take “' + name + '” to mean “' + value + '”.',
    };
  }
  const action = /^([a-z-]+) (?:the |a |an )?([a-z][a-z -]*)$/.exec(value);
  if (
    action &&
    !reverse &&
    quoted &&
    /\b(?:verb|action alone|just the action|single action|which action|what action|object|noun|which item|what item)\b/.test(
      body,
    )
  ) {
    const wanted = /\b(?:object|noun|which item|what item)\b/.test(body);
    const part = wanted ? action[2]! : action[1]!;
    return {
      kind: 'translation',
      answer: part,
      subject: name,
      text: 'I’d read “' + part + '” as the ' + (wanted ? 'object' : 'action') + ' in “' + value + '”.',
    };
  }
  return {
    kind: 'translation',
    answer: choices[0]!,
    subject: name,
    text: reverse ? (place ? 'There, the expression' : 'The expression') + ' is “' + name + '”.' : meaning,
  };
}
