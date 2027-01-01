// Attribute and label analogies read directly from a pilot's own current
// claims. Predictions remain tentative and never become observations.
import type { Notebook, Thought } from '../commandOpen.ts';
import { attributes } from './learn12Lexicon.ts';
import { scene } from './worldScene.ts';
import { facts12 } from './memory12.ts';
import { safeWord } from './discover13.ts';

const property =
  /^(?:what|which) (colou?r|shape|material|size) (?:would|will|might|is) (?:an? |the )?([a-z-]+) ([a-z-]+)(?: be)?$/;
const label =
  /^(?:what|which) (tag|label|badge|mark) (?:goes on|goes with|belongs on|do we put on|would go on|would you put on) (?:an? |the )?([a-z-]+) ([a-z-]+)$/;
export function attributeGuess(book: Notebook, query: string): Thought | undefined {
  const line = query.replace(/[?!.,] (?:just |only )(?:the )?[a-z -]+$/, '');
  const tag = label.exec(line);
  const match = tag ?? property.exec(line);
  if (!match) return;
  const type = match[1]!.replace('colour', 'color'),
    modifier = match[2]!,
    noun = match[3]!;
  if (!safeWord(modifier) || !safeWord(noun)) return;
  const examples = new Set<string>(),
    answers = new Set<string>();
  function add(key: string, value: string) {
    const [description, subject, more] = key.split(' ');
    if (description !== modifier || !subject || more || !safeWord(value)) return;
    answers.add(value);
    examples.add(subject);
  }
  if (tag) {
    const current = scene(book.extra11?.world.events ?? []).positions;
    for (const [action, item, target, , witness, belief] of current.values()) {
      if (action !== 'held' || witness || belief) continue;
      const pair = /^([a-z-]+) (tag|badge|label|mark)$/.exec(item);
      const marked = /^(tag|badge|label|mark) (?:marked|saying|reading|named) ([a-z-]+)$/.exec(item);
      const code = pair?.[2] === type ? pair[1] : marked?.[1] === type ? marked[2] : undefined;
      if (code) add(target, code);
    }
  } else {
    const category = attributes.find(([name]) => name === type)?.[1];
    const known = facts12(book).filter((row) => !row.retired && row.source === undefined);
    if (known.some((row) => row.subject === modifier + ' ' + noun || (row.subject === noun && row.relation === type)))
      return;
    for (const { subject, relation, object, negative } of known) {
      if (!['color', 'material', 'shape', 'size', 'is'].includes(relation) || !category?.test(object)) continue;
      if (negative && subject.startsWith(modifier + ' ')) return;
      add(subject, object);
    }
  }
  if (examples.size < 2 || examples.has(noun)) return;
  if (answers.size > 1)
    return { kind: 'clarify', text: 'Those examples point in different directions. Which one should I follow?' };
  const answer = [...answers][0]!;
  return { kind: 'translation', answer, text: 'Going by your examples, I’d pick “' + answer + '”.' };
}
