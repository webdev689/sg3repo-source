import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

// Run startup and each subsequent refresh with the shipped snapshot. No network, image decoder or GPU is required.
async function launch(hash: string) {
  const noop = () => undefined;
  const elements = new Map<string, object>();
  const element = () => ({
    href: 'https://stargrim.com/play/',
    value: '',
    dataset: {},
    style: {},
    id: '',
    open: false,
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
    classList: { toggle: noop, add: noop, remove: noop },
    focus: noop,
    append: noop,
    scrollIntoView: noop,
    querySelector: noop,
    addEventListener: noop,
    getAttribute: noop,
    setAttribute: noop,
  });
  const location = new URL('https://stargrim.com/launcher/' + hash);
  const context = createContext({
    location,
    history: {
      replaceState: (_state: unknown, _title: string, path: string) => {
        location.href = new URL(path, location).href;
      },
    },
    window: { addEventListener: noop },
    navigator: { onLine: true },
    document: {
      addEventListener: noop,
      createElement: element,
      querySelector: noop,
      dispatchEvent: noop,
      body: element(),
      activeElement: element(),
    },
    $: (selector: string) => {
      if (!elements.has(selector)) elements.set(selector, element());
      return elements.get(selector);
    },
    $$: () => [],
    icon: () => '',
    matchMedia: () => ({ matches: true }),
    setInterval: noop,
    setTimeout: noop,
    clearTimeout: noop,
    URL,
    Event,
    AbortSignal,
    initialDispatch: JSON.parse(read('dispatch.json')) as unknown,
  });
  const run = (source: string): unknown => runInContext(source, context);
  for (const script of ['../field.js', 'launcher.js', 'bulletins.js']) run(read(script));
  run(`const next = structured => ({...structured, revision: structured.revision + '1'});
    const article = {...feed.stories[0], id: 'new-guide', title: 'New guide'};
    const release = {...feed.notes[0], id: 'pr-9999', guideId: article.id};
    let incoming = {...next(feed), notes: [release, ...feed.notes], stories: [article, ...feed.stories]};
    const fetch = async () => ({ok:true, json: async () => incoming});`);
  await run(read('connection.js'));
  return run;
}

test('a new guide link waits for the current feed and keeps following it while open', async () => {
  const run = await launch('#guide/new-guide');
  assert.equal(run("$('#story').open"), true);
  assert.equal(run("$('#story-title').textContent"), 'New guide');
  assert.equal(run('location.hash'), '#guide/new-guide');
  await run(`$('#story .scroll').scrollTop = 137;
    incoming = {...next(feed), stories: [{...article, title:'Updated guide'}, ...initialDispatch.stories],
      notes: [{...release, id:'pr-10000'}, ...initialDispatch.notes]};
    refresh();`);
  assert.equal(run("$('#story-title').textContent"), 'Updated guide');
  assert.equal(run("$('#story .scroll').scrollTop"), 137);
  assert.equal(run("$('#related').onclick(); location.hash"), '#note/pr-10000');
});

test('a rolling release feed never marks a replacement note read when the linked one expires', async () => {
  const run = await launch('#note/pr-9999');
  assert.equal(run('location.hash'), '#note/pr-9999');
  assert.equal(run('seen.size'), 1);
  await run('incoming = {...next(feed), notes: []}; refresh();');
  assert.equal(run('failedCheck'), true);
  assert.equal(run('feed.notes[0].id'), 'pr-9999');
  await run('incoming = {...next(feed), notes: initialDispatch.notes}; refresh();');
  assert.equal(run('location.hash'), '#archive');
  assert.equal(run('seen.size'), 1);
  assert.equal(run('selectedNote'), run('initialDispatch.notes[0].id'));
});

test('an already lost WebGPU device cannot report ready, and every device is released', async () => {
  const run = await launch('');
  run(`let released = 0, lost = Promise.resolve({reason: 'unknown'});
    const adapter = {features: new Set(), requestDevice: async () => ({lost, destroy: () => released++})};
    navigator.gpu = {requestAdapter: async () => adapter};`);
  assert.equal(await run('probeGPU()'), 'device');
  assert.equal(await run('lost = new Promise(() => {}); probeGPU()'), 'ready');
  assert.equal(run('released'), 2);
});
