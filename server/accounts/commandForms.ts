// A pilot says a name and a thing as the player wrote them: "Nora is tall" and "the dock inspector", never "a nora".
import { allowedSubject } from './commandConceptGrammar.ts';

const LIMIT = 24;
const verb = "(?:is|isn['’]t|was|has|had|can|can['’]t|does|doesn['’]t|do|have|means)";
const stated =
  /^(?:(?:actually|correction|no|sorry|remember(?: that)?)[,: ]+)*(?:(the|an?) )?([a-z][a-z0-9' -]{0,38}?) (?:is|are|was|has|had|can|means)\b/i;
const form = /^(?:[A-Z][A-Za-z0-9-]{1,38}|(?:the )?[a-z][a-z0-9' -]{0,38})$/;
const keyOf = (word: string) => word.toLowerCase().replace(/^the /, '');

export const validForms = (raw: unknown) =>
  Array.isArray(raw) && raw.length <= LIMIT && raw.every((word) => typeof word === 'string' && form.test(word));

const plain = /^(?:will|may|must|might|shall|and|but|or|the|an|of|to|in|on|at|for|with|we|our|my|your|you|he|she)$/;

/** The forms kept so far with those of `line`, less any the `notes`, as JSON, no longer have a use for: "Nora" for a
 *  name, "the pump" for one thing, "copper" for what takes no article. */
export function heardForms(kept: readonly string[], line: string, notes: string): string[] {
  let forms = [...kept];
  const keep = (word: string) => (forms = [word, ...forms.filter((each) => each !== word)]);
  for (const sentence of line.replace(/[’‘]/g, "'").split(/(?<=[.!?])\s+/)) {
    const names = [...sentence.matchAll(/(?<!\b(?:an?|the|my|our|your|this|that))\s([A-Z][A-Za-z0-9-]+)/gi)]
      .map(([, name]) => name!)
      .filter((name) => /^[A-Z]/.test(name));
    // A shouted or Title Case line marks no name.
    if (names.length * 2 < sentence.split(/\s+/).length)
      for (const name of names) if (allowedSubject(name.toLowerCase()) && !plain.test(name.toLowerCase())) keep(name);
    const [, article, subject] = (!sentence.includes('?') && stated.exec(sentence)) || [];
    const key = subject?.toLowerCase();
    if (!allowedSubject(key)) continue;
    forms = forms.filter((each) => each !== key && each !== 'the ' + key);
    if (!article) keep(key);
    else if (/^the$/i.test(article)) keep('the ' + key);
  }
  return formsIn(forms, notes);
}

/** Those of `forms` whose words stand in the `notes`, as JSON. */
export const formsIn = (forms: readonly string[], notes: string) =>
  [...new Set(forms)].filter((word) => new RegExp(`\\b${keyOf(word)}\\b`).test(notes)).slice(0, LIMIT);

/** `text` with each subject in the form its player gave it. */
export function inForm(forms: readonly string[], text: string): string {
  const title = (word: string) => word[0]!.toUpperCase() + word.slice(1);
  for (const each of forms.filter((word) => !/[A-Z]/.test(word))) {
    const one = each.startsWith('the ');
    const end = `(?= ${verb}\\b${one ? '' : '|[.?,’]|$'})`;
    const found = new RegExp(`([.?!] )?\\b(?:(an?) )?${keyOf(each)}${end}`, 'gi');
    text = text.replace(found, (full: string, stop: string | undefined, article: string | undefined, place: number) => {
      const starts = place === 0 || stop !== undefined;
      if (!article && !(one && starts)) return full;
      return (stop ?? '') + (starts ? title(each) : each);
    });
  }
  for (const name of forms.filter((word) => /[A-Z]/.test(word)))
    text = text.replace(new RegExp(`\\b(?:an? |[Tt]he )?${name.toLowerCase()}\\b`, 'g'), name);
  return text;
}
