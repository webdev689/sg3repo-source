// What the search reads from Freesound's public pages: a search page's results, and a sound's title, licence and
// preview from its own page. Kept apart from the search so it can be tested without the network.

/** HTML's few named characters in a title, read back as text. */
const unescape = (text: string): string =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

export interface Licence {
  name: 'CC0' | 'CC-BY';
  url: string;
}

/** The sounds a search page lists, in its order: each author's name and the sound's number. */
export function resultsOf(html: string): { author: string; id: string }[] {
  const seen = new Set<string>();
  const found = [];
  for (const [, author, id] of html.matchAll(/\/people\/([A-Za-z0-9_.@+-]{1,80})\/sounds\/(\d{1,9})\//g))
    // A name of dots alone would step out of the author's pages.
    if (author && id && !seen.has(id) && !/^\.+$/.test(author)) {
      seen.add(id);
      found.push({ author, id });
    }
  return found;
}

/** The licence a sound's page links to, by name and its own address with its version, as a credit cites it; null for
 *  one other than CC0 and Attribution, or where the page links more than one licence: its uploader's words may link
 *  one that is not its own, and which is the sound's cannot be told. */
export function licenceOf(html: string): Licence | null {
  const linked = new Set(
    [...html.matchAll(/creativecommons\.org\/(publicdomain\/zero|licenses\/[a-z+-]+)\/(\d\.\d)\//g)].map(
      ([, kind, version]) => `${kind}/${version}`,
    ),
  );
  const [only] = linked;
  if (linked.size !== 1 || !only) return null;
  const kind = only.slice(0, only.lastIndexOf('/'));
  const name = kind === 'publicdomain/zero' ? 'CC0' : kind === 'licenses/by' ? 'CC-BY' : null;
  return name && { name, url: `https://creativecommons.org/${only}/` };
}

/** A sound's high-quality preview on Freesound's own CDN, or null. */
export function previewOf(html: string, id: string): string | null {
  return html.match(new RegExp(`https://cdn\\.freesound\\.org/previews/\\d+/${id}_\\d+-hq\\.mp3`))?.[0] ?? null;
}

/** The author a sound's own page names for it, or null. */
export function authorOf(html: string, id: string): string | null {
  return html.match(new RegExp(`/people/([A-Za-z0-9_.@+-]{1,80})/sounds/${id}/`))?.[1] ?? null;
}

/** A sound's title, from its page's card for sharing, else its page's title, its author's name after it taken off. */
export function titleOf(html: string, id: string, author = ''): string {
  const raw =
    html.match(/<meta property="og:title" content="([^"]{1,200})"/)?.[1] ??
    html.match(/<title>([^<]{1,200})<\/title>/)?.[1] ??
    `Sound ${id}`;
  const title = unescape(raw)
    .replace(/^Freesound - /, '')
    .replace(/ - Freesound$/, '')
    .trim();
  const byline = ` by ${author}`;
  return author && title.endsWith(byline) ? title.slice(0, -byline.length) : title;
}
