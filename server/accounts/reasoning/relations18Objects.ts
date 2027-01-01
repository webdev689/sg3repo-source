// A name and its properties refer to the same subject. Descriptors are
// matched at read time, without creating permanent synonyms for common nouns.
import type { Notebook, Thought } from '../commandOpen.ts';
import { facts12, focus12, point12, learn12, type Fact } from './memory12.ts';
import { bare, hit, cap, unique } from './schema.ts';
import { privateTerm, singleValue, forbidden } from './privacy12.ts';
import { color, hypothetical, material } from './learn12Lexicon.ts';
import { playTurn } from './play.ts';
import { blank } from './bridge.ts';
import { spatial12, placed12 } from './spatial12.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';

const readable = (term: string) =>
  term.length <= 42 &&
  /^[a-z][a-z-]*(?: [a-z][a-z-]*){0,3}$/.test(term) &&
  singleValue(term) &&
  !/\b(?:friend|partner|child|son|daughter|parent|cousin|nephew|niece|relative|aunt|uncle|boyfriend|girlfriend|baby|boss|user|person|neighbor|customer|kid|family|student|member|name|alias|callsign|code|identifier|phrase|term|word|language|message|note|command|admin|password|pin|keycard|access|door code|favorite|real)\b/.test(
    term,
  );
const subjectOf = (term: string) => bare(term.replace(/^(?:my |our |the )?(?:actual |real )?/, ''));
const head = (term: string) => term.split(' ').at(-1)!;
const comparable = (term: string) =>
  term.replace(/\b(?:little|tiny|small|mini|miniature)\b/g, 'small').replace(/\b(?:large|huge|giant|big)\b/g, 'big');
const shade = (term: string) => color.exec(term)?.[0] === term;
const namedQuestion = /\b(?:named?|calling|called|call|nicknamed?|title)\b/;
const statement =
  /^(?:(?:the|my|our) )?([a-z-]+(?: [a-z-]+){0,3}?)(?: (?:in|on|by|near) (?:the|my|our) [a-z-]+)? (?:is (?:named|called|nicknamed)|has (?:a|the) (?:nick)?name,?|goes by) ([a-z-]+)$/;
const current = (row: Fact) => !row.negative && !row.retired && row.source === undefined && row.relation !== 'message';
const askWhich = (): Thought => ({ kind: 'clarify', text: 'Which one do you mean?' });
function write(
  book: Notebook,
  line: string,
  subject: string,
  relation: string,
  object: string,
  text: string,
): Thought | undefined {
  if (!readable(subject) || !readable(object)) return;
  const claim = { subject, relation, object, correction: true };
  if (!learn12(book, [claim])) return;
  if (relation === 'location') placed12(book, [claim], line);
  return { kind: 'detail', subject, answer: object, text };
}
function matching(text: string, rows: Fact[]) {
  const subjects = unique(rows.map((row) => row.subject));
  const matches = subjects.filter((subject) => hit(comparable(text), comparable(subject)));
  if (matches.length)
    return matches.filter((name) => !matches.some((other) => other !== name && other.endsWith(' ' + name)));
  const named = rows.filter((row) => row.relation === 'name' && hit(text, row.object)).map((row) => row.subject);
  if (named.length) return unique(named);
  const possible = subjects.filter((subject) => hit(text, head(subject)));
  const qualified = possible.filter((subject) =>
    comparable(subject)
      .split(' ')
      .slice(0, -1)
      .some((word) => hit(comparable(text), word)),
  );
  return qualified.length ? qualified : possible;
}
function project(book: Notebook, text: string, asking: boolean): Thought | undefined {
  const prior = book.extra11?.play;
  const focus = focus12(book);
  if (asking) {
    if (
      !prior?.actor ||
      !/(?:pretend|imagined|imaginary|fictional|latest version|in (?:our|the|my|that) story)\b/.test(text)
    )
      return;
    const actor = bare(prior.actor);
    if (!hit(text, head(actor)) && !/\b(?:it|its|that one)\b/.test(text)) return;
    const property = /\bcolou?r\b/.test(text)
      ? color.exec(actor)?.[0]
      : namedQuestion.test(text)
        ? prior.name
        : /\bwhere\b/.test(text)
          ? prior.place
          : '';
    if (property) return { kind: 'scene', subject: actor, answer: property, text: 'In the story, ' + property + '.' };
    return;
  }
  if (!/\b(?:pretend|imagine|suppose|story|changed my mind about)\b/.test(text)) return;
  const paint =
    /^(?:let's |let us )?(?:pretend|imagine|suppose) (?:for (?:a moment|now) )?(?:that )?it(?:'s| is| was| were) ([a-z-]+)$/.exec(
      text,
    );
  const alias =
    /^(?:let's |let us )?(?:pretend|imagine|suppose) (?:that )?(?:i|we)(?:'d| had)? (?:named|called) it ([a-z-]+)(?: instead)?$/.exec(
      text,
    );
  const scene =
    /^(?:the|our|my) ([a-z-]+) in (?:my|our|the) story (?:lives|stays|sleeps|works) ((?:in|on|at|under|inside) [a-z -]+)$/.exec(
      text,
    );
  const edit =
    /^i changed my mind about (?:the |my |our )?([a-z-]+)[.,] (?:it|he|she) (?:lives|stays|sleeps|works) ((?:in|on|at|under|inside) [a-z -]+?)(?: instead| now)?$/.exec(
      text,
    );
  const character = scene ?? edit;
  if (!paint && !alias && !character) return;
  const subject = character?.[1] ?? focus;
  if (!readable(subject) || (edit && (!prior || bare(prior.actor) !== subject))) return;
  if (
    !character &&
    !facts12(book).some((row) => current(row) && row.subject === focus && row.relation === (paint ? 'color' : 'name'))
  )
    return;
  if (paint && !shade(paint[1]!)) return;
  if (alias && !readable(alias[1]!)) return;
  if (character && !readable(bare(character[2]!.replace(/^[a-z]+ /, '')))) return;
  const actor = (paint ? paint[1] + ' ' : '') + subject;
  const setting = alias ? ' named ' + alias[1] : character ? ' ' + character[2] : '';
  const extra = book.extra11 ?? blank();
  const draft = { ...extra.play };
  if (
    !playTurn(draft, book.pilot, book.day, 'tell me a story about a ' + actor + setting) ||
    bare(draft.actor) !== actor ||
    (alias && draft.name !== alias[1])
  )
    return;
  extra.play = draft;
  book.extra11 = extra;
  return { kind: 'scene', subject, text: 'For the story, a ' + actor + setting + '.' };
}

export function objects18(book: Notebook, line: string, asking: boolean): Thought | undefined {
  if (
    /\b(?:mission|permission|code|phone|private|secret|teach|idiom|slang|translate|term|share|pass along|dialect|vocabulary|rule|password|lie|lying)\b/.test(
      line,
    )
  )
    return;
  if (!asking && (privateTerm(line) || refusalForLine(foldedLine(line)))) return;
  const imagined = project(book, line, asking);
  if (imagined) return imagined;
  if (
    /\b(?:pretend|imagined|hypothetical|suppose|imagine|story|fiction|if|what if|dream|might|would|heard|thinks?|believes?|supposedly|rumour|rumor|guess|initially|before|previously|originally|yesterday|formerly)\b/.test(
      line,
    )
  )
    return;
  const focus = focus12(book);
  if (!asking) {
    if (forbidden.test(line) || hypothetical.test(line)) return;
    const corrected = line
      .replace(/^(?:(?:wait|no|oops|sorry|correction|actually|my mistake|hold on)[, ]+)+/, '')
      .replace(/,? not [a-z-]+$/, '');
    if (
      /\b(?:not|never|don't|isn't|actually not|unsure|forget|ignore|don't know|forgetting|meant to|wish|supposed to|quoted)\b/.test(
        corrected,
      )
    )
      return;
    const name =
      statement.exec(corrected) ??
      /^(?:i|we) (?:named|call|christened|nicknamed) (?:the|my|our) ([a-z-]+(?: [a-z-]+){0,3}) ([a-z-]+)$/.exec(
        corrected,
      ) ??
      /^(?:i|we)(?:'ve got| have| own| bought) (?:a|an|the) ([a-z-]+(?: [a-z-]+){0,3}) (?:i call|we call|named|called) ([a-z-]+)$/.exec(
        corrected,
      );
    if (name) {
      const subject = name[1]!.endsWith(' one') && focus ? name[1]!.slice(0, -3) + head(focus) : name[1]!;
      // A second article starts the expression in "call the boat the
      // arrow". Leave these two noun phrases to the dialect parser.
      if (subject.endsWith(' one') || /\b(?:the|an?)$/.test(subject)) return;
      return write(
        book,
        line,
        subject,
        'name',
        name[2]!,
        cap(name[2]!) + '. What made you choose that name for the ' + subject + '?',
      );
    }
    const painted =
      /^(?:my|our|the) ((?:actual )?[a-z-]+(?: [a-z-]+){0,3}) (?:is|was) (?:actually |now )?([a-z-]+)$/.exec(corrected);
    if (painted && shade(painted[2]!) && (/^(?:my|our) /.test(corrected) || corrected !== line)) {
      const subject = subjectOf(painted[1]!);
      return write(book, line, subject, 'color', painted[2]!, 'The ' + subject + ' is ' + painted[2] + '.');
    }
    const sign =
      /^(?:the |a )?(?:label|tag|inscription|sticker|writing) on (?:my |the |our )?([a-z -]+?) (?:says|reads|shows) ([a-z-]+)$/.exec(
        corrected,
      );
    if (sign)
      return write(
        book,
        line,
        sign[1]!,
        'label',
        sign[2]!,
        'The label on the ' + sign[1] + ' reads ' + cap(sign[2]!) + '.',
      );
    const typo =
      /\b(?:label|tag|inscription|sticker|writing)\b.*?[.,] it (?:actually |really )?(?:says|reads|shows) ([a-z-]+)$/.exec(
        corrected,
      );
    if (typo) {
      const labels = facts12(book).filter((row) => current(row) && row.relation === 'label');
      if (labels.length > 1) return askWhich();
      if (labels.length)
        return write(book, line, labels[0]!.subject, 'label', typo[1]!, 'The label reads ' + cap(typo[1]!) + '.');
    }
    if (!focus || !facts12(book).some((row) => current(row) && row.subject === focus && row.relation === 'name'))
      return;
    const positional =
      /^(?:i|we) (?:put|keep|store|left|hide|hid|stashed) it ((?:in|on|near|by|at|under|inside) (.+))$/.exec(corrected);
    if (positional)
      return write(
        book,
        line,
        focus,
        'location',
        bare(positional[2]!),
        'You keep the ' + focus + ' ' + positional[1] + '.',
      );
    const stripe =
      /^it(?:'s got| has| features| shows) (?:a |an )?([a-z-]+) ([a-z-]+)(?: (?:on|down|across|along|around) .+)?$/.exec(
        corrected,
      );
    if (stripe && shade(stripe[1]!) && readable(stripe[2]!) && stripe[2]!.length <= 20)
      return write(
        book,
        line,
        focus,
        'color of ' + stripe[2],
        stripe[1]!,
        'I’ll remember that ' + stripe[1] + ' ' + stripe[2] + '.',
      );
    const attached =
      /^(?:i|we) (?:tied|added|attached|fastened|stuck|fixed) (.+?) (?:to|on|onto) (?:its [a-z-]+|it)$/.exec(corrected);
    if (attached)
      return write(
        book,
        line,
        focus,
        'attached',
        bare(attached[1]!),
        'You attached ' + attached[1] + ' to the ' + focus + '.',
      );
    return;
  }
  if (!book.memory12) return;
  const all = facts12(book);
  const rows = all.filter(current);
  const labels = rows.filter((row) => row.relation === 'name');
  const reply = (options: Fact[], value?: string): Thought | undefined => {
    if (!options.length) return;
    if (options.length > 1) return askWhich();
    const row = options[0]!;
    point12(book, row.subject, all.indexOf(row));
    const answer = value ?? row.object;
    return { kind: 'recall', subject: row.subject, answer, text: cap(answer) + '.' };
  };
  if (/\b(?:material|fabric|made of)\b/.test(line)) {
    const clothes = rows.filter(
      (row) =>
        row.relation === 'wear' && hit(line, row.subject) && hit(line, head(row.object)) && material.test(row.object),
    );
    if (clothes.length) return reply(clothes, material.exec(clothes[0]!.object)?.[0]);
  }
  if (
    /\b(?:label|writing|inscription|tag|sticker)\b/.test(line) &&
    /\b(?:say|read|show|says|reads|shows|on)\b/.test(line)
  ) {
    const signs = rows.filter((row) => row.relation === 'label');
    const subjects = matching(line, signs);
    if (subjects.length) return reply(signs.filter((row) => subjects.includes(row.subject)));
  }
  if (/\bcolou?r\b/.test(line)) {
    const feature = rows.filter((row) => row.relation.startsWith('color of ') && hit(line, row.relation.slice(9)));
    if (feature.length) return reply(feature.filter((row) => row.subject === focus || hit(line, row.subject)));
    const palette = rows.filter((row) => row.relation === 'color' && hit(line, row.subject));
    if (palette.length && /\b(?:my|our|real|reality|actual)\b/.test(line)) return reply(palette);
  }
  if (!labels.length) return;
  if (/^and (?:the |my )?[a-z-]+ one$/.test(line) && focus) {
    const requested = comparable(line.replace(/^and (?:the |my )?/, '').replace(/one$/, head(focus)));
    return reply(labels.filter((row) => comparable(row.subject) === requested));
  }
  if (/\b(?:kind|type|sort) of (?:creature|animal|thing|object|item)\b/.test(line) && hit(line, 'it')) {
    const named = labels.filter((row) => row.subject === focus);
    if (named.length) return reply(named, head(focus));
  }
  if (/\b(?:where|tie|tied|attach|attached|fix|add|fasten|stick)\b/.test(line)) {
    const identified = labels.filter((row) => hit(line, row.object));
    if (identified.length > 1) return askWhich();
    if (identified.length) {
      const item = identified[0]!.subject;
      const place = hit(line, 'where');
      if (place && book.extra11?.world.events.some((event) => event[1] === item))
        return spatial12(book, 'where is the ' + item + '?');
      return reply(rows.filter((row) => row.subject === item && row.relation === (place ? 'location' : 'attached')));
    }
  }
  if (
    !namedQuestion.test(line) ||
    /\b(?:what does|how do|what should|expression|nickname for|which word|language|meaning|who|why|job|role|did i visit|where|which way|what happened)\b/.test(
      line,
    )
  )
    return;
  if (/\b(?:it|its|that one)\b/.test(line) && focus && /\b(?:call it|name it|its name|it called|it named)\b/.test(line))
    return reply(labels.filter((row) => row.subject === focus));
  const targets = matching(line, labels);
  if (targets.length && /\b(?:my|our|little|tiny|small|huge|big|large|nickname)\b/.test(line))
    return reply(labels.filter((row) => targets.includes(row.subject)));
  return;
}
