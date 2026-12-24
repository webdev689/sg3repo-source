// Finds candidates on Freesound for each cue of `cues.json`, with no key: it reads Freesound's public search page for
// the cue's words and length, then each result's own page for its title, author and licence, keeps only the licences
// the list allows, and saves the first few's public previews with a report of who made them, which the owner's
// picking page is made from. A cue with a pick is searched no more: its pick's page is read for its record and its
// preview kept, for `tools/stargrim/freesound.py` to publish. Freesound refuses Claude's cloud machines, so this runs
// on GitHub's (.github/workflows/freesound.yml). Each cue's first search page is kept beside the report, so a change
// to Freesound's pages can be read and this reader fixed.
//
//     node tools/freesound/candidates.ts [out-folder]       (ONLY=boot,hull. searches only the cues so named)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { authorOf, type Licence, licenceOf, previewOf, resultsOf, titleOf } from './pages.ts';

interface Cue {
  id: string;
  use: string;
  query: string;
  seconds: [number, number];
  offer?: number[];
  picked?: number;
  /** Several recordings laid down as one sound (`layers` of tools/stargrim/freesound.py). */
  mix?: { picked: number }[];
  keep?: boolean;
  skip?: number[];
}

interface Found {
  freesound: number;
  name: string;
  author: string;
  licence: Licence;
  page: string;
  preview: string;
  file: string;
}

const SITE = 'https://freesound.org';
/** How many candidates each cue offers beside those it names, and how many results are looked at to find them. */
const OFFERED = 4;
const LOOKED_AT = 16;
/** A pause between requests, so the search reads as one person browsing. */
const PAUSE_MS = 600;
const headers = { 'user-agent': 'Mozilla/5.0 (compatible; stargrim-tools; sound picking page)' };
/** The licences' names in Freesound's own search filter. */
const FILTERS: Record<Licence['name'], string> = { CC0: '"Creative Commons 0"', 'CC-BY': '"Attribution"' };

const out = process.argv[2] ?? 'freesound';
/** Only the cues whose names begin with one of these (comma-separated, as the workflow is asked by hand), to search a
 *  few again without the whole list; every cue where it is empty. */
const only = (process.env['ONLY'] ?? '')
  .split(',')
  .map((name) => name.trim())
  .filter(Boolean);
const list = JSON.parse(readFileSync(new URL('cues.json', import.meta.url), 'utf8')) as {
  licences: Licence['name'][];
  cues: Cue[];
};
const allowed = new Set(list.licences);
const pause = () => new Promise((done) => setTimeout(done, PAUSE_MS));

/** An answer's text, or its bytes, read whole; or null with the reason logged. */
async function fetched(url: string, bytes: true): Promise<Buffer | null>;
async function fetched(url: string, bytes?: false): Promise<string | null>;
async function fetched(url: string, bytes = false): Promise<Buffer | string | null> {
  await pause();
  try {
    const answer = await fetch(url, { headers });
    if (answer.ok) return bytes ? Buffer.from(await answer.arrayBuffer()) : await answer.text();
    console.log(`  ${answer.status} for ${url}: ${(await answer.text()).slice(0, 200).replace(/\s+/g, ' ')}`);
  } catch (error) {
    // One request failing, even partway through its answer, is logged and passed over: the rest still runs.
    console.log(`  no answer from ${url}: ${error instanceof Error ? error.message : String(error)}`);
  }
  return null;
}

/** A sound read from its own page, its preview saved as `file`: null if its licence is not allowed or it cannot be
 *  read whole. Its page is kept in `pages/`, so how it was read can be checked later without Freesound. */
async function soundOf(id: number, file: string, pageName: string): Promise<Found | null> {
  const html = await fetched(`${SITE}/s/${id}/`);
  if (!html) return null;
  writeFileSync(join(out, 'pages', `${pageName}.html`), html);
  const author = authorOf(html, String(id));
  const licence = licenceOf(html);
  const preview = previewOf(html, String(id));
  if (!author || !licence || !allowed.has(licence.name) || !preview) return null;
  const audio = await fetched(preview, true);
  if (!audio) return null;
  writeFileSync(join(out, file), audio);
  const page = `${SITE}/people/${author}/sounds/${id}/`;
  return { freesound: id, name: titleOf(html, String(id), author), author, licence, page, preview, file };
}

const picks: ({ id: string } & Found)[] = [];
const unread: string[] = [];
const report: { id: string; use: string; query: string; candidates: Found[] }[] = [];
/** The report and the picks as far as they go: written after each cue, so a run stopped by its time limit keeps every
 *  candidate it found. */
const save = () => {
  writeFileSync(join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(out, 'picks.json'), `${JSON.stringify(picks, null, 2)}\n`);
};
mkdirSync(join(out, 'pages'), { recursive: true });
mkdirSync(join(out, 'picks'), { recursive: true });
for (const cue of list.cues) {
  if (only.length > 0 && !only.some((name) => cue.id.startsWith(name))) continue;
  const chosen = cue.mix?.map((part) => part.picked) ?? (cue.picked === undefined ? [] : [cue.picked]);
  if (chosen.length > 0) {
    for (const id of new Set(chosen)) {
      const file = cue.mix ? `${cue.id}.${id}` : cue.id;
      const pick = await soundOf(id, `picks/${file}.mp3`, `pick-${file}`);
      console.log(`${cue.id}: picked ${id}, ${pick ? `${pick.name} by ${pick.author}` : 'not read whole'}`);
      if (pick) picks.push({ id: cue.id, ...pick });
      else unread.push(`${cue.id} (${id})`);
    }
    save();
    continue;
  }
  if (cue.keep) continue;
  const heard = new Set(cue.skip ?? []);
  const [least, most] = cue.seconds;
  const search = (filter: string) =>
    `${SITE}/search/?${new URLSearchParams({ q: cue.query, f: filter, s: 'Automatic by relevance' }).toString()}`;
  const duration = `duration:[${least} TO ${most}]`;
  console.log(`${cue.id}: "${cue.query}"`);
  // The licences asked for in the search first; Freesound may name them otherwise, so the length alone after.
  const licences = [...allowed].map((name) => FILTERS[name]).join(' OR ');
  let html = await fetched(search(`${duration} license:(${licences})`));
  let results = html ? resultsOf(html) : [];
  if (results.length === 0) {
    html = (await fetched(search(duration))) ?? html;
    results = html ? resultsOf(html) : [];
  }
  mkdirSync(join(out, cue.id), { recursive: true });
  if (html) writeFileSync(join(out, 'pages', `${cue.id}.html`), html);
  const candidates: Found[] = [];
  // The sounds the list offers by number come first, such as the one the game plays now, then the search's own.
  const named = (cue.offer ?? []).filter((id) => !heard.has(id));
  for (const id of named) {
    const each = await soundOf(id, `${cue.id}/${id}.mp3`, `${cue.id}-${id}`);
    if (each) candidates.push(each);
  }
  const offers = candidates.length;
  for (const { id } of results.slice(0, LOOKED_AT)) {
    if (candidates.length - offers >= OFFERED) break;
    const number = Number(id);
    if (heard.has(number) || named.includes(number)) continue;
    const each = await soundOf(number, `${cue.id}/${id}.mp3`, `${cue.id}-${id}`);
    if (each) candidates.push(each);
  }
  console.log(`  ${results.length} results read, ${candidates.length} kept`);
  report.push({ id: cue.id, use: cue.use, query: cue.query, candidates });
  save();
}
save();
// A search that kept nothing at all, or a pick not read whole, fails the run, so a refusal or a changed page shows.
if (unread.length > 0) console.log(`Picks not read whole: ${unread.join(', ')}. Read pages/ in the download.`);
const empty = report.length > 0 && report.every((cue) => cue.candidates.length === 0);
if (empty) console.log('No candidates for any cue: read pages/ in the download to see why.');
if (unread.length > 0 || empty) process.exitCode = 1;
