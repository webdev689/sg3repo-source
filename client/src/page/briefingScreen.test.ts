// The briefing's screen on a stand-in page: its keys, its controller, the landing moved by hand and the lock-in.
// What the page does for a player who stands ready on a pad, with no screen, is here as well.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { crewOf, now } from '../../../shared/crew/crewForTests.ts';
import { rankForService, rankNames } from '../../../shared/crew/serviceRank.ts';
import type { BriefCompany, BriefDrop, BriefingChoice, BriefingMenu, BriefMap } from '../platform/briefing.ts';
import type { Pad } from '../platform/input.ts';
import type { CrewBook } from './crewBook.ts';
import { briefingScreen } from './briefingScreen.ts';

/** An element of the stand-in page: each selector finds one of its own, a control in view. */
class Piece extends EventTarget {
  readonly dataset: Record<string, string> = {};
  readonly offsetWidth = 10;
  readonly clientWidth = 0;
  readonly isConnected = true;
  private readonly found = new Map<string, Piece>();
  textContent = '';
  innerHTML = '';
  hidden = false;
  disabled = false;
  tabIndex = 0;
  scrollTop = 0;
  readonly flags = new Map<string, unknown>();
  setAttribute = (name: string, value: string) => void this.flags.set(name, value);
  toggleAttribute = (name: string, shown: boolean) => void this.flags.set(name, shown);
  append = () => undefined;
  remove = () => undefined;
  scrollIntoView = () => undefined;
  contains = (one: unknown) => one === this || [...this.found.values()].includes(one as Piece);
  closest = () => this;
  getContext = () => null;
  getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 200 });
  focus = () => void (page.activeElement = this);
  querySelectorAll = (selector: string): Piece[] =>
    selector === 'button:enabled, #brMap' ? [this.querySelector('[data-do=next]'), this.querySelector('#brMap')] : [];
  querySelector(selector: string): Piece {
    if (!this.found.has(selector)) this.found.set(selector, new Piece());
    return this.found.get(selector)!;
  }
}
class Button extends Piece {
  chosen = false;
  matches = () => this.chosen;
}
class Page extends EventTarget {
  readonly body = new Piece();
  readonly made: Piece[] = [];
  activeElement: Piece = this.body;
  hidden = false;
  readonly createElement = () => {
    this.made.push(new Piece());
    return this.made.at(-1)!;
  };
  readonly getElementById = () => this.body;
}

let page = new Page(),
  frames: ((now: number) => void)[] = [];
const root = () => page.made[0]!;
const alone = 'Recruit soldiers in Sol Court to fill the pads.';
/** A commander who has no crew. */
const crew: CrewBook = {
  open: () => ({ getItem: () => null, setItem: () => undefined }),
  ask: () => Promise.resolve(),
  watch: () => () => undefined,
  now: () => Date.now(),
  titles: () => null,
};
const names = [
  ...['document', 'window', 'Element', 'HTMLElement', 'HTMLButtonElement', 'ResizeObserver'],
  ...['requestAnimationFrame', 'cancelAnimationFrame'],
];
const kept = names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
beforeEach(() => {
  [page, frames] = [new Page(), []];
  const made: Record<string, unknown> = {
    ...{ document: page, Element: Piece, HTMLElement: Piece, HTMLButtonElement: Button },
    window: Object.assign(new EventTarget(), { devicePixelRatio: 1 }),
    ResizeObserver: class {
      observe = () => undefined;
      disconnect = () => undefined;
    },
    requestAnimationFrame: (then: (now: number) => void) => frames.push(then),
    cancelAnimationFrame: () => undefined,
  };
  for (const name of names) Object.defineProperty(globalThis, name, { configurable: true, value: made[name] });
});
afterEach(() => {
  for (const [name, was] of kept)
    if (was) Object.defineProperty(globalThis, name, was);
    else Reflect.deleteProperty(globalThis, name);
});

const menu: BriefingMenu = {
  ...{ world: 'Kestrel', site: 'High Kite', kind: 'open', level: 1, support: ['Gatling'], steady: false, touch: false },
  soldier: { name: 'Bram Li', call: 'Slip', record: null },
  gun: { name: 'Crimson', icon: 2 },
  ...{ commander: 'Mariner', commanderLevel: 30, localCrew: true, shared: false },
  ...{ leads: true, locked: false, squad: [] },
};
const drop: BriefDrop = { x: 0, z: 0, asked: { x: 0, z: 0 }, moved: 0 };
function mapOf(more: Partial<BriefMap> = {}) {
  let closed = 0;
  const map: BriefMap = {
    ...{ kind: 'open', level: 1, picture: { close: () => void closed++ } as ImageBitmap, west: -400, north: -400 },
    ...{
      metres: 800,
      middle: { x: 0, z: 0 },
      reach: 394,
      gates: [],
      posts: [],
      exit: { x: 0, z: 200 },
      arrival: 45,
      camps: [],
    },
    jobs: [{ task: 'machine', name: 'Mill', x: 30, z: 40 }],
    ...more,
  };
  return { map, closed: () => closed };
}

function open(shown = mapOf(), crewed = crew, more: Partial<BriefingMenu> = {}) {
  const asked: BriefingChoice[] = [],
    cues: string[] = [],
    screen = briefingScreen(
      (choice) => void (choice.kind === 'briefing' && asked.push(choice.asked)),
      (cue) => void cues.push(cue),
      () => crewed,
    );
  screen.show({ open: { ...menu, ...more } });
  const map = () => screen.show({ map: shown.map, drop });
  const key = (name: string, code = name, more = {}) =>
    page.dispatchEvent(
      Object.assign(new Event('keydown', { cancelable: true }), { key: name, code, repeat: false, ...more }),
    );
  const up = (name: string, code = name) => {
    const lifted = Object.assign(new Event('keyup', { bubbles: true }), { key: name, code });
    page.dispatchEvent(lifted);
    assert.equal(lifted.cancelBubble, false, 'the game hears a key let go');
  };
  const frame = (now: number) => {
    const due = frames;
    frames = [];
    for (const then of due) then(now);
  };
  const said = () => root().querySelector('#brSaid').textContent;
  // Who goes is said as it opens, and is in the way of most of what is looked at here.
  const opened = asked.splice(0);
  return { screen, asked, cues, opened, map, key, up, frame, said };
}
const actions = (asked: readonly BriefingChoice[]) => asked.map(({ action }) => action);

test('the guide follows the two surveyed armies through a change of sides and clears with the map', () => {
  const posts: BriefMap['posts'] = [
    { letter: 'A', name: 'Landing', x: 0, z: 0, holder: 'ours' },
    { letter: 'B', name: 'Depot', x: 80, z: 0, holder: 'theirs' },
  ];
  const field = (sides?: BriefMap['sides']) => ({
    map: mapOf({ kind: 'conquest', ...(sides && { sides }), jobs: [], camps: [], posts }).map,
    drop: { ...drop, post: 0 },
  });
  const { screen } = open(undefined, crew, { kind: 'conquest', leads: false });
  const orders = () => root().querySelector('#brOrders').innerHTML;
  assert.doesNotMatch(orders(), /How each army fights/);
  screen.show(field({ ours: 'Crimson', theirs: 'Jovian' }));
  assert.match(orders(), /Allies · Crimson.*Cut off enemy reinforcements.*Enemy · Jovian.*Watch your flanks/s);
  screen.show(field({ ours: 'Jovian', theirs: 'Crimson' }));
  assert.match(orders(), /Allies · Jovian.*pressure on the front.*Enemy · Crimson.*Strike a weaker post/s);
  screen.show(field({ ours: 'Saturnian', theirs: 'Dorset' }));
  assert.match(orders(), /Allies · Saturnian.*threatened post.*Enemy · Dorset.*once seen/s);
  assert.doesNotMatch(orders(), /Crimson|Jovian/);
  screen.show(field());
  assert.doesNotMatch(orders(), /How each army fights/);
  screen.show(field({ ours: 'Dorset', theirs: 'Saturnian' }));
  assert.match(orders(), /Allies · Dorset.*Cover the scouts.*Enemy · Saturnian.*second post/s);
  screen.show({ failed: 'Map unavailable' });
  assert.doesNotMatch(orders(), /How each army fights/);
});

test('Enter goes on to the squad and locks the mission in, and not before there is a map', () => {
  const { asked, opened, map, key, said } = open();
  assert.deepEqual(opened, [{ action: 'stand', squad: [] }]);
  key('Enter');
  assert.equal(said(), '');
  map();
  page.activeElement = page.body;
  key('Enter');
  assert.deepEqual([said(), asked], [alone, []]);
  page.activeElement = page.body;
  key('Enter');
  assert.deepEqual(asked, [{ action: 'lock', squad: [] }]);
});

test('one that is locked in says so, and that a change to it closes the pads', () => {
  const { map, said, asked } = open(mapOf(), crew, { locked: true });
  map();
  assert.equal(said(), 'Locked in. A change closes the pads.');
  const level = new Button();
  level.dataset['do'] = 'level:3';
  root().dispatchEvent(Object.defineProperty(new Event('click'), 'target', { value: level }));
  assert.deepEqual(asked, [{ action: 'mission', mission: 'open', level: 3 }]);
  assert.equal(said(), '');
});

test('at a pad, with no screen, the page says who can go now and sounds the seconds until they do', () => {
  const { screen, asked, cues } = open();
  screen.show(null);
  cues.length = 0;
  screen.show({ gather: ['a'] });
  const [gone] = asked;
  assert.ok(gone?.action === 'go');
  assert.deepEqual(
    [gone.squad, gone.supplies],
    [[], { pouch: false, patch: 0 }],
    'a commander with no crew goes alone',
  );
  for (const count of [3, 2, 1, 0, 0]) screen.show({ count });
  assert.deepEqual(cues, ['menu.open', 'menu.move', 'menu.move', 'menu.close']);
});

test('Enter on a choice already made goes on, and on any other it is that button’s own', () => {
  const { map, key, said } = open();
  map();
  const choice = new Button();
  root().contains = () => true;
  page.activeElement = choice;
  assert.equal(key('Enter'), true, 'the press is left to the button');
  assert.equal(said(), 'Pick a point on the map to land there.');
  choice.chosen = true;
  assert.equal(key('Enter'), false);
  assert.equal(said(), alone);
});

test('Escape goes back to the mission, then leaves for the galaxy map', () => {
  const { asked, map, key, said } = open();
  map();
  page.activeElement = page.body;
  key('Enter');
  assert.equal(said(), alone);
  key('Escape');
  assert.equal(said(), 'Pick a point on the map to land there.');
  key('Escape', 'Escape', { repeat: true });
  assert.deepEqual(asked, [], 'a held key does not go on to leave');
  key('Escape');
  assert.deepEqual(actions(asked), ['leave']);
});

test('W, A, S and D move the landing while they are held, and land it when let go, inside the map', () => {
  const { asked, map, key, up, frame } = open();
  map();
  key('w', 'KeyW');
  const [first] = asked;
  assert.ok(first?.action === 'aim' && first.z === -4 && first.x === 0, 'a tap moves it a step');
  const start = performance.now();
  for (let n = 1; n < 400; n++) frame(start + n * 50);
  const far = asked.at(-1)!;
  assert.ok(far.action === 'aim' && Math.abs(far.z + 385) < 0.01, 'never past the edge');
  up('w', 'KeyW');
  frame(start + 21_000);
  assert.deepEqual(asked.at(-1), { ...far, action: 'drop' });
  const count = asked.length;
  frame(start + 21_050);
  assert.equal(asked.length, count);
});

test('the arrows move the landing from the map alone, and the focus from everywhere else', () => {
  const { asked, map, key } = open();
  map();
  key('ArrowUp');
  assert.equal(asked.length, 0);
  page.activeElement = root().querySelector('#brMap');
  key('ArrowLeft');
  assert.ok(asked[0]?.action === 'aim' && asked[0].x === -4);
});

test('a controller moves the landing with its stick, and a button still held is not pressed again', () => {
  const { screen, asked, map, frame, said } = open();
  const pad = (axes: number[], ...held: number[]): Pad => ({
    ...{ standard: true, axes, buttons: [] },
    pressed: [...Array(17).keys()].map((i) => held.includes(i)),
  });
  map();
  screen.pad(pad([0.1, 0.1]));
  frame(performance.now() + 50);
  assert.equal(asked.length, 0, 'a stick at rest is never quite still');
  screen.pad(pad([1, 0]));
  frame(performance.now() + 50);
  const moved = asked.at(-1)!;
  assert.ok(moved.action === 'aim' && moved.x > 1 && moved.z === 0);
  screen.pad(pad([0, 0]));
  frame(performance.now() + 100);
  assert.equal(asked.at(-1)!.action, 'drop');
  screen.pad(pad([0, 0], 5));
  assert.equal(said(), alone);
  screen.pad(pad([0, 0], 5, 1));
  assert.equal(said(), 'Pick a point on the map to land there.');
  screen.pad(pad([0, 0], 1));
  assert.deepEqual(
    actions(asked).filter((act) => act === 'leave'),
    [],
    'held, not pressed again',
  );
});

test('a map of a mission no longer picked is let go, and closing the briefing lets go of the one shown', () => {
  const other = mapOf({ level: 4 }),
    shown = mapOf(),
    { screen, said, map } = open(shown);
  screen.show({ map: other.map, drop });
  assert.deepEqual([other.closed(), said()], [1, '']);
  map();
  assert.equal(said(), 'Pick a point on the map to land there.');
  screen.show(null);
  assert.equal(shown.closed(), 1);
  const late = mapOf();
  screen.show({ map: late.map, drop });
  assert.equal(late.closed(), 1);
});

test('a site with no mission says so, and the way on stays shut', () => {
  const { screen, said, asked, key } = open();
  screen.show({ failed: 'No landing here today.' });
  assert.equal(said(), 'No landing here today.');
  assert.equal(root().querySelector('[data-do=next]').disabled, true);
  page.activeElement = page.body;
  key('Enter');
  assert.deepEqual(asked, []);
});

/** The squad's step open on the crew `made`, its first two pads with a body each, and how often each was drawn. */
function squadOf(made: ReturnType<typeof crewOf>, more: Partial<CrewBook> = {}) {
  const opened = open(mapOf(), { ...crew, open: made.open, ...more });
  const drawn = [0, 0];
  const bodies = drawn.map((_none, pad) => {
    const body = new Piece();
    body.dataset['body'] = String(pad);
    return Object.defineProperty(body, 'width', { set: () => void drawn[pad]!++ });
  });
  const squad = root().querySelector('#brStep1');
  squad.querySelectorAll = (asked) => (asked === '[data-body]' ? bodies : []);
  opened.map();
  page.activeElement = page.body;
  opened.key('Enter');
  return { ...opened, drawn, squad };
}

test('a soldier on a pad is drawn once however often the room is heard, and again once they look otherwise', () => {
  let read: () => void = () => undefined;
  const made = crewOf(2);
  const { screen, drawn } = squadOf(made, { watch: (update) => ((read = update), () => undefined) });
  assert.deepEqual(drawn, [1, 1]);
  const you = { ...{ name: 'Mariner', leads: true, ready: false, down: false, mark: null, squad: [] }, at: 'pads' };
  const company = {
    ...{ mates: [you], you: 0, plan: null, locked: false, refused: null, flown: null },
  } as BriefCompany;
  for (let told = 0; told < 5; told++) screen.show({ company });
  assert.deepEqual(drawn, [1, 1]);
  made.have(({ soldiers }) => void (soldiers[1]!.bionics = ['left arm']));
  read();
  assert.deepEqual(drawn, [1, 2]);
  made.have(({ soldiers }) => void Object.assign(soldiers[0]!, { points: 30, rank: rankNames[rankForService(30)] }));
  read();
  assert.deepEqual(drawn, [2, 2], 'their rank is on the picture');
});

test('whoever is back on duty while the briefing is open can be chosen from then on', ({ mock }) => {
  // The device's clock is five hours behind the accounts'.
  const [minute, behind] = [60_000, 300 * 60_000];
  mock.timers.enable({ apis: ['Date', 'setTimeout'], now: now - behind });
  const made = crewOf(3);
  made.have(({ soldiers }) => {
    [soldiers[1]!.recoveryUntil, soldiers[2]!.recoveryUntil] = [now + 10 * minute, now + 30 * minute];
  });
  const { squad, screen } = squadOf(made, { now: () => Date.now() + behind });
  const recovering = () => squad.innerHTML.split('Recovering</small>').length - 1;
  const seen = [recovering()];
  for (const minutes of [9, 2, 18, 2]) {
    mock.timers.tick(minutes * minute);
    seen.push(recovering());
  }
  assert.deepEqual(seen, [2, 2, 1, 1, 0]);
  screen.show(null);
});

test('the pads are the player’s as somebody is back on duty, and filled from the crew’s own squad once anybody can go', ({
  mock,
}) => {
  const minute = 60_000;
  mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
  const made = crewOf(3);
  const [you, mate, last] = made.crew().soldiers.map(({ id }) => id);
  const off = (minutes: readonly number[]) =>
    made.have(({ soldiers }) => minutes.forEach((many, n) => (soldiers[n]!.recoveryUntil = now + many * minute)));
  off([0, 10, 20]);
  const { squad, screen, asked } = squadOf(made);
  const chosen = () => /<article class="brPad[^>]* data-chosen aria-label="(Pad \d)"/.exec(squad.innerHTML)?.[1];
  const press = (what: string) => {
    const button = new Button();
    button.dataset['do'] = what;
    root().dispatchEvent(Object.defineProperty(new Event('click'), 'target', { value: button }));
  };
  assert.equal(chosen(), 'Pad 2');
  press('pad:0');
  asked.length = 0;
  mock.timers.tick(11 * minute);
  assert.deepEqual([chosen(), asked], ['Pad 1', []]);
  press(`who:${you}`);
  asked.length = 0;
  mock.timers.tick(10 * minute);
  assert.deepEqual([chosen(), asked], ['Pad 1', []], 'whoever was taken off stays off');
  press(`who:${last}`);
  assert.deepEqual(asked, [{ action: 'stand', squad: [last] }]);
  screen.show(null);

  off([90, 30, 90]);
  const { opened, asked: later } = squadOf(made);
  assert.deepEqual(opened, [{ action: 'stand', squad: [] }]);
  mock.timers.tick(10 * minute);
  assert.deepEqual(later, [{ action: 'stand', squad: [mate] }]);
});

test('nothing is locked in until the accounts have said the crew, and the soldier of the file goes where they cannot', async () => {
  let refuse: (why: Error) => void = () => undefined;
  const silent: CrewBook = {
    ...crew,
    open: () => {
      throw Error('not said');
    },
    ask: () => new Promise((_done, failed) => (refuse = failed)),
  };
  const { map, key, said } = open(mapOf(), silent);
  map();
  page.activeElement = page.body;
  key('Enter');
  assert.equal(said(), 'Checking the crew.');
  page.activeElement = page.body;
  key('Enter');
  assert.equal(said(), 'Checking the crew.');
  refuse(Error('offline'));
  await new Promise(setImmediate);
  assert.equal(said(), alone);
});

test('a preview leaves objective ranges and announcements tied to the chosen landing', () => {
  const { map, screen, key } = open();
  map();
  const read = root().querySelector('#brRead'),
    heard = root().querySelector('#brHeard'),
    orders = root().querySelector('#brOrders');
  const first = heard.textContent;
  assert.match(orders.innerHTML, /brRange">50 m/);
  key('d', 'KeyD');
  const near = { ...drop, x: 30, asked: { x: 30, z: 0 } };
  screen.show({ aim: near });
  assert.match(read.innerHTML, />Preview</);
  assert.equal(heard.textContent, first);
  assert.match(orders.innerHTML, /brRange">50 m/);
  screen.show({ drop: near });
  assert.match(orders.innerHTML, /brRange">40 m/);
  assert.match(heard.textContent, /Objective 1 40 m/);
  screen.show({ aim: drop });
  assert.match(read.innerHTML, />Landing</);
});

test('the prompts follow touch, controller and keyboard without reacting to stick drift', () => {
  const { map, screen, key } = open(mapOf(), crew, { touch: true });
  map();
  const flags = root().flags;
  screen.pad({ standard: true, axes: [0.1, 0], buttons: [], pressed: [] });
  assert.equal(flags.get('data-touch'), true);
  screen.pad({ standard: true, axes: [], buttons: [], pressed: [false, false, true] });
  assert.equal(flags.get('data-pad'), true);
  assert.equal(flags.get('data-touch'), false);
  key('Shift');
  assert.equal(flags.get('data-pad'), false);
  root().dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch' }));
  assert.equal(flags.get('data-touch'), true);
});

test('unplugging a displaced stick abandons its preview and never lands on its own', () => {
  const { map, screen, asked, frame, key, up } = open();
  map();
  const start = performance.now();
  screen.pad({ standard: true, axes: [1, 0], buttons: [], pressed: [] });
  frame(start + 50);
  assert.deepEqual(actions(asked), ['aim']);
  screen.show({ aim: { ...drop, x: 12 } });
  screen.pad(null);
  for (const step of [100, 150, 200]) frame(start + step);
  assert.deepEqual(actions(asked), ['aim']);
  assert.match(root().querySelector('#brRead').innerHTML, />Landing</);
  key('w', 'KeyW');
  up('w', 'KeyW');
  frame(start + 300);
  assert.deepEqual(asked.at(-1), { action: 'drop', x: 0, z: -4 });
});
test('focus loss, hiding the page and returning from the squad cancel unconfirmed movement', () => {
  const { map, screen, asked, key, up, frame } = open();
  map();
  for (const reset of [
    () => window.dispatchEvent(new Event('blur')),
    () => {
      page.hidden = true;
      page.dispatchEvent(new Event('visibilitychange'));
      page.hidden = false;
    },
    () => {
      key('e', 'KeyE');
      key('q', 'KeyQ');
    },
    // A Mac says Command was let go, and never that the key was.
    () => up('Meta', 'MetaLeft'),
  ]) {
    key('d', 'KeyD');
    reset();
    screen.show({ aim: { ...drop, x: 4 } });
    up('d', 'KeyD');
    frame(performance.now() + 50);
    assert.match(root().querySelector('#brRead').innerHTML, />Landing</);
  }
  assert.deepEqual(actions(asked), ['aim', 'aim', 'aim', 'aim']);
});

test('the flank button sends the surveyed point and disappears when the supply route is lost', () => {
  const posts = [
    { letter: 'A', name: 'City', holder: 'ours', x: 10, z: 0 },
    { letter: 'B', name: 'Yard', holder: 'theirs', x: 300, z: 0 },
  ] as const;
  const common = { kind: 'conquest', posts, jobs: [] } as const;
  const first = mapOf({ ...common, supply: 'East Pier', flank: { x: 39, z: 27, post: 0 } });
  const { asked, screen } = open(first, crew, { kind: 'conquest' });
  const here = { ...drop, post: 0 };
  screen.show({ map: first.map, drop: here });
  const button = new Button();
  button.dataset['do'] = 'flank';
  const press = () => root().dispatchEvent(Object.defineProperty(new Event('click'), 'target', { value: button }));
  press();
  assert.deepEqual(asked.at(-1), { action: 'drop', x: 39, z: 27 });
  screen.show({ map: mapOf(common).map, drop: here });
  const count = asked.length;
  press();
  assert.equal(asked.length, count);
  assert.doesNotMatch(root().querySelector('#brOrders').innerHTML, /data-do="flank"/);
  screen.show(null);
});
