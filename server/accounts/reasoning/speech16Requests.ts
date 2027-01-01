// Recognize a request as a whole before trying to store it as a lesson.
// Captured words only reach the language matcher, never a game operation.
import { article } from '../commandConceptGrammar.ts';

const reverse =
  /^(?:how (?:can|do|would|should|did) (?:we|i|you|they) say|how (?:do|would) (?:we|i|you) put|(?:what(?:'s| is| was)|give me|remind me of|tell me) (?:our |my |the )?(?:word|term|nickname|phrase|slang|expression|shorthand) for|(?:what|which) (?:word|term|phrase|expression) (?:means|stands for)|say) (.+?)(?: in (?:my|our|the|that) (?:language|words|slang|dialect|lingo|shorthand))?$/;
const forward =
  /^(?:what (?:does|do|would|did) (.+?) (?:mean|stand for|translate to)|what (?:do|did|would) i mean (?:by|when i say) (.+)|(?:remind me|tell me|do you remember|can you explain) what (.+?) (?:means|stands for)|(.+?) (?:means|stands for) what|(?:(?:(?:can|would|could) you|how (?:can|would|do) (?:we|you|i)) )?(?:translate|decode|interpret|explain|define|unpack|read|what is the meaning of|what does it mean (?:if|when) i say)[: ]+(.+?)(?: (?:into|in|to) (?:plain )?english)?)$/;
const action =
  /^(?:if|when) i (?:ask|tell) you to (.+?)[,.;] (?:what (?:action|task|thing) (?:am i asking for|is that|do i mean)|what (?:would|should) you do|what (?:does that|do i) mean)$/;
const description =
  /^(?:my |our |the |an? )?([a-z-]+(?: [a-z-]+){0,3}) is ([a-z-]+)[.;,] (?:how (?:can|do|would) (?:we|i|you) say (?:this|that|it) in (?:my|our|the) (?:language|words|slang|dialect|lingo|shorthand)|what(?:'s| is) (?:the |our )?(?:word|term|phrase) for (?:this|that|it))$/;
export function languageRequest(query: string) {
  const back = reverse.exec(query)?.[1];
  if (back) return { back: true, value: back };
  const direct = forward.exec(query)?.slice(1).find(Boolean) ?? action.exec(query)?.[1];
  if (direct) return { back: false, value: direct };
  const state = description.exec(query);
  if (state) return { back: true, value: article(state[2]! + ' ' + state[1]!) };
  return;
}

// In an explicitly labeled pattern, role labels stand for slots. A word
// used outside this syntax retains its ordinary literal meaning.
export function placeholders(a: string, b: string, labeled: boolean): [string, string] {
  const labels = new Map<string, string>();
  const label = /\b(?:name|person|agent|place|subject|target|item|object|thing|recipient|actor|sender)\b/g;
  const replace = (value: string) =>
    (labeled
      ? value.replace(label, (word, index: number) =>
          value[index - 1] === '[' || value[index - 1] === '$' ? word : '[' + word + ']',
        )
      : value
    ).replace(
      /\[([a-z]+)\]|\$([a-z]+)|\b(someone|something|somebody|somewhere)\b/g,
      (_match, one: string, two: string, three: string) => {
        const token = one || two || three;
        if (!labels.has(token)) labels.set(token, labels.size === 0 ? 'x' : labels.size === 1 ? 'y' : '!');
        return labels.get(token)!;
      },
    );
  return [replace(a), replace(b)];
}
