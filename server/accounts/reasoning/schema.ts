import type { Details } from './details.ts';
// A portable view of the public R10 notebook and API. The engine adapter checks
// the original notebook before any R11 state is allowed to rejoin the session.
export type Fact = [string, 'kind' | 'is' | 'can' | 'has' | 'means', string, boolean, number, number[]];
export type Rule = [string, 'need' | 'cause' | 'block' | 'link' | 'up' | 'down', string[], number];
export interface BaseBook {
  details?: Details;
  pilot: number;
  day: number;
  turns: number;
  asked: number;
  domain: string;
  words: [string, string][];
  facts: { facts: Fact[]; focus?: string; pending?: string; last?: [string, string] };
  social: { last: string; point: string; topics: string[]; facts: [string, string, string, number][] };
  mechanisms?: { rows: Rule[]; focus?: string; pins?: [string, boolean][] };
  idea?: unknown;
}
export type Reply = { text: string; kind: string; subject?: string; answer?: string; source?: number; depth?: number };
export const lower = (phraseText: string) => phraseText.trim().toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
export const trim = (phraseText: string) => lower(phraseText).replace(/^[\s,.!?]+|[\s,.!?]+$/g, '');
export const bare = (phraseText: string) => trim(phraseText).replace(/^(?:the|an?|some|either|both) /, '');
export const cap = (phraseText: string) => phraseText.charAt(0).toUpperCase() + phraseText.slice(1);
/** "the swamp" stays as it is inside a sentence. "kell" is a name. */
export const spot = (place: string) => (/^(?:the|an?|our|my) /.test(place) ? place : cap(place));
export const list = (items: string[], end = 'and') =>
  items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' ' + end + ' ' + items.at(-1)!;
/** How long ago a note was made, in the words a pilot says it. */
export const ago = (today: number, day: number) =>
  today <= day ? 'today' : today === day + 1 ? 'yesterday' : today - day + ' days ago';
export const unique = <T>(items: T[]) => [...new Set(items)];
export const token = (phraseText: unknown): phraseText is string =>
  typeof phraseText === 'string' && phraseText.length <= 48 && /^[a-z][a-z0-9 '-]*$/.test(phraseText);
export const hit = (phraseText: string, word: string) =>
  (' ' + phraseText.replace(/'s\b/g, '').replace(/[,.!?:;"()]/g, ' ') + ' ').includes(' ' + word + ' ');
export const mentions = (phraseText: string, names: string[]) => {
  const line = ' ' + phraseText.replace(/'s\b/g, '').replace(/[,.!?:;"()]/g, ' ') + ' ';
  const spans: { at: number; end: number; name: string }[] = [];
  for (const name of unique(names).sort((a, b) => b.length - a.length)) {
    const form = [name, name + 's', name + 'es', name.endsWith('y') ? name.slice(0, -1) + 'ies' : name].find((term) =>
      line.includes(' ' + term + ' '),
    );
    if (!form) continue;
    const offset = line.indexOf(' ' + form + ' ') + 1,
      end = offset + form.length;
    if (!spans.some((x) => offset < x.end && end > x.at)) spans.push({ at: offset, end, name });
  }
  return spans.sort((a, b) => a.at - b.at).map((x) => x.name);
};
