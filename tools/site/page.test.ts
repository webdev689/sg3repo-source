import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const CODE = readFileSync(new URL('../../site/page.js', import.meta.url), 'utf8');
const NAMES = ['overview', 'media', 'development', 'download'];

/** An element, as much of one as the page's script reads. */
class Part {
  readonly classes = new Set<string>();
  readonly classList = {
    add: (name: string) => this.classes.add(name),
    contains: (name: string) => this.classes.has(name),
    toggle: (name: string, held: boolean) => (held ? this.classes.add(name) : this.classes.delete(name)),
  };
  readonly attributes = new Map<string, string>();
  readonly dataset: Record<string, string> = {};
  readonly offsetHeight = 70;
  children: Part[] = [];
  parentElement: Part | null = null;
  hash = '';
  src = '';
  textContent = '';
  top = 0;
  naturalWidth = 0;
  onclick: () => unknown = () => undefined;
  decode: () => Promise<void> = () => Promise.resolve();
  getAttribute = (name: string) => this.attributes.get(name) ?? null;
  setAttribute = (name: string, value: string) => this.attributes.set(name, value);
  removeAttribute = (name: string) => this.attributes.delete(name);
  addEventListener = () => undefined;
  getContext = () => null;
  getBoundingClientRect = () => ({ top: this.top });
  append(...parts: Part[]) {
    for (const part of parts) part.parentElement = this;
    this.children.push(...parts);
  }
  remove() {
    if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((each) => each !== this);
  }
}

/** The page's script run over a stand-in page of four sections, two backgrounds and a window 1,000 high. */
function openPage() {
  const heard = new Map<string, () => void>();
  const one = new Map<string, Part>();
  const part = (selector: string) => one.get(selector) ?? one.set(selector, new Part()).get(selector)!;
  const links = NAMES.map((name) => Object.assign(new Part(), { hash: `#${name}` }));
  const scenes = part('.scenes');
  const views = ['First', 'Second'].map((scene) => {
    const button = new Part();
    button.dataset['scene'] = scene;
    part('.views').append(button);
    return button;
  });
  const first = Object.assign(new Part(), { src: 'art/First.png', naturalWidth: 1 });
  first.classes.add('visible');
  scenes.append(first);
  /** What each new picture does as it is decoded. */
  const net = { made: 0, answer: (image: Part): Promise<void> => (image.naturalWidth = 1) && Promise.resolve() };
  const place = { innerHeight: 1000, innerWidth: 1600, scrollY: 0, location: { hash: '' }, scrollHeight: 5000 };
  const all = (selector: string) =>
    selector === '#nav a, #install'
      ? links
      : selector === '.views button'
        ? views
        : selector === '.sky'
          ? scenes.children
          : [];
  const page: Record<string, unknown> = {
    matchMedia: () => ({ matches: true, addEventListener: () => undefined }),
    IntersectionObserver: class {
      observe = () => undefined;
    },
    Image: class extends Part {
      constructor() {
        super();
        net.made++;
        this.decode = () => net.answer(this);
      }
    },
    addEventListener: (type: string, listener: () => void) => heard.set(type, listener),
    setTimeout: () => 0,
    clearTimeout: () => undefined,
    document: {
      body: part('body'),
      documentElement: place,
      addEventListener: () => undefined,
      querySelectorAll: all,
      querySelector(selector: string) {
        if (selector === 'dialog[open]') return null;
        const src = /^\.scenes img\[src="(.+)"\]$/.exec(selector)?.[1];
        return src
          ? (scenes.children.find((image) => image.src === src) ?? null)
          : (all(selector)[0] ?? part(selector));
      },
    },
  };
  Object.assign(page, place, { location: place.location });
  page['window'] = page;
  runInContext(CODE, createContext(page));
  /** The section the nav marks once the page stands `scrolled` down, its sections' tops where `tops` says. */
  const marked = (scrolled: number, tops: readonly number[], event = 'scroll') => {
    page['scrollY'] = scrolled;
    NAMES.forEach((name, index) => (part(`#${name}`).top = (tops[index] ?? 0) - scrolled));
    heard.get(event)?.();
    return links.filter((link) => link.getAttribute('aria-current') === 'location').map((link) => link.hash.slice(1));
  };
  return { views, scenes, net, marked, location: place.location, notice: part('#notice') };
}

test('a background that could not be fetched is asked for again when it is chosen again', async () => {
  const { views, scenes, net, notice } = openPage();
  const good = net.answer;
  net.answer = () => Promise.reject(new Error('no connection'));
  await views[1]?.onclick();
  assert.equal(notice.textContent, 'This scene could not load. Select it to retry.');
  assert.deepEqual(
    scenes.children.map((image) => image.src),
    ['art/First.png'],
  );
  net.answer = good;
  await views[1]?.onclick();
  assert.equal(net.made, 2);
  assert.deepEqual(
    scenes.children.filter((image) => image.classes.has('visible')).map((image) => image.src),
    ['art/Second.png'],
  );
});

test('a background that was fetched and then fails to decode stays, as it may be the one on show', async () => {
  const { views, scenes } = openPage();
  const [first] = scenes.children;
  assert.ok(first);
  first.decode = () => Promise.reject(new Error('no memory'));
  await views[0]?.onclick();
  assert.deepEqual(scenes.children, [first]);
});

test("the nav marks the section chosen, on a window too tall for the page's last ones to rise to its top", () => {
  const { marked, location } = openPage();
  const tops = [0, 2500, 4300, 4700];
  assert.deepEqual(marked(0, tops), ['overview']);
  assert.deepEqual(marked(2450, tops), ['media']);
  assert.deepEqual(marked(4000, tops), ['download'], 'at the foot, with none chosen');
  location.hash = '#development';
  assert.deepEqual(marked(4000, tops), ['development']);
  location.hash = '#download';
  assert.deepEqual(marked(4000, tops, 'hashchange'), ['download'], 'chosen at the foot, where nothing scrolls');
  assert.deepEqual(marked(3900, tops), ['media'], 'a little up from the foot');
});
