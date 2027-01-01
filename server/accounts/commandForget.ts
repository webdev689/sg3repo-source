// What a player asks a pilot to forget leaves every kind of note at once, or the pilot says it had none.
import { conceptForget } from './commandConceptMemory.ts';
import { normalize } from './commandCasualRead.ts';
import { singular } from './commandConceptGrammar.ts';
import type { Notebook, Thought } from './commandOpen.ts';
import { focus12, forget12 } from './reasoning/memory12.ts';
import { switchTopic } from './reasoning/bridge.ts';

const all =
  /^(?:(?:(?:forget|erase|delete|wipe|clear) (?:everything(?: (?:about me|(?:that )?(?:you (?:know|remember)(?: about me)?|i(?:'ve)? (?:told you|said))))?|all (?:of )?(?:this|it)|(?:all )?(?:of )?(?:my |our |your |the )?(?:conversations?|chats?|chat memory|chat history|history|memory|notes|notebook)))|forget (?:me|what i(?:'ve)? told you)|start over)(?: now)?$/;
const one =
  /^(?:(?:forget|stop mentioning|stop talking about|don't mention) (?:about )?(?:what i(?:'ve)? told you about )?(.+)|drop (it|that|this|the (?:subject|topic)))$/;
const elsewhere =
  /^(?:the |all |our |this )*(?:rules|reports|dependencies|causal (?:notes|links)|story|stories|game|role-?play|plan|drill)\b/;
const current = /^(?:it|that|this|that one|the (?:subject|topic))$/;
const plain = (line: string) =>
  normalize(line.toLowerCase().replace(/[’‘]/g, "'"))
    .replace(/^(?:(?:please|just|now|can you|could you) )+/, '')
    .replace(/[, ]+please$/, '')
    .trim();

/** Whether a line asks for the whole notebook to be cleared; its last sentence says so. */
export const clears = (line: string) => all.test(plain(line.split(/(?<=[.!?])\s+/).at(-1)!));

/** Whether a line names something to forget, rather than waving the last remark away. */
export function forgets(line: string) {
  const named = one.exec(plain(line))?.[1];
  return !!named && !current.test(named) && !elsewhere.test(named);
}

/** Drops one named subject from every store, or answers that there was no note of it. */
export function forgetOne(book: Notebook, line: string): Thought | undefined {
  const ask = one.exec(plain(line));
  const named = ask?.[1] ?? ask?.[2];
  // "Don't mention it" is good manners. A story, a plan or a rule is ended by its own part of the conversation.
  if (!named || /^don't mention it$/.test(plain(line)) || elsewhere.test(named)) return;
  const { facts, social, details, mechanisms, extra11 } = book;
  if (current.test(named) && extra11?.active === 'play') return;
  const label = (current.test(named) ? subject(book) : named)
    .replace(/^(?:the |my |our |your )?(?:message|memo|note)s? (?:about|on) /, '')
    .replace(/^(?:the |my |our |your |an? )/, '');
  const names = new Set([label, singular(label), label.replace(/^favou?rite /, '')].filter(Boolean));
  const before = JSON.stringify([facts.facts, social.facts, book.words, details, mechanisms, extra11?.world.events]);
  const hit = (...fields: string[]) => fields.some((field) => names.has(field));
  let found = false;
  for (const name of names) found = forget12(book, name) || found;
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
    delete mechanisms.focus;
    delete mechanisms.pins;
  }
  if (extra11) extra11.world.events = extra11.world.events.filter((event) => !hit(event[1], event[2], event[3]));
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
  if (book.domain === 'concept') return book.facts.focus ?? '';
  if (book.extra11?.active === 'world') return book.extra11.world.focus || book.extra11.world.item;
  if (book.domain === 'mechanism') return book.mechanisms?.focus ?? '';
  return focus12(book) || book.social.point;
}
