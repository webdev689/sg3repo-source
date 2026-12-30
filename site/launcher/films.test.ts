import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

// Run the shipped catalogue, carousel and player. Stop at the media request and guide dialog.
function launch(legacyCache = false) {
  const elements = new Map<string, object>();
  const noop = () => undefined;
  const element = () => ({
    href: 'https://stargrim.com/play/',
    classList: { toggle: noop },
    dataset: {},
    style: { setProperty: noop },
    track: {},
    open: false,
    showModal() {
      this.open = true;
    },
    querySelector: () => null,
    hasAttribute: () => false,
    scrollIntoView: noop,
    contains: () => false,
    removeAttribute: noop,
    load: noop,
    paused: true,
    addEventListener: noop,
    setAttribute: noop,
    append: noop,
    replaceChildren: noop,
    pause: noop,
    childElementCount: 1,
  });
  const select = (selector: string) => {
    if (!elements.has(selector)) elements.set(selector, element());
    return elements.get(selector);
  };
  const context = createContext({
    window: { addEventListener: noop },
    document: { body: element(), addEventListener: noop, createElement: element },
    $: select,
    $$: () => [],
    icon: () => '',
    URL,
    location: new URL('https://stargrim.com/launcher/'),
    matchMedia: () => ({ matches: true }),
    clearTimeout,
    initialDispatch: JSON.parse(read('dispatch.json')) as unknown,
  });
  const run = (source: string): unknown => runInContext(source, context);
  if (legacyCache) {
    run(`const legacy = {...initialDispatch, revision: initialDispatch.revision + '010000'};
      delete legacy.leadFeature;
      const localStorage = { getItem: key => key.endsWith('.feed') ? JSON.stringify(legacy) : null };`);
  }
  for (const script of ['../field.js', 'launcher.js', 'player.js']) run(read(script));
  run(`let request;
    film.getAttribute = key => film[key];
    film.removeAttribute = key => delete film[key];
    film.play = () => {
      request = film.src + '#' + film.currentTime;
      return Promise.resolve();
    };
    function dismiss() { theater.open = false; theater.onclose(); }
    function openStory(id) { request = id; }
    renderFeatures();`);
  return run;
}

test('the lead, Videos and the first film agree while every prior story keeps its actions', () => {
  const run = launch();
  assert.equal(run('validFeed(feed)'), true);
  assert.equal(run('featuresOf(feed).map(item => item.id).join()'), 'beyond-sol,ice,ship,harbor,search');
  assert.equal(run('library.map(item => item.id).join()'), 'beyond-sol,ship,harbor,search,ice,signal');
  assert.equal(run('imageSource(featuresOf(feed)[0])'), '/film/beyond-sol-wide-r4.jpg');
  assert.match(String(run('spotlight.innerHTML')), /Devlog 01.*3:19.*Watch devlog/);
  assert.equal(run("$('#back').onclick(); $('#next').onclick(); request"), undefined);
  assert.equal(run("$('#news').dataset.story"), 'beyond-sol');
  assert.equal(run("$('#primary').onclick(); request"), '/film/beyond-sol-r4.mp4#0');
  assert.equal(run('theater.open'), true);
  assert.equal(run('dismiss(); film.src'), undefined);
  assert.equal(run("$('#extra').onclick(); request"), 'court');
  assert.equal(run("showSlide(1); $('#primary').onclick(); request"), 'ice');
  assert.equal(run("$('#extra').onclick(); request"), '/film/ice-r1.mp4#0');
  assert.equal(run("dismiss(); $('#watch').onclick(); request"), '/film/beyond-sol-r4.mp4#0');
  run('dismiss()');
  for (const [index, id, guide] of [
    [2, 'ship', 'deploy'],
    [3, 'harbor', 'return'],
    [4, 'search', 'hollow'],
  ] as const) {
    assert.equal(run(`showSlide(${index}); $('#primary').onclick(); request`), `/film/${id}-r1.mp4#0`);
    assert.equal(run("dismiss(); $('#extra').onclick(); request"), guide);
  }
});

test('a prior four-story cache keeps its newer notes and gains one lead without changing the feed on disk', () => {
  const run = launch(true);
  assert.equal(run('feed.revision === legacy.revision'), true);
  assert.equal(run('featuresOf(feed)[0].id'), 'beyond-sol');
  assert.equal(run('feed.features.length'), 4);
  assert.equal(run("validFeed({...feed, leadFeature: {...initialDispatch.leadFeature, article: 'missing'}})"), false);
  assert.equal(run('validFeed({...feed, leadFeature: feed.features[0]})'), false);
  assert.equal(run("featuresOf({...feed, leadFeature: {id: 'unknown'}}).length"), 4);
});
