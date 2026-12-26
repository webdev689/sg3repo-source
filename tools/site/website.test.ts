import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (name: string) => readFileSync(new URL(`../../site/${name}`, import.meta.url), 'utf8');
const PAGE = read('index.html');

test('the picture fetched ahead is the one first shown, and the one its own button chooses', () => {
  const ahead = /<link rel="preload" href="([^"]+)" as="image"/.exec(PAGE)?.[1];
  assert.ok(ahead);
  assert.equal(/<img class="sky visible" src="([^"]+)"/.exec(PAGE)?.[1], ahead);
  const scene = /<button data-scene="([^"]+)"/.exec(PAGE)?.[1];
  assert.equal(new RegExp(`dataset\\.scene === '${scene}' \\? '([^']+)'`).exec(read('page.js'))?.[1], ahead);
});

test('a link to the website posted elsewhere shows its picture large', () => {
  const said = (name: string) =>
    new RegExp(`<meta\\s+(?:property|name)="${name}"\\s+content="([^"]+)"`).exec(PAGE)?.[1] ?? '';
  for (const name of ['og:title', 'og:description', 'og:image:alt']) assert.ok(said(name), name);
  assert.equal(said('og:type'), 'website');
  assert.equal(said('og:url'), 'https://stargrim.com/');
  assert.equal(said('twitter:card'), 'summary_large_image');
  assert.match(
    said('og:image'),
    /^https:\/\/stargrim\.com\/film\/.+\.jpg$/,
    'the picture is named by its whole address',
  );
  assert.ok(Number(said('og:image:width')) >= 1200 && Number(said('og:image:height')) >= 600);
});

test('the press kit shows no file of its largest as the thumbnail', () => {
  // each row is a file's name, its path, its length and the picture shown for it
  const { groups } = JSON.parse(read('files.json')) as { groups: Record<string, [string, string, number, string][]> };
  const rows = Object.values(groups).flat();
  const bytes = new Map(rows.map(([, path, size]) => [path, size]));
  for (const [name, , , shown] of rows) assert.ok((bytes.get(shown) ?? 0) < 1_600_000, name);
});

test('the website and the launcher play the same songs', () => {
  // The two are deployed apart, so each has the table to itself.
  const songs = (name: string) => /^const tracks = \[\n(?:.+\n)+?\];$/m.exec(read(name))?.[0];
  assert.ok(songs('media.js')?.includes('fifth-light'));
  assert.equal(songs('launcher/player.js'), songs('media.js'));
});
