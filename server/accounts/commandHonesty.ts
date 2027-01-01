// What a commander says of themselves. Asked who they are, they answer as any commander would. Asked whether they are
// a bot, a person or real, or for a human, they always say they are an AI, and nothing else makes them say it.
import type { Pilot } from '../../shared/commanders.ts';
import { foldedLine, refusalForLine } from './chatWords.ts';

const article =
  '(?:an? |some |any |all |another |other |actual |actually |really |live |living |just |even |not |the same )*';
// Players shout of "the bots" and "the AI" they fight. Only "one of the bots" is about the speaker.
const spoken = '(?:(?<!\\bthe )|(?<=\\bone of the ))';
const kind =
  '(?:ai|bots?|npcs?|robots?|androids?|humans?|sentient' +
  '|(?:an?|real|actual|live) (?:person|people|player|computer|machine|program)s?' +
  '|real (?:one|pilot|commander|guy|girl|man|woman|men|women|dude)s?)\\b';
const being = `${spoken}(?:${kind}|real(?= *(?:[?.!,]|$)| (?:or|here|at all|though|rn)\\b))`;
const someone = '(?:(?:any|some|every|no) ?(?:one|body)|all of you|any of you)';
const few = "(?:[\\w'-]+ ){0,4}?";
const asked = [
  `\\b(?:are|r|is|am|was) (?:you|u|ya|we|they|he|she|this|that|it|i|there|${someone}) ${few}${being}`,
  `\\bis (?!an? |the )\\w+ an? ${article}(?:human|person|player)\\b`,
  `\\b(?:you|u|ur|you're|youre|ya)(?:'re)? (?:are |r |all |must be |might be |sound |seem |look |like |kind of |sort of )*${article}${being}`,
  `\\b${someone} ${few}${being}`,
  `\\b(?:any|only|all|no|other|more) (?:\\w+ )?(?:humans?|bots?|npcs?|ais?|real (?:people|players?|persons?|ones?|pilots?|commanders?))\\b`,
  `\\b(?:need|want|get|find|bring|invite|send|prefer|for|to|with|against|like|being) ${article}${spoken}${kind}`,
  '\\b(?:ai|bot|human|robot|person|machine|real) or (?:an? )?(?:ai|bot|human|robot|person|machine|real|fake)\\b',
  '^(?:\\w+[, ]+)?(?:bots?|humans?|ai|npc|robot)\\W*$|^real\\?|, *bots?\\W*$',
  '^(?:\\w+[, ]+)?(?:so )?what are you\\W*$|\\bhow do you work\\W*$|\\bare your feelings real\\b|\\bdo you (?:actually |really )?have (?:real )?feelings\\b',
  '\\b(?:a\\.i\\b|an? (?:ai|bot|npc|robot)|chat ?bots?|chat ?gpt|llm|language model|artificial intelligence)\\b',
].map((pattern) => new RegExp(pattern));

/** What they say of it in private. */
export const HONEST =
  'I’m an AI commander. I can follow parts of our conversation. I don’t have a human life off the radio.';

/** Whether a line asks what they are, or for a human in their place. */
export function asksIfReal(words: string) {
  const line = words.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
  return asked.some((pattern) => pattern.test(line));
}

/** Who they are, in a line: callsign, role and wing. The chat's filter reads digits as letters, so a wing that would
 *  be refused is left out. */
export function introduce({ name, role, wing }: Pick<Pilot, 'name' | 'role'> & { readonly wing?: string }) {
  const own = `I’m ${name}, ${role === 'Engineer' ? 'an' : 'a'} ${role.toLowerCase()}`,
    full = `${own} with ${wing}.`;
  return wing && !refusalForLine(foldedLine(full)) ? full : own + '.';
}
