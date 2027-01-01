import type { Notebook, Thought } from '../commandOpen.ts';
import { ago, cap, trim, bare, mentions } from './schema.ts';
import { cleanLine } from '../../../shared/chat.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';
import { learn12, point12, focus12, facts12, messageFor, fit12, type Fact, type Claim } from './memory12.ts';
import { extract12 } from './learn12.ts';
import { answer12 } from './ask12.ts';
import { observed12, placed12, spatial12 } from './spatial12.ts';
import { forbidden, authority, pendingValue } from './privacy12.ts';

const valid = (text: string) => !!cleanLine(text) && !refusalForLine(foldedLine(text));
const asking =
  /^(?:(?:ok|so|well|then|hey|please|and|but|actually|wait|again)[, ]+)*(?:what|where|when|which|who|why|whose|would|is|are|do|does|did|if|how|can|could|was|were|remind|tell|give me|any idea|remember|have you|has|will)\b/;
const reference =
  /^(?:(?:and|so|but) )?(?:who (?:told you|said|gave you|mentioned|sent|reported)(?: (?:that|this|it|the message))?|where did you (?:hear|learn|get) (?:it|that|this)(?: from)?|what(?:'s| is) your source|how do you know|when did (?:we discuss|you learn|i tell you) (?:this|that|it))$/;
const slotNames: Record<string, string> = {
  color: 'color',
  colour: 'color',
  material: 'material',
  inventor: 'inventor',
  owner: 'owner',
  location: 'location',
  seller: 'seller',
  price: 'price',
  cargo: 'cargo',
  maker: 'maker',
  shape: 'shape',
  destination: 'destination',
};
const questionOf = (relation: string, subject: string) =>
  relation === 'material'
    ? 'What is the ' + subject + ' made of?'
    : relation === 'location'
      ? 'Where is the ' + subject + '?'
      : 'What is the ' + subject + '’s ' + relation + '?';

function cite(fact: Fact, today: number): Thought {
  const author = fact.source === undefined ? 'You told me' : 'I heard it from another commander';
  return {
    kind: 'recall',
    text: author + ' ' + ago(today, fact.day) + '.',
    subject: fact.subject,
    ...(fact.source !== undefined && { source: fact.source }),
  };
}
function memo(book: Notebook, line: string): Thought | undefined {
  const send = messageFor(line);
  if (send !== undefined) {
    if (!send || !learn12(book, [send]))
      return { kind: 'clarify', text: 'Give me one short, nonpersonal fact for the crew.' };
    return {
      kind: 'dispatch',
      text: 'I’ve noted that for a wingmate. ' + cap(send.subject) + ' is ' + send.object + '.',
      subject: send.subject,
    };
  }
  const query = trim(line)
    .replace(/^(?:(?:hi|hey|hello|yo|ok|okay|cool|nice|thanks|thank you)[ ,.!]+)+/, '')
    .replace(/ again$/, '');
  // The first sentence can name a memo and the second ask for its contents.
  // Split only a complete readback or citation request. Other questions must
  // never borrow the memo's subject or fall back to unrelated mail.
  const clauses = query.split(/[.!?]+ +/);
  const tail = clauses.at(-1)!;
  const read =
    /^(?:what (?:does|did) (?:it|that|the (?:note|message|memo)) say|(?:tell|give|show) me (?:the|my|any) (?:messages?|notes?|memos?)|(?:can you |could you |please )?read (?:it|that)(?: back)?(?: to me)?)$/;
  const sender = /^who (?:sent|wrote|left|passed|relayed) (?:it|that|the (?:message|memo|note))$/;
  const split = clauses.length === 2 && (read.test(tail) || sender.test(tail));
  if (clauses.length > 1 && !split) return;
  const request = split ? clauses[0]! : query;
  const direct =
    /\b(?:notes?|memos?|messages?|word from|word about|relayed|pass(?:ed)? (?:it |this )?(?:on|along)|told you by)\b/.test(
      request,
    );
  if (split ? !direct : !asking.test(query) && !line.includes('?')) return;
  const mailbox =
    /^(?:what(?:'s| was| is)|(?:do|did) you (?:have|get)|have (?:you|i) (?:got|any)|(?:are|is|was) there|any|got) (?:a |the |my |that |any )?(?:messages?|notes?|memos?)(?: for me)?$/;
  const facts = facts12(book);
  const all = facts.filter((fact) => fact.relation === 'message' && !fact.retired);
  // A subject mention is not a request for every piece of mail about it.
  const source = split
    ? sender.test(tail)
    : /^(?:who (?:told|said|gave|reported|sent|shared|passed|relayed|wrote|left)|where did you hear)/.test(request);
  const named = /\b(?:about|for|on|concerning|regarding) (.+)$/.exec(request)?.[1];
  const titled = read.test(request)
    ? undefined
    : /^what (?:does|did) (?:the |that |my )?(.+) (?:memo|note|message) say$/.exec(request)?.[1];
  const implicit = /^(?:what|who)(?:'s| is| was| are| were) (.+)$/.exec(request)?.[1];
  const topic = mailbox.test(request)
    ? undefined
    : direct || source
      ? (named?.replace(/ say$/, '') ?? titled)
      : implicit;
  if (!topic && (!direct || !(read.test(request) || sender.test(request) || mailbox.test(request)))) return;
  const matched = mentions(
    request,
    all.map((fact) => fact.subject),
  );
  if (matched.length > 1) return;
  if (topic) {
    const name = matched[0];
    if (!name || ![name, name + 's', name + 'es', name.replace(/y$/, 'ies')].includes(bare(topic))) {
      if (all.length && /\b(?:message|memo|note)s? (?:about|regarding|concerning)\b/.test(request))
        return { kind: 'clarify', text: 'I can’t match that to a single message. What was the subject?' };
      return;
    }
  }
  if (!all.length) return;
  const item = matched.length
    ? all.find((fact) => fact.subject === matched[0])
    : (all.find((fact) => fact.subject === focus12(book)) ?? all[0]);
  if (!item || (!direct && item.source === undefined)) return;
  const alternatives = all.filter((x) => x.subject === item.subject && x.object !== item.object);
  if (alternatives.length)
    return {
      kind: 'uncertain',
      text: 'I have conflicting messages about ' + item.subject + '. Which one should I use?',
    };
  point12(book, item.subject, facts.indexOf(item));
  if (source) return cite(item, book.day);
  return {
    kind: 'recall',
    subject: item.subject,
    text:
      (item.source === undefined ? 'You left this message. ' : 'I heard this from another commander. ') +
      cap(item.subject) +
      ' is ' +
      item.object +
      '.',
    ...(item.source !== undefined && { source: item.source }),
  };
}
export function special12(book: Notebook, line: string): Thought | undefined {
  if (!valid(line)) return;
  const query = trim(line);
  if (
    /\b(?:crew|team|wingmate|squad|pilot|commander|message|memo|note|tell|pass)\b/.test(query) ||
    book.memory12?.rows.some((row) => row[1] === 'message')
  ) {
    const result = memo(book, line);
    if (result) return result;
  }
  const memory = book.memory12;
  if (!memory) return;
  const last = facts12(book)[memory.last];
  if (last && focus12(book) && reference.test(query) && last.relation === 'message') return cite(last, book.day);
  const pending = memory.pending;
  if (
    !pending ||
    pending[3] + 1 !== book.turns ||
    book.day - pending[2] > 2 ||
    line.includes('?') ||
    forbidden.test(query) ||
    authority.test(query)
  )
    return;
  const [subject, relation] = pending;
  const value = pendingValue(query, relation);
  if (!value) return;
  const claim = { subject, relation, object: value, correction: true };
  if (learn12(book, [claim])) {
    placed12(book, [claim], line);
    return {
      kind: 'detail',
      subject,
      text: 'Got it. I’ll remember ' + value + ' as the ' + relation + ' of the ' + subject + '.',
    };
  }
  return;
}

function recall(book: Notebook, query: string, previous: Thought, focus: string) {
  const facts = facts12(book);
  const last = facts[book.memory12?.last ?? -1];
  if (
    last &&
    focus &&
    reference.test(trim(query)) &&
    previous.source === undefined &&
    !['mechanism', 'analogy', 'idea'].includes(previous.kind) &&
    book.domain !== 'concept'
  )
    return cite(last, book.day);
  if (!facts.length) return;
  const evidence = facts.filter((fact) => fact.relation !== 'message');
  if (!evidence.length) return;
  const answer = answer12(query, focus, evidence, book.day);
  if (!answer || !valid(answer.text)) return;
  const item = answer.fact;
  const idx = item ? facts.indexOf(item) : -1;
  const subject = answer.subject ?? item?.subject;
  if (subject) point12(book, subject, idx);
  if (item && !answer.uncertain && book.memory12) delete book.memory12.pending;
  return {
    kind: answer.uncertain ? 'uncertain' : 'recall',
    text: answer.text,
    ...(subject && { subject }),
    ...(item && { answer: answer.verdict ?? item.object }),
    ...(item?.source !== undefined && { source: item.source }),
  };
}

function collect(book: Notebook, line: string, focus: string): Claim[] {
  if (forbidden.test(line) || authority.test(line) || /^(?:if|when i say|by .+ i mean|let's|what if)\b/.test(line))
    return [];
  const familiar = [...new Set(facts12(book).map((fact) => fact.subject))];
  return extract12(line, focus, familiar).filter((claim) => claim.relation !== 'message');
}
// A detail can be parsed as a concept on one turn and as a typed value on
// another. Retire only copies of that exact obsolete assertion. In particular,
// preserve unrelated traits and any signed retraction used for concept sharing.
function reconcile(book: Notebook, claims: Claim[]) {
  const recorded = facts12(book);
  const expired = recorded.filter(
    (old) =>
      old.retired &&
      !old.negative &&
      claims.some((claim) => claim.subject === old.subject && claim.relation === old.relation) &&
      !recorded.some(
        (active) =>
          !active.retired &&
          !active.negative &&
          active.subject === old.subject &&
          active.relation === old.relation &&
          active.object === old.object,
      ),
  );
  if (!expired.length) return;
  book.facts.facts = book.facts.facts.filter(
    ([subject, relation, object, negative]) =>
      negative ||
      !expired.some(
        (old) =>
          old.subject === subject &&
          old.object === object &&
          (relation === old.relation ||
            (relation === 'is' && ['color', 'shape', 'size', 'material', 'location'].includes(old.relation))),
      ),
  );
  if (book.details) {
    book.details.rows = book.details.rows.filter(
      ([subject, relation, object]) =>
        !expired.some((old) => old.subject === subject && old.object === object && old.relation === relation),
    );
    if (!book.details.rows.length) delete book.details;
  }
}
export function enrich12(book: Notebook, line: string, prior: Thought): Thought {
  if (!valid(line) || authority.test(line) || prior.kind === 'private' || prior.kind === 'forgot') return prior;
  const focus = focus12(book),
    query = trim(line);
  const special = /^(?:idiom|idea|mechanism|analogy|scene|play|reflect|revisit|creative|identity|world)/.test(
    prior.kind,
  );
  if (special || book.extra11?.play.active) {
    observed12(book, prior.kind);
    return prior;
  }
  const know = collect(book, line, focus);
  const stored = know.length && learn12(book, know);
  if (stored) {
    reconcile(book, know);
    placed12(book, know, line);
  }
  const asked = line.includes('?') || asking.test(query);
  const keep = /^(?:learn|correction|conflict|question|source)$/.test(prior.kind);
  const historical =
    /\b(?:originally|original|before|at first|used to|formerly|initially|previous|last time|prior|yesterday|old|earlier|previously)\b/.test(
      query,
    );
  if (
    asked &&
    (!keep || prior.kind === 'question') &&
    !historical &&
    !reference.test(query) &&
    prior.kind !== 'answer'
  ) {
    const position = spatial12(book, query);
    if (position && valid(position.text)) return position;
  }
  if (asked && !keep && book.memory12) {
    const open =
      ['unknown', 'clarify', 'talk', 'ask', 'listen', 'memory', 'choice', 'guess', 'answerUnknown'].includes(
        prior.kind,
      ) ||
      !['answer', 'detail'].includes(prior.kind) ||
      /\b(?:don't know|don’t know|not sure|missing|could you|no idea|need more|not enough|haven't|haven’t)\b/.test(
        prior.text.toLowerCase(),
      );
    const existing = prior.kind === 'answer' && prior.answer !== undefined && !historical;
    const target = mentions(query, [...new Set(book.memory12.rows.map((row) => row[0]))]);
    const outdated = book.memory12.rows.some(
      (row) => row[4] & 2 && (target.includes(row[0]) || (!target.length && row[0] === focus)),
    );
    if (existing && (prior.answer === 'yes' || prior.answer === 'no')) return prior;
    let uncertain: Thought | undefined;
    if (open || historical || outdated || (!existing && prior.kind !== 'detail')) {
      const reply = recall(book, line, prior, focus);
      if (reply && reply.kind !== 'uncertain') return reply;
      if (open && prior.kind !== 'unknown') uncertain = reply;
    }
    if (open && target.length === 1 && !forbidden.test(query)) {
      const noun =
        /\b(color|colour|shape|material|maker|price|cargo|owner|seller|inventor|destination|location)\b/.exec(
          query,
        )?.[1] ?? (/made (?:of|from)\b/.test(query) ? 'material' : undefined);
      const slot = noun && slotNames[noun];
      if (slot && !book.memory12.rows.some((row) => row[0] === target[0] && row[1] === slot && !(row[4] & 2))) {
        book.memory12.pending = [target[0]!, slot, book.day, book.turns];
        point12(book, target[0]!);
        return { kind: 'uncertain', subject: target[0]!, text: 'I don’t know yet. ' + questionOf(slot, target[0]!) };
      }
    }
    if (uncertain) return uncertain;
  }
  if (stored && !asked && ['unknown', 'talk', 'clarify', 'ask'].includes(prior.kind)) {
    const term = book.memory12?.focus;
    if (term) return { kind: 'detail', text: 'I made a note about ' + term + '.', subject: term };
  }
  return prior;
}
export function follow12(book: Notebook, day: number) {
  const outstanding = book.memory12?.pending;
  if (!outstanding || outstanding[2] + 1 !== day || outstanding[3] !== book.turns) return;
  const text = questionOf(outstanding[1], outstanding[0]);
  if (!valid(text)) return;
  book.day = book.asked = day;
  fit12(book);
  return text;
}
