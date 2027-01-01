// What a player asks a pilot to forget leaves every kind of note at once, or the pilot says it had none.
import { conceptForget } from './commandConceptMemory.ts';
import { normalize } from './commandCasualRead.ts';
import { singular } from './commandConceptGrammar.ts';
import type { Notebook, Thought } from './commandOpen.ts';
import { eraseMeaning, eraseAdditional, eraseNickname, propertyRequest, eraseProperty } from './reasoning/erasure18.ts';
import { focus12, forget12, remove12 } from './reasoning/memory12.ts';
import { switchTopic } from './reasoning/bridge.ts';

const all =
  /^(?:(?:(?:forget|erase|delete|wipe|clear) (?:everything(?: (?:about me|(?:that )?(?:you (?:know|remember)(?: about me)?|i(?:'ve)? (?:told you|said))))?|all (?:of )?(?:this|it)|(?:all )?(?:of )?(?:my |our |your |the )?(?:conversations?|chats?|chat memory|chat history|history|memory|notes|notebook)))|forget (?:me|what i(?:'ve)? told you)|start over)(?: now)?$/;
const one =
  /^(?:(?:forget|erase|remove|unlearn|delete|stop mentioning|stop talking about|don't mention) (?:everything about |about )?(?:what i(?:'ve)? told you about )?(.+)|drop (it|that|this|the (?:subject|topic)))$/;
const elsewhere =
  /^(?:the |all |our |this )*(?:rules|reports|dependencies|causal (?:notes|links)|story|stories|game|play|role-?play|plan|drill)\b/;
const current = /^(?:it|that|this|that one|the (?:subject|topic))$/;
const plain = (line: string) =>
  normalize(line.toLowerCase().replace(/[’‘]/g, "'"))
    .replace(/^(?:(?:please|just|now|can you|could you) )+/, '')
    .replace(/[, ]+please$/, '')
    .replace(/[,;: ]+$/, '')
    .trim();

/** Whether a line asks for the whole notebook to be cleared; its last sentence says so. */
export const clears = (line: string) => all.test(plain(line.split(/(?<=[.!?])\s+/).at(-1)!));

// Restrict removal to the noun in the actual instruction. A following
// sentence such as "keep the blue one" must never become part of that noun.
function request(line: string) {
  const clause = line.split(/(?<=[.!?])\s+|[,;]\s*(?=(?:but )?(?:keep|leave|save|don't|do not)\b)/i)[0]!;
  return plain(clause).replace(/ (?:from (?:your |the )?(?:notes|notebook|memory)|but keep .+)$/, '');
}

/** Whether a line names something to forget, rather than waving the last remark away. */
export function forgets(line: string) {
  const named = one.exec(request(line))?.[1];
  return !!named && !current.test(named) && !elsewhere.test(named);
}

/** Drops one named subject from every store, or answers that there was no note of it. */
export function forgetOne(book: Notebook, line: string): Thought | undefined {
  const ask = one.exec(request(line));
  const named = (ask?.[1] ?? ask?.[2])
    ?.replace(/^(?:only|just|specifically) /, '')
    .replace(/^(?:the |my |our )?(.+?)'s (?:name|nickname|title)$/, 'name of $1')
    .replace(/^(?:what i use for (?:good )?luck|what (?:i said )?brings me (?:good )?luck)$/, 'lucky charm');
  // "Don't mention it" is good manners. A story, a plan or a rule is ended by its own part of the conversation.
  if (!named || /^don't mention it$/.test(plain(line)) || elsewhere.test(named)) return;
  // A dedicated handler owns a simulation, a language pattern or a scoped
  // expression. A general request cannot silently stand in for one of these.
  const target = named.replace(/^(?:the |that |my |our |your )/, '');
  if (
    /^(?:scenario|simulation|what[ -]if|hypotheticals?|assumptions|imagined (?:world|version)|branches|alternatives|thought experiments?|shared (?:words|patterns|vocabulary)|crew terms|rumou?rs?|pattern|category|group|name(?! of )|idea|grammar|language lessons|phrases|verbs|expressions|translations|slang|example|verb|translation|lesson)\b/.test(
      target,
    )
  )
    return;
  const meaning = /^(?:meaning of|definition of|word|phrase|expression|idiom|saying) (.+)$/.exec(target);
  if (meaning && / (?:in|at|on|within|outside|among|around) /.test(meaning[1]!) && !/^["'].+["']$/.test(meaning[1]!))
    return;
  const property = propertyRequest(target);
  const nickname = /^(?:name|nickname|title) (?:of|for) (?:the |my |our |an? )?(.+)$/.exec(target);
  const mail = /^(?:message|memo|note)s? (?:about|on|regarding|concerning) (.+)$/.exec(target);
  if (line.split(/(?<=[.!?])\s+/)[0]!.includes('?') && !/^(?:can|could|would) you /.test(line)) return;
  if (book.culture) {
    book.culture.offer = -1;
    delete book.culture.heard;
  }
  if (book.memory12) book.memory12.offer = -1;
  delete book.imagination;
  if (mail || meaning || nickname || property) {
    const key =
      property?.item ?? (mail ?? meaning ?? nickname)![1]!.replace(/^["']|["']$/g, '').replace(/^(?:the |an? )/, '');
    const found = property
      ? eraseProperty(book, key, property.slot)
      : nickname
        ? eraseNickname(book, key)
        : mail
          ? remove12(book, (name, rel) => rel === 'message' && name === key)
          : eraseMeaning(book, key);
    // A stem such as "shimmer" can identify the construction "X shimmers".
    if (!found && meaning) return;
    if (!found) return { kind: 'forget', text: 'I have no note about that.' };
    switchTopic(book);
    conceptForget(book.facts);
    delete book.idea;
    book.domain = 'none';
    return { kind: mail ? 'forget' : 'retire', text: 'All right. I’ll drop it.' };
  }
  const { facts, social, details, mechanisms, extra11 } = book;
  if (current.test(named) && extra11?.active === 'play') return;
  const label = (current.test(named) ? subject(book) : named)
    .replace(/^["']|["']$/g, '')
    .replace(/^(?:the |my |our |your |an? )/, '');
  const names = new Set([label, singular(label), label.replace(/^favou?rite /, '')].filter(Boolean));
  const before = JSON.stringify([facts.facts, social.facts, book.words, details, mechanisms, extra11?.world.events]);
  const hit = (...fields: string[]) => fields.some((field) => names.has(field));
  let found = eraseAdditional(book, names);
  for (const name of names) {
    found = eraseNickname(book, name) || found;
    found = forget12(book, name) || found;
  }
  facts.facts = facts.facts.filter((fact) => !hit(fact[0], fact[2]));
  if (facts.asked) facts.asked = facts.asked.filter((entry) => !hit(entry.replace(/^\w+ /, '')));
  book.words = book.words.filter((pair) => !hit(...pair));
  const gone = social.facts.filter(([, key, value]) => hit(key, value)).flatMap(([, key, value]) => [key, value]);
  social.facts = social.facts.filter(([, key, value]) => !hit(key, value));
  social.topics = social.topics.filter((topic) => !hit(topic) && !gone.includes(topic));
  social.point = social.aside = '';
  social.last = 'pause';
  if (details) {
    details.rows = details.rows.filter(([item, , value]) => !hit(item, value));
    if (!details.rows.length || hit(details.focus)) details.focus = '';
  }
  if (mechanisms) {
    mechanisms.rows = mechanisms.rows.filter(([effect, , inputs]) => !hit(effect, ...inputs));
    if (mechanisms.focus && hit(mechanisms.focus)) delete mechanisms.focus;
    if (mechanisms.pins) {
      mechanisms.pins = mechanisms.pins.filter(([name]) => !hit(name));
      if (!mechanisms.pins.length) delete mechanisms.pins;
    }
  }
  if (extra11)
    extra11.world.events = extra11.world.events.filter(
      (event) => !hit(event[1], event[2], event[3], event[4], event[6]),
    );
  found ||=
    before !== JSON.stringify([facts.facts, social.facts, book.words, details, mechanisms, extra11?.world.events]);
  switchTopic(book);
  conceptForget(facts);
  delete book.idea;
  book.domain = 'none';
  if (found || current.test(named)) return { kind: 'forget', text: 'All right. I’ll drop it.' };
  return { kind: 'forget', text: 'I have no note about that.' };
}
function subject(book: Notebook) {
  if (book.speech && book.speech.turn === book.turns && book.speech.last.length)
    return book.speech.rows[book.speech.last[0]!]![0];
  if (book.domain === 'concept') return book.facts.focus ?? '';
  if (book.extra11?.active === 'world') return book.extra11.world.focus || book.extra11.world.item;
  if (book.domain === 'mechanism') return book.mechanisms?.focus ?? '';
  return focus12(book) || book.social.point;
}
