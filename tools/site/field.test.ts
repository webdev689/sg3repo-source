import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const read = (file: string) => readFileSync(new URL('../../site/' + file, import.meta.url), 'utf8');
interface Film {
  id: string;
  title: string;
  wide?: string;
  src: string;
  captions: string;
  poster: string;
  seconds: number;
  chapters: [number, string][];
  spoilers?: boolean;
}
const page = { stargrimFilms: [] as Film[] };
runInNewContext(read('field.js'), { window: page });
const films = page.stargrimFilms;
const feed = JSON.parse(read('launcher/dispatch.json')) as {
  leadFeature: { id: string; article: string };
  features: { id: string; tag: string }[];
  notes: { id: string; film?: string; chapter?: string }[];
};

test('the launcher and website use one film catalogue and open only listed films', () => {
  for (const [name, script, main] of [
    ['index.html', 'field.js', 'gameplay.js'],
    ['launcher/index.html', '../field.js', 'launcher.js'],
  ] as const) {
    const html = read(name);
    assert.ok(html.includes('src="' + script + '"') && html.indexOf(script) < html.indexOf(main));
    assert.match(read(name.replace('index.html', main)), /window\.stargrimFilms/);
  }
  assert.equal(films.length, 5);
  assert.equal(new Set(films.map((film) => film.src)).size, films.length);
  assert.deepEqual(
    [feed.leadFeature, ...feed.features].map((story) => story.id).sort(),
    Array.from(films, (film) => film.id).sort(),
  );
  assert.equal(films.find((film) => film.id === 'ice')?.spoilers, true);
  assert.match(feed.features.find((story) => story.id === 'ice')?.tag ?? '', /spoilers/i);
  for (const note of feed.notes) {
    if (!note.film) continue;
    const film = films.find((item) => item.id === note.film);
    assert.ok(film, note.id);
    if (note.chapter)
      assert.ok(
        film.chapters.some(([, title]) => title === note.chapter),
        note.id,
      );
  }
});

test('every new film has ordered chapter jumps and a matching press download with captions', () => {
  const press = JSON.parse(read('files.json')) as { groups: Record<string, [string, string, number, string][]> };
  const downloads = press.groups['Video & motion'] ?? [];
  for (const film of films) {
    assert.equal(film.chapters.length, 6);
    assert.equal(film.chapters[0]?.[0], 0);
    let last = -1;
    for (const [seconds, label] of film.chapters) {
      assert.ok(seconds > last && seconds < film.seconds && label.trim(), film.id);
      last = seconds;
    }
    for (const path of [film.src, film.captions]) {
      const row = downloads.find(([, file]) => '/' + file === path);
      assert.ok(
        row && row[2] > 0 && (path === '/film/beyond-sol-r4.mp4' ? row[2] === 357877614 : row[2] <= 25 * 1024 * 1024),
        path,
      );
      assert.equal('/' + row[3], film.poster);
    }
  }
});

test('every guide destination and editorial link resolves to an article in the launcher snapshot', () => {
  const source = JSON.parse(read('launcher/dispatch.json')) as {
    stories: { id: string; related: string }[];
    features: { id: string; guideFirst?: boolean; article: string }[];
    coverage: Record<string, [string, string]>;
  };
  const articles = new Set(source.stories.map((entry) => entry.id));
  const links = Array.from(read('index.html').matchAll(/href="\/launcher\/#guide\/([^"]+)"/g), (match) => match[1]!);
  assert.ok(links.includes('ice') && links.includes('court'));
  for (const name of links) assert.ok(articles.has(name), name);
  assert.ok(articles.has(feed.leadFeature.article));
  for (const entry of source.features) assert.ok(articles.has(entry.article));
  for (const article of source.stories) assert.ok(feed.notes.some((item) => item.id === article.related));
  for (const [release, [headline, guide]] of Object.entries(source.coverage)) {
    assert.match(release, /^pr-\d+$/);
    assert.ok(headline.trim() && articles.has(guide), guide);
  }
  assert.ok(source.features.find((feature) => feature.id === 'ice')?.guideFirst);
  assert.match(read('field.js'), /predates The Last Shift/);
  assert.doesNotMatch(read('index.html') + read('gameplay.js'), /Expeditions are still in testing|in the market/i);
});

test('Beyond Sol leads both players with the original R4 timing and its own artwork', () => {
  const first = films[0]!;
  assert.equal(first.id, 'beyond-sol');
  assert.equal(feed.leadFeature.id, first.id);
  assert.equal(first.title, 'Beyond Sol');
  assert.equal(first.src, '/film/beyond-sol-r4.mp4');
  assert.equal(first.wide, '/film/beyond-sol-wide-r4.jpg');
  assert.equal(first.captions, '/film/beyond-sol-r4.vtt');
  assert.equal(first.seconds, 198.733333);
  assert.equal(first.chapters.find(([, name]) => name === 'Conquest')?.[0], 160.867);
  assert.match(read('index.html'), /data-film="beyond-sol"/);
  assert.equal(films.find((item) => item.id === 'ship')?.src, '/film/ship-r1.mp4');
});

test('first-drop previews use the linked guide and keep local help when a guide is missing', () => {
  const html = read('index.html');
  const links = Array.from(html.matchAll(/<details data-guide-preview>([\s\S]*?)<\/details>/g), ([, body]) => {
    const hash = /href="\/launcher\/(#guide\/[a-z0-9-]+)"/.exec(body ?? '')?.[1];
    assert.ok(hash);
    const fallback = /<p>([\s\S]+?)<\/p>/.exec(body ?? '')?.[1]?.trim();
    assert.ok(fallback);
    const copy = { textContent: fallback };
    return { hash, fallback, copy, querySelector: (key: string) => (key === 'a' ? { hash } : copy) };
  });
  assert.ok(links.length > 0);
  const script = read('media.js');
  const code = script.slice(script.indexOf('function showGuidePreviews'), script.indexOf('async function loadUpdates'));
  const { stories } = JSON.parse(read('launcher/dispatch.json')) as {
    stories: { id: string; lead: string; sections: [string, string][] }[];
  };
  const guides = new Map(stories.map((item) => [item.id, item]));
  const preview = (source: typeof guides) => {
    runInNewContext(code + '\nshowGuidePreviews(source)', { source, $$: () => links });
  };
  preview(new Map());
  for (const link of links) assert.equal(link.copy.textContent, link.fallback);
  preview(guides);
  for (const link of links) {
    const guide = guides.get(link.hash.slice('#guide/'.length));
    assert.ok(guide);
    assert.equal(link.copy.textContent, guide.lead + ' ' + guide.sections[0]![1]);
  }
});
