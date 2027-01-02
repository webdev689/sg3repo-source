// The desks of Sol Court and the vessel for their tests, which Node runs without a browser: a page that reads their own
// markup and answers their selectors, focus, dialogs and events as a browser does, and a crew behind them whose answers
// come when a test lets them.
import type { Choice } from '../platform/messages.ts';
import { crewOf, now } from '../../../shared/crew/crewForTests.ts';
import { type CrewOrder, runOrder } from '../../../shared/crew/crewOrder.ts';
import type { Roster } from '../../../shared/crew/recruitRoster.ts';
import type { EnvoyMenu } from '../platform/envoys.ts';
import type { CrewBook } from './crewBook.ts';
import { envoyScreen } from './envoyScreen.ts';

const EMPTY = ['br', 'hr', 'img', 'input'];
const ENTITIES: Readonly<Record<string, string>> = { amp: '&', gt: '>', lt: '<', quot: '"' };
const TAGS = /<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
const MARKS = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|([^\s>]+)))?/g;
/** A part of a selector: a tag, an id, a class, a mark, or a word after a colon with what its brackets hold. */
const PARTS =
  /[\w-]+|\*|([#.])([\w-]+)|\[([\w-]+)(?:=(?:"([^"]*)"|([^\]]*)))?\]|:([\w-]+)(?:\(((?:[^()]|\([^()]*\))*)\))?/g;
/** What a desk hears through `onclick` and the like. */
const HEARD = ['click', 'change', 'keydown', 'cancel', 'close', 'dragstart', 'dragover', 'drop', 'dragend'];

type Fits = (one: Piece) => boolean;
type Handler = ((event: Event) => unknown) | null;

const read = (text: string) => text.replace(/&(\w+);/g, (whole, name: string) => ENTITIES[name] ?? whole);

/** An element, and the page itself, which is the last around each. */
export class Piece extends EventTarget {
  readonly tag: string;
  readonly page: DeskPage;
  around: Piece | null = null;
  within: (Piece | string)[] = [];
  scrollTop = 0;
  scrollLeft = 0;
  readonly clientHeight = 100;
  readonly style: Readonly<Record<string, unknown>> = { setProperty: () => undefined };
  readonly dataset: Record<string, string | undefined>;
  private readonly marks = new Map<string, string>();
  private readonly handlers = new Map<string, Handler>();
  /** Those who hear an event on its way in, before any who hear it on its way out. */
  private readonly early = new EventTarget();
  private opener: Piece | undefined;

  constructor(tag: string, page?: DeskPage) {
    super();
    this.tag = tag;
    this.page = page ?? (this as unknown as DeskPage);
    const mark = (key: string) => 'data-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());
    this.dataset = new Proxy<Record<string, string | undefined>>(
      {},
      {
        get: (_none, key: string) => this.marks.get(mark(key)),
        set: (_none, key: string, value) => !!this.marks.set(mark(key), String(value)),
        ownKeys: () => [...this.marks.keys()].flatMap((name) => (name.startsWith('data-') ? [name.slice(5)] : [])),
        getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true }),
      },
    );
  }

  getAttribute = (name: string) => this.marks.get(name) ?? null;
  hasAttribute = (name: string) => this.marks.has(name);
  setAttribute = (name: string, value: string) => void this.marks.set(name, value);
  removeAttribute = (name: string) => void this.marks.delete(name);
  toggleAttribute(name: string, set = !this.marks.has(name)) {
    if (set) this.marks.set(name, '');
    else this.marks.delete(name);
  }

  get textContent(): string {
    return this.within.map((each) => (typeof each === 'string' ? each : each.textContent)).join('');
  }
  set textContent(text: string) {
    this.empty();
    this.within = [text];
  }
  set innerHTML(html: string) {
    this.empty();
    this.insertAdjacentHTML('beforeend', html);
  }
  set outerHTML(html: string) {
    const [made] = parse(html, this.page);
    if (made && typeof made !== 'string') this.replaceWith(made);
  }
  insertAdjacentHTML(where: 'beforeend', html: string) {
    if (where !== 'beforeend') throw Error(where);
    this.append(...parse(html, this.page));
  }
  append(...pieces: (Piece | string)[]) {
    for (const each of pieces) {
      if (typeof each !== 'string') {
        each.remove();
        each.around = this;
      }
      this.within.push(each);
    }
  }
  remove() {
    if (this.around) this.around.within = this.around.within.filter((each) => each !== this);
    this.around = null;
  }
  replaceWith(other: Piece) {
    const { around } = this;
    if (!around) return;
    other.remove();
    other.around = around;
    around.within = around.within.map((each) => (each === this ? other : each));
    this.around = null;
  }
  private empty() {
    for (const each of this.children) each.around = null;
    this.within = [];
  }

  get ownerDocument() {
    return this.page;
  }
  get children() {
    return this.within.filter((each) => typeof each !== 'string');
  }
  get isConnected(): boolean {
    return [...this.path()].at(-1) === this.page;
  }
  contains = (other: Piece | null) => !!other && [...other.path()].includes(this);
  *path(): Generator<Piece> {
    yield this;
    if (this.around) yield* this.around.path();
  }
  *inside(): Generator<Piece> {
    for (const each of this.children) {
      yield each;
      yield* each.inside();
    }
  }
  matches = (selector: string) => fitting(selector)(this);
  closest = (selector: string) => [...this.path()].find(fitting(selector)) ?? null;
  querySelector = (selector: string) => this.querySelectorAll(selector)[0] ?? null;
  querySelectorAll = (selector: string) => [...this.inside()].filter(fitting(selector));

  /** Whether it is shown, which is all the desks ask its width for. */
  get offsetWidth(): number {
    const folded = (one: Piece) =>
      one.hidden ||
      (one.tag === 'dialog' && !one.open) ||
      (one.around?.tag === 'details' && !one.around.open && one.tag !== 'summary');
    return this.isConnected && ![...this.path()].some(folded) ? 10 : 0;
  }
  getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 });
  scrollIntoView = () => undefined;

  override addEventListener(...[type, listener, how]: Parameters<EventTarget['addEventListener']>) {
    if (how === true) this.early.addEventListener(type, listener);
    else super.addEventListener(type, listener, how);
  }
  /** The event goes in from the page to this one and, where it bubbles, out again. */
  override dispatchEvent(event: Event): boolean {
    Object.defineProperty(event, 'target', { configurable: true, value: this });
    // A handler may take this one out of the page: the way out stays what it was.
    const way = [...this.path()];
    for (const each of way.toReversed()) if (!event.cancelBubble) each.early.dispatchEvent(event);
    for (const each of event.bubbles ? way : [this]) if (!event.cancelBubble) each.hear(event);
    return !event.defaultPrevented;
  }
  private hear = (event: Event) => super.dispatchEvent(event);
  /** A handler keeps the place among the listeners that it took first. */
  handler(type: string, next?: Handler): Handler {
    if (next === undefined) return this.handlers.get(type) ?? null;
    if (!this.handlers.has(type)) this.addEventListener(type, (event) => void this.handlers.get(type)?.(event));
    this.handlers.set(type, next);
    return next;
  }
  click() {
    if (this.disabled) return;
    if (this.tag === 'summary') this.around!.open = !this.around!.open;
    this.dispatchEvent(new Event('click', { bubbles: true, cancelable: true }));
  }

  /** Nothing behind an open dialog takes the focus, nor what is not shown. One taken out of the page holds nothing. */
  focus() {
    const open = this.page.layers.findLast((each) => each.isConnected);
    if (this.offsetWidth && !this.disabled && (!open || open.contains(this))) this.page.focused = this;
  }
  showModal() {
    this.opener = this.page.activeElement;
    this.open = true;
    this.page.layers.push(this);
    this.querySelector('button:enabled')?.focus();
  }
  /** The focus goes back at once to what had it, and those who listen hear of it later. */
  close() {
    if (!this.open) return;
    this.open = false;
    this.page.layers = this.page.layers.filter((each) => each !== this);
    this.opener?.focus();
    setTimeout(() => this.dispatchEvent(new Event('close')));
  }

  get id() {
    return this.marks.get('id') ?? '';
  }
  set id(value: string) {
    this.marks.set('id', value);
  }
  set className(value: string) {
    this.marks.set('class', value);
  }
  get open() {
    return this.marks.has('open');
  }
  set open(shown: boolean) {
    this.toggleAttribute('open', shown);
  }
  get disabled() {
    return this.marks.has('disabled');
  }
  set disabled(off: boolean) {
    this.toggleAttribute('disabled', off);
  }
  get hidden() {
    return this.marks.has('hidden');
  }
  set hidden(away: boolean) {
    this.toggleAttribute('hidden', away);
  }
  set tabIndex(place: number) {
    this.marks.set('tabindex', String(place));
  }

  get options() {
    return this.querySelectorAll('option');
  }
  get selectedIndex() {
    return this.options.findIndex((each) => each.hasAttribute('selected'));
  }
  set selectedIndex(index: number) {
    for (const [i, each] of this.options.entries()) each.toggleAttribute('selected', i === index);
  }
  get value() {
    return this.options[Math.max(0, this.selectedIndex)]?.getAttribute('value') ?? '';
  }
  set value(value: string) {
    this.selectedIndex = this.options.findIndex((each) => each.getAttribute('value') === value);
  }
}
for (const type of HEARD)
  Object.defineProperty(Piece.prototype, 'on' + type, {
    get(this: Piece) {
      return this.handler(type);
    },
    set(this: Piece, next: Handler) {
      this.handler(type, next);
    },
  });

class Button extends Piece {}
class Select extends Piece {}
const KINDS: Readonly<Record<string, typeof Piece>> = { button: Button, select: Select };
const made = (tag: string, page: DeskPage) => new (KINDS[tag] ?? Piece)(tag, page);

function parse(html: string, page: DeskPage): (Piece | string)[] {
  const top = new Piece('top', page);
  let [into, end]: [Piece, number] = [top, 0];
  for (const found of html.matchAll(TAGS)) {
    const [whole, closed, opened, marks = '', alone, text] = found;
    if (found.index !== end) break;
    end += whole.length;
    if (text !== undefined) into.append(read(text));
    else if (closed) into = [...into.path()].find((each) => each.tag === closed)?.around ?? into;
    else if (opened) {
      const piece = made(opened, page);
      for (const [, name, quoted, bare] of marks.matchAll(MARKS)) piece.setAttribute(name!, read(quoted ?? bare ?? ''));
      into.append(piece);
      if (!alone && !EMPTY.includes(opened)) into = piece;
    }
  }
  if (end !== html.length) throw Error('Markup that is not read: ' + html.slice(end, end + 80));
  return top.within;
}

/** `text` in its parts between the `mark`s outside any bracket. */
function split(text: string, mark: string) {
  const parts = [''];
  let depth = 0;
  for (const letter of text) {
    depth += Number('(['.includes(letter)) - Number(')]'.includes(letter));
    if (letter === mark && !depth) parts.push('');
    else parts.push(parts.pop()! + letter);
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}
const known = new Map<string, Fits>();
/** What tells the elements `selector` finds. */
function fitting(selector: string): Fits {
  let fits = known.get(selector);
  if (!fits) {
    const each = split(selector, ',').map(chain);
    fits = (one) => each.some((found) => found(one));
    known.set(selector, fits);
  }
  return fits;
}
/** The last step fits the element, and each before it an element further out. */
function chain(selector: string): Fits {
  const [last, ...outer] = split(selector, ' ').map(step).toReversed();
  return (one) => {
    if (!last!(one)) return false;
    let around = one.around;
    for (const fits of outer) {
      around = (around && [...around.path()].find(fits)) ?? null;
      if (!around) return false;
      around = around.around;
    }
    return true;
  };
}
function step(selector: string): Fits {
  const all: Fits[] = [];
  let length = 0;
  for (const [whole, sign, name, mark, quoted, bare, word, inner] of selector.matchAll(PARTS)) {
    length += whole.length;
    const value = quoted ?? bare;
    if (sign === '#') all.push(({ id }) => id === name);
    else if (sign) all.push((one) => !!one.getAttribute('class')?.split(' ').includes(name!));
    else if (mark)
      all.push((one) => one.hasAttribute(mark) && (value ?? one.getAttribute(mark)) === one.getAttribute(mark));
    else if (word) all.push(state(word, inner));
    else if (whole !== '*') all.push(({ tag }) => tag === whole);
  }
  if (length !== selector.length) throw Error('A selector that is not read: ' + selector);
  return (one) => all.every((fits) => fits(one));
}
function state(word: string, inner?: string): Fits {
  const fits = inner && fitting(inner);
  if (word === 'is' && fits) return fits;
  if (word === 'not' && fits) return (one) => !fits(one);
  if (word === 'enabled') return (one) => ['button', 'input', 'select'].includes(one.tag) && !one.disabled;
  if (word === 'disabled') return ({ disabled }) => disabled;
  if (word === 'focus' || word === 'focus-visible') return (one) => one.page.activeElement === one;
  throw Error('A selector that is not read: ' + word);
}

/** The page: its elements, the dialogs open over it and what has the focus. */
export class DeskPage extends Piece {
  readonly body: Piece;
  /** The dialogs open, the one on top last. */
  layers: Piece[] = [];
  focused: Piece | undefined;

  constructor() {
    super('page');
    this.body = new Piece('body', this);
    this.append(this.body);
  }
  get activeElement(): Piece {
    return this.focused?.isConnected ? this.focused : this.body;
  }
  createElement = (tag: string) => made(tag, this);
  getElementById = (id: string) => this.querySelector('#' + id);
  /** The one element `selector` finds. Fails where there is none. */
  find(selector: string): Piece {
    const found = this.querySelector(selector);
    if (!found) throw Error('The page has no ' + selector);
    return found;
  }
  /** A key pressed on what has the focus. */
  press(key: string) {
    const event = Object.assign(new Event('keydown', { bubbles: true, cancelable: true }), { key });
    this.activeElement.dispatchEvent(event);
    return event;
  }
}

/** A page of its own for a test, where the desks' code looks for the browser's. */
export function openPage(): DeskPage {
  const page = new DeskPage();
  const window = Object.assign(new EventTarget(), {
    setInterval: () => 0,
    setTimeout: () => 0,
    matchMedia: () => ({ matches: false }),
  });
  class KeyboardEvent extends Event {
    readonly key: string;
    constructor(type: string, how: KeyboardEventInit) {
      super(type, how);
      this.key = how.key ?? '';
    }
  }
  const names = { document: page, window, KeyboardEvent, Element: Piece, HTMLElement: Piece };
  for (const [name, value] of Object.entries({ ...names, HTMLButtonElement: Button, HTMLSelectElement: Select }))
    Object.defineProperty(globalThis, name, { configurable: true, value });
  return page;
}
/** Waits for the answers and the events under way. */
export const settled = () => new Promise<void>((done) => setTimeout(done, 5));

/** The desk of `menu`, open over a crew of two as `change` leaves it, whose orders are done as the accounts do them. */
export async function openDesk(menu: Partial<EnvoyMenu>, change: (crew: Roster) => void = () => undefined) {
  const page = openPage();
  const crew = crewOf(2);
  crew.have(change);
  const orders: CrewOrder[] = [];
  const choices: Choice[] = [];
  let [answer, hear] = [Promise.resolve(), (): void => undefined];
  const book: CrewBook = {
    ...{ open: crew.open, now: () => now, titles: () => null },
    watch(update) {
      hear = update;
      return () => undefined;
    },
    async ask(order) {
      if (!order) return;
      orders.push(order);
      await answer;
      runOrder(crew.open, crew.owner, order, now);
    },
  };
  const screen = envoyScreen(
    (choice) => choices.push(choice),
    () => undefined,
    () => book,
  );
  const { alias: commander, survivor } = crew.owner;
  const asked = { index: 1, name: 'Mill', commander, lines: ['Well met.'], localCrew: false, steady: true };
  screen.show({ ...asked, ...(survivor && { survivor }), ...menu });
  await settled();
  return {
    ...{ page, crew, orders, choices },
    /** Has the answers wait until this one is given, with why not where it is refused. */
    late: () => {
      let give: (why?: string) => void;
      answer = new Promise((done, failed) => (give = (why) => (why ? failed(Error(why)) : done())));
      return async (why?: string) => {
        give(why);
        await settled();
      };
    },
    /** The crew is changed elsewhere, as at a desk on another device. */
    elsewhere: async (done: (crew: Roster) => void) => {
      crew.have(done);
      hear();
      await settled();
    },
    /** Presses what `selector` finds, which takes the focus. */
    press: async (selector: string) => {
      const found = page.find(selector);
      found.focus();
      found.click();
      await settled();
    },
    /** Presses the pad's `button` and lets it go. */
    tap: async (button: number) => {
      const pad = { standard: true, buttons: [], axes: [] };
      screen.pad({ ...pad, pressed: Array.from({ length: 17 }, (_none, i) => i === button) });
      screen.pad({ ...pad, pressed: [] });
      await settled();
    },
  };
}
