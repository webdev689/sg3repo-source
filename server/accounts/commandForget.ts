// What a player asks a pilot to forget leaves every kind of note at once, or the pilot says it had none.
import { conceptForget } from './commandConceptMemory.ts';
import { normalize } from './commandCasualRead.ts';
import { singular } from './commandConceptGrammar.ts';
import type { Notebook, Thought } from './commandOpen.ts';
import {
  eraseMeaning,
  eraseAdditional,
  eraseNickname,
  eraseProperty,
  eraseReview,
  eraseSpeech,
  propertyRequest,
} from './reasoning/erasure18.ts';
import { focus12, remove12 } from './reasoning/memory12.ts';
import { switchTopic } from './reasoning/bridge.ts';
import { bare, hit } from './reasoning/schema.ts';

const all =
  /^(?:(?:(?:forget|erase|delete|wipe|clear) (?:everything(?: (?:about me|(?:that )?(?:you (?:know|remember)(?: about me)?|i(?:'ve)? (?:told you|said))))?|all (?:of )?(?:this|it)|(?:all )?(?:of )?(?:my |our |your |the )?(?:conversations?|chats?|chat memory|chat history|history|memory|notes|notebook)))|forget (?:me|what i(?:'ve)? told you)|start over)(?: now)?$/;
const one =
  /^(?:(?:forget|erase|remove|unlearn|delete|stop mentioning|stop talking about|don't mention) (?:everything about |about )?(?:what i(?:'ve)? (?:told you|said) about )?(.+)|drop (it|that|this|the (?:subject|topic)))$/;
const elsewhere =
  /^(?:the |all |our |this )*(?:rules|reports|dependencies|causal (?:notes|links)|story|stories|game|play|role-?play|plan|drill)\b/;
const current = /^(?:it|that|this|that one|the (?:subject|topic))$/;
const plain = (line: string) =>
  normalize(line.toLowerCase().replace(/[’‘]/g, "'"))
    .replace(/^(?:(?:please|just|now|can you|could you) )+/, '')
    .replace(/[, ]+please$/, '')
    .replace(/[,;: ]+$/, '')
    .trim();

const last = (line: string) => plain(line.split(/(?<=[.!?])\s+/).at(-1)!);
/** Whether a line asks for the whole notebook to be cleared; its last sentence says so. */
export const clears = (line: string) => all.test(last(line));
/** Whether such a line asks for the player themselves to be forgotten, and not only for what was said. */
export const forgetsMe = (line: string) =>
  clears(line) && /\b(?:me|everything(?! (?:that )?i(?:'ve)? (?:told|said)\b))\b/.test(last(line));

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
    .replace(/^(?:i (?:just )?said (?:that|it)|what i (?:just )?said|the last thing i said)$/, 'that')
    .replace(/^(?:the |my |our )?(.+?)'s (?:name|nickname|title)$/, 'name of $1')
    .replace(/^what (?:the |my |our )?(.+?)(?:'s| is| was) (?:called|named)$/, 'name of $1')
    .replace(/^how many (.+?) (?:i|we|you|there) .+$/, '$1')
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
  const waved = current.test(named);
  if (waved && book.extra11?.active === 'play') return;
  const label = (waved ? subject(book) : named)
    .replace(/^["']|["']$/g, '')
    .replace(/^(?:the |my |our |your |an? )/, '');
  const names = new Set(
    label
      ? [
          label,
          singular(label),
          label.replace(/^(?:favou?rite|nickname|word) /, ''),
          'favorite ' + label,
          label + ' name',
          'word for ' + label,
        ]
      : [],
  );
  const exact = (fields: string[]) => fields.some((field) => names.has(bare(field)));
  // A small boat is a boat. An engine room is no engine.
  const mentioned = (fields: string[]) =>
    fields.some((field) =>
      [...names].some((name) => hit(field, name) && !/^[^ ]+$/.test(field.split(name + ' ')[1] ?? '')),
    );
  const stated = (fields: string[]) => fields.every((field) => hit(named, bare(field)));
  // The thing itself goes first. Only when no note is about exactly that do the notes that mention it go, or the
  // one note that says what the player repeats after "forget that".
  let found = drop(book, exact);
  found = eraseAdditional(book, names) || found;
  if (!found && !waved) found = drop(book, mentioned) || (/^that /.test(named) && drop(book, stated));
  switchTopic(book);
  conceptForget(book.facts);
  delete book.idea;
  book.domain = 'none';
  if (found) return { kind: 'forget', text: 'All right. I’ll drop it.' };
  if (waved) return { kind: 'forget', text: 'All right. We’ll leave it there.' };
  if (/^(?:that|what|where|who|when|how|which|why) /.test(named))
    return { kind: 'forget', text: 'Which note do you mean? Give me just the name of it.' };
  return { kind: 'forget', text: 'I have no note about that.' };
}
// The player's own words inside the name a note is filed under, such as "identified by beacon" or "color when wet".
const filed = /^(?:keeps|identified by|practice with|report on|today only|.+? (?:at|when|unless)) (.+)$/;
/** Takes a note out of every store that holds a copy of it. Returns whether there was one. */
function drop(book: Notebook, about: (fields: string[]) => boolean) {
  const { facts, social, details, mechanisms, extra11 } = book;
  const size = () =>
    facts.facts.length +
    social.facts.length +
    book.words.length +
    (details?.rows.length ?? 0) +
    (mechanisms?.rows.length ?? 0) +
    (extra11?.world.events.length ?? 0) +
    (book.memory12?.rows.length ?? 0) +
    (book.speech?.rows.length ?? 0);
  const before = size();
  const lost = new Set<string>();
  const stays = (...fields: string[]) => {
    const named = fields.filter(Boolean);
    if (!about(named)) return true;
    for (const field of named) lost.add(bare(field));
    return false;
  };
  // "Hold powder" is an ability, and a note about powder.
  facts.facts = facts.facts.filter(([item, relation, value]) =>
    stays(item, value, relation === 'can' ? value.replace(/^\S+ /, '') : ''),
  );
  if (facts.asked) facts.asked = facts.asked.filter((entry) => !about([entry.replace(/^\w+ /, '')]));
  book.words = book.words.filter((pair) => stays(...pair));
  social.facts = social.facts.filter(([, key, value]) => stays(key, value));
  if (details) {
    details.rows = details.rows.filter(([item, , value]) => stays(item, value));
    if (!details.rows.length || about([details.focus])) details.focus = '';
  }
  if (mechanisms) {
    mechanisms.rows = mechanisms.rows.filter(([effect, , inputs]) => stays(effect, ...inputs));
    if (mechanisms.focus && about([mechanisms.focus])) delete mechanisms.focus;
    if (mechanisms.pins) {
      mechanisms.pins = mechanisms.pins.filter(([name]) => !about([name]));
      if (!mechanisms.pins.length) delete mechanisms.pins;
    }
  }
  if (extra11)
    extra11.world.events = extra11.world.events.filter((event) =>
      stays(event[1], event[2], event[3], event[4], event[6]),
    );
  remove12(book, (name, relation, value) => !stays(name, value, filed.exec(relation)?.[1] ?? ''));
  eraseSpeech(book, (left, right) => !stays(left, right));
  eraseReview(book, lost);
  social.topics = social.topics.filter((topic) => !lost.has(topic) && !about([topic]));
  social.point = social.aside = '';
  social.last = 'pause';
  return size() < before;
}
function subject(book: Notebook) {
  if (book.speech && book.speech.turn === book.turns && book.speech.last.length)
    return book.speech.rows[book.speech.last[0]!]![0];
  if (book.domain === 'concept') return book.facts.focus ?? '';
  if (book.extra11?.active === 'world') return book.extra11.world.focus || book.extra11.world.item;
  if (book.domain === 'mechanism') return book.mechanisms?.focus ?? '';
  return focus12(book) || book.social.point;
}
