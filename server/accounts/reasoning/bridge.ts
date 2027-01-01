import { detailsTurn } from './details.ts';
import { reflection, reflect, validReflection, checkIn, type Reflection } from './reflect.ts';
// One active conversation per private notebook. A detour leaves the durable
// events intact, but pronouns must refer to the topic currently being discussed.
import { world, worldNotes, worldTurn, worldAsk, validWorld, type World } from './world.ts';
import { play, playNotes, playTurn, playAsk, validPlay, type Play } from './play.ts';
import { analogy, validAnalogy, structural, type Analogy } from './structure.ts';
import { lens, validLens, generalize, type Lens } from './generalize.ts';
import { trim, hit, list, cap, type BaseBook, type Reply } from './schema.ts';
import { cleanLine } from '../../../shared/chat.ts';
import { foldedLine, refusalForLine } from '../chatWords.ts';
const topics = ['off', 'reflect', 'world', 'play', 'analogy', 'lens'] as const;
type Topic = (typeof topics)[number];
export interface Extra {
  version: 1;
  reflection: Reflection;
  active: Topic;
  world: World;
  play: Play;
  analogy: Analogy;
  lens: Lens;
}
type Book = BaseBook & { extra11?: Extra };
const blank = (): Extra => ({
  version: 1,
  reflection: reflection(),
  active: 'off',
  world: world(),
  play: play(),
  analogy: analogy(),
  lens: lens(),
});
const ok = (line: string) => !!cleanLine(line) && !refusalForLine(foldedLine(line));
export function compatible(b: Book) {
  const extra = b.extra11;
  if (extra === undefined) return true;
  if (
    !extra ||
    typeof extra !== 'object' ||
    Object.keys(extra).length !== 7 ||
    !validReflection(extra.reflection, b.day) ||
    extra.version !== 1 ||
    !topics.includes(extra.active) ||
    !validWorld(extra.world) ||
    !validPlay(extra.play) ||
    !validAnalogy(extra.analogy) ||
    !validLens(extra.lens)
  )
    return false;
  return (
    [extra.play, extra.world].every((x) => (x.owner === -1 || x.owner === b.pilot) && x.day <= b.day) &&
    extra.analogy.day <= b.day &&
    extra.lens.at <= b.day &&
    extra.analogy.turn <= b.turns &&
    extra.lens.turn <= b.turns &&
    JSON.stringify(b).length <= 16000
  );
}
export function switchTopic(b: Book, next: Topic = 'off') {
  const extra = b.extra11;
  if (!extra) return;
  extra.active = next;
  if (next !== 'world')
    Object.assign(extra.world, { focus: '', item: '', agent: '', witness: '', there: '', topic: 'where' });
  if (next !== 'reflect') extra.reflection = reflection();
  if (next !== 'play') extra.play.active = false;
  if (next !== 'analogy') extra.analogy = analogy();
  if (next !== 'lens') extra.lens = lens();
}
// Account storage uses the R9 size limit. Evict old scene material before
// other people's attributed facts, a correction, or any inherited R10 claim.
export function fitBook(b: Book) {
  const extra = b.extra11;
  if ((!extra && !b.details) || JSON.stringify(b).length <= 16000) return;
  while (b.details?.rows.length && JSON.stringify(b).length > 16000) b.details.rows.pop();
  if (JSON.stringify(b).length > 16000) delete b.details;
  if (!extra) return;
  while (extra.world.events.length && JSON.stringify(b).length > 16000) extra.world.events.shift();
  if (JSON.stringify(b).length > 16000) delete b.extra11;
}
export function notes11(book: Book): string[] {
  const extra = book.extra11;
  const detailLines = (book.details?.rows ?? [])
    .slice(0, 4)
    .map(([name, key, value]) => cap(name) + ' · ' + key + ' · ' + value);
  if (!extra) return detailLines;
  const labels = extra.analogy.roots;
  const names = extra.lens.terms;
  return [
    ...(labels.length ? ['Comparing ' + list(labels) + '.'] : []),
    ...(names.length ? ['Looking at ' + list(names) + '.'] : []),
    ...detailLines,
    ...worldNotes(extra.world),
    ...playNotes(extra.play),
  ];
}
export function firstMove(book: Book, id: number, day: number) {
  const extra = book.extra11;
  if (!extra || extra.active === 'off') return;
  const copy = structuredClone(extra);
  let words: string | undefined;
  if (copy.active === 'world') words = worldAsk(copy.world, id, day);
  if (copy.active === 'reflect') words = checkIn(copy.reflection, day);
  if (copy.active === 'play') words = playAsk(copy.play, id, day);
  if (copy.active === 'lens' && copy.lens.topic && day === copy.lens.at + 1)
    words = 'Did you find a ' + copy.lens.topic + ' that can’t ' + copy.lens.property + '? That would change my guess.';
  if (copy.active === 'analogy' && copy.analogy.roots.length >= 2 && day === copy.analogy.day + 1)
    words =
      'I keep thinking about ' +
      list(copy.analogy.roots.slice(0, 2)) +
      '. Where do you think that comparison breaks down?';
  if (words && ok(words)) {
    book.extra11 = copy;
    book.day = day;
    book.asked = day;
    fitBook(book);
    return words;
  }
  return;
}
export function extend(book: Book, id: number, day: number, line: string): Reply | undefined {
  if (!ok(line)) return;
  const extra = book.extra11 ? structuredClone(book.extra11) : blank();
  const query = trim(line);
  if (/^(?:when i say|if i say|by) /.test(query) || book.words.some(([word]) => hit(query, word))) return;
  let next: Topic = 'off',
    reply: Reply | undefined;
  const take = (topic: Topic, out: Reply | undefined) => {
    if (out) {
      next = topic;
      reply = out;
    }
  };
  if (
    /^(?:what were we (?:just )?(?:talking|chatting|going on) about|where were we|what were we discussing|remind me where we left off)$/.test(
      query,
    )
  ) {
    const topic =
      extra.active === 'play'
        ? playNotes(extra.play)[0]
        : extra.active === 'world'
          ? worldNotes(extra.world)[0]
          : extra.active === 'analogy'
            ? list(extra.analogy.roots)
            : extra.active === 'lens'
              ? list(extra.lens.terms)
              : book.domain === 'concept'
                ? book.facts.focus
                : book.domain === 'mechanism'
                  ? book.mechanisms?.focus
                  : book.social.point;
    if (topic)
      take(extra.active, {
        kind: 'revisit',
        text:
          (extra.active === 'play' || extra.active === 'world'
            ? 'Here’s where we left off. '
            : 'We were talking about ') +
          topic.replace(/[.!?]$/, '') +
          '.',
      });
  }
  if (
    !reply &&
    /^(?:(?:tell me|what(?:'s| is| was)) the last (?:thing|concept|word|fact) i (?:taught|told|showed) you|what did i (?:just )?teach you|what did you (?:just )?learn from me|remind me what i taught you)$/.test(
      query,
    )
  ) {
    const last = book.facts.facts.find((fact) => !fact[5].length);
    if (last) {
      const [thing, verb, value, neg] = last;
      const action = {
        kind: neg ? 'isn’t a' : 'is a',
        is: neg ? 'isn’t' : 'is',
        can: neg ? 'can’t' : 'can',
        has: neg ? 'doesn’t have' : 'has',
        means: neg ? 'doesn’t mean' : 'means',
      }[verb];
      take('off', {
        kind: 'answer',
        text: 'The last concept I noted from you was this. ' + cap(thing) + ' ' + action + ' ' + value + '.',
      });
    }
  }
  if (!reply && extra.active !== 'play') take('reflect', reflect(extra.reflection, day, line));
  if (!reply)
    take(
      'play',
      playTurn(
        extra.play,
        id,
        day,
        line.replace(/^(?:now |so )?where['’]s (?:the |a )?(.+?)\?*$/i, (_match, subject: string) =>
          extra.play.active && extra.play.actor.endsWith(subject) ? 'where is it' : line,
        ),
      ),
    );
  if (!reply && extra.active === 'play') take('reflect', reflect(extra.reflection, day, line));
  const other =
    extra.active !== 'world' &&
    /^(?:why|how come|when|what happened|what next|what about (?:it|that)|how so|who|where|what else|then what|why is that|tell me more|explain|go on|who has it|where is it)$/.test(
      query,
    );
  const causal = /\b(?:needs?|requires?|depends? on|relies on|triggers?|causes?|prevents?|blocks?)\b/.test(query);
  const looksLikeFact = /^(?:an?|every|all) .+? (?:has|have|can|is a|is an) /.test(query);
  if (!reply && !other && !looksLikeFact && !causal) take('world', worldTurn(extra.world, id, day, line));
  if (!reply && (/ is to |::| goes with | relates to /.test(query) || extra.active === 'lens'))
    take('lens', generalize(book, extra.lens, day, line));
  if (!reply) take('analogy', structural(book, extra.analogy, day, line));
  if (!reply) take('lens', generalize(book, extra.lens, day, line));
  if (!reply) take('off', detailsTurn(book, day, line));
  if (!reply) return;
  if (!ok(reply.text)) return { kind: 'clarify', text: 'I lost the thread. Can we take that one part at a time?' };
  book.extra11 = extra;
  switchTopic(book, next);
  if (reply.kind !== 'revisit') {
    delete book.facts.focus;
    delete book.facts.pending;
    delete book.facts.last;
    book.domain = 'none';
    delete book.idea;
  }
  return { ...reply, text: cap(reply.text) };
}
