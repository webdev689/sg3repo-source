// A link belongs to the person reading the book, never the author of a
// document. Its endpoints are stable record IDs, independent of filing order.
import type { Evidence } from '../platform/fieldEvidence.ts';

export type Pair = readonly [string, string];
export const maxLinks = 512;

export function validLinks(value: unknown, ids: ReadonlySet<string>): value is Pair[] {
  if (!Array.isArray(value) || value.length > maxLinks) return false;
  const seen = new Set<string>();
  for (const pair of value) {
    if (!Array.isArray(pair) || pair.length !== 2) return false;
    const [a, b] = pair as string[];
    if (!a || !b || !ids.has(a) || !ids.has(b) || a >= b) return false;
    const key = JSON.stringify(pair);
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

export function changeLink(links: Pair[], [a, b]: Pair, add: boolean) {
  const index = links.findIndex(([x, y]) => x === a && y === b);
  const exists = index >= 0;
  if (add === exists) return false;
  if (add && links.length >= maxLinks) return null;
  if (add) links.push([a, b]);
  else links.splice(index, 1);
  return true;
}

export function neighbours(links: readonly Pair[], pin?: Evidence) {
  const ids = new Set<string>();
  for (const [a, b] of links) {
    if (!pin || pin.id === a) ids.add(b);
    if (!pin || pin.id === b) ids.add(a);
  }
  return ids;
}

// Compare only printed words. A clock, name or number is never converted
// to another one, even when two letters appear to tell the same story.
const terms =
  /\b(?:\d{2}:\d{2}|year \d+|seat six|size four|s-417|deep reach|night fitter|tooth|teeth|saye|ren|orr|school|gate|gatepost|watch|crane|bell|lamp|knocks?|pears?|thumbprint|blue|mitten|waterline|copper|chalk|ring|wire|hum|classroom|glove|finger|shoes?|payment|wages|telephone|line|stretcher|pumps?|tickets?|battery|hinge|glass|nine|seven|six|child|children|girl|boy|thumb|clock|fitter|towels?|earth|mars|jupiter|mercury|venus|saturn|uranus|crimson|jovian|dorset|saturnian|terra)\b/gi;

export function keywords({ text }: Evidence) {
  return new Set((text.match(terms) ?? []).map((word) => word.toLowerCase()));
}

export function highlight({ text }: Evidence, matches: ReadonlySet<string>, escape: (s: string) => string) {
  let html = '',
    start = 0;
  for (const match of text.matchAll(terms)) {
    if (!matches.has(match[0].toLowerCase())) continue;
    html += escape(text.slice(start, match.index)) + '<mark>' + escape(match[0]) + '</mark>';
    start = match.index + match[0].length;
  }
  return html + escape(text.slice(start));
}
