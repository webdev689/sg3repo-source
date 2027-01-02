// Whether the words of a question mean a thing of the plan: "the gates" and "be on the top gate".
import { type Cast, core, shared } from './planWords.ts';

export const fits = (words: string, thing: string): boolean =>
  shared(words, thing) > 0 && shared(words, thing) >= Math.min(2, core(thing).length, core(words).length);
export const isPerson = (who: string, cast: Cast): boolean =>
  cast.names.has(who.toLowerCase()) || /^(?:your|the) \w+$/.test(who);
