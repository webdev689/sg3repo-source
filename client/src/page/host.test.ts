import assert from 'node:assert/strict';
import { test } from 'node:test';
import { syncCrew } from '../../../shared/crew/commanderCrew.ts';
import { marketKey } from '../../../shared/crew/market.ts';
import { marketDesk } from '../../../shared/crew/marketDesk.ts';
import { crewKeys } from '../../../shared/crew/starfarer.ts';
import type { DesktopAsk, DesktopBridge, DesktopInfo } from '../platform/desktop.ts';
import type { Pad } from '../platform/input.ts';
import { deliveryMail, type MailSaid } from '../platform/mail.ts';
import type { ToGame } from '../platform/messages.ts';
import type { Line } from '../platform/words.ts';
import { hearPageFaults, type HostParts, PageHost } from './host.ts';
import { commanderStorage } from './commanderStorage.ts';

const view = { width: 800, height: 600, ratio: 1 };

/** A host over parts that record what is asked of them. */
function hostWith(overrides: Partial<HostParts> = {}) {
  const posted: ToGame[] = [];
  const shown: Line[] = [];
  const cleared: Line[] = [];
  const done: string[] = [];
  let pad: Pad | null | undefined;
  const parts: HostParts = {
    game: { postMessage: (message) => posted.push(message), terminate: () => done.push('terminate') },
    canvas: {} as OffscreenCanvas,
    overlay: () => ({}) as OffscreenCanvas,
    foreground: () => ({}) as OffscreenCanvas,
    notice: { show: (line) => shown.push(line), clear: (line) => cleared.push(line) },
    sound: {
      run: () => undefined,
      hidden: () => undefined,
      close: () => done.push('close sound'),
    },
    lock: { want: (want) => done.push(`lock ${want}`) },
    menus: { heard: (said) => done.push(`menus ${said.kind}`) },
    film: { play: (play) => done.push(`film ${play}`) },
    perf: null,
    pad: () => pad,
    reload: () => done.push('reload'),
    inAMinute: () => undefined,
    reloadAllowed: () => true,
    reloadAllowedFor: () => true,
    search: '?rooms=ws://127.0.0.1:8787',
    begun: true,
    came: null,
    leave: (to) => done.push(`leave ${to}`),
    desktop: null,
    ...overrides,
  };
  const host = new PageHost(parts);
  const kinds = () => posted.map((message) => message.kind);
  const setPad = (now: Pad | null | undefined) => (pad = now);
  return { host, posted, shown, cleared, done, kinds, setPad };
}

/** Lets the promises settle. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

test('the solo room receives only paid Atelier outfits from the chosen slot and matching crew', async () => {
  const records = new Map<string, string>();
  const kept = () => ({
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
    removeItem: (key: string) => records.delete(key),
  });
  const open = commanderStorage(kept, 2);
  const { host, posted } = hostWith({ commanderKept: (slot) => commanderStorage(kept, slot)() });
  const alias = 'Wren';
  const owner = { alias, faction: 'Jovian', shards: 75, earned: 0 } as const;
  const read = async (slot = 2, commander = alias, faction: 'Jovian' | 'Dorset' | null = 'Jovian') => {
    host.heard({ kind: 'ask', id: 17, name: 'outfits', ask: { slot, alias: commander, faction } });
    await settled();
    return posted.pop();
  };
  const reply = (answer: number[]) => ({ kind: 'answer', id: 17, answer });
  assert.equal(syncCrew(open, owner, 0).faction, owner.faction);
  assert.deepEqual(await read(), reply([]));
  const board = marketDesk(open, alias, 'atelier', 0);
  const outfit = board.items.find(({ item }) => item.kind === 'outfit')!.item;
  assert.ok(outfit.kind === 'outfit');
  const bought = marketDesk(open, alias, 'atelier', 0, { revision: board.revision, key: marketKey(outfit) });
  assert.equal(bought.shards, 0);
  const before = [...records];
  assert.deepEqual(await read(), reply([outfit.id]));
  assert.deepEqual(await read(2, alias, null), reply([outfit.id]));
  assert.deepEqual(await read(0), reply([]));
  assert.deepEqual(await read(2, 'Visitor'), reply([]));
  assert.deepEqual(await read(2, alias, 'Dorset'), reply([]));
  assert.deepEqual([...records], before);
  const { primary } = crewKeys(alias);
  open().setItem(primary, '{');
  const result = await read();
  assert.ok(result?.kind === 'answer' && 'failed' in result);
});

/** The host's game started: its first view sent the start, and the game answered it. */
async function started(host: PageHost): Promise<void> {
  host.resized(view);
  host.heard({ kind: 'answer', id: 1, answer: { kind: 'started' } });
  await settled();
}

test("the first view starts the game, handing it the canvas and the address's query; a view after is sent only as it changes", () => {
  const { host, posted, kinds } = hostWith();
  host.resized(view);
  assert.deepEqual(posted[0], {
    kind: 'ask',
    id: 1,
    name: 'start',
    ask: {
      canvas: {},
      overlay: {},
      foreground: {},
      view,
      perf: false,
      search: '?rooms=ws://127.0.0.1:8787',
      begun: true,
      came: null,
    },
  });
  host.resized(view);
  host.resized({ ...view });
  host.resized({ ...view, ratio: 2 });
  assert.deepEqual(kinds(), ['ask', 'view']);
});

test('a notch that moves to the other side is told to the game, its size the same', async () => {
  const { host, posted } = hostWith();
  await started(host);
  host.resized({ ...view, safe: [0, 0, 0, 47] });
  const told = posted.length;
  host.resized({ ...view, safe: [0, 0, 0, 47] });
  assert.equal(posted.length, told, 'the same insets again are not');
  host.resized({ ...view, safe: [0, 47, 0, 0] });
  assert.deepEqual(posted.at(-1), { kind: 'view', view: { ...view, safe: [0, 47, 0, 0] } });
});

test('input heard before another message reaches the game before it, so nothing is reordered', async () => {
  const { host, posted, kinds } = hostWith();
  await started(host);
  host.input.add({ kind: 'key', code: 'KeyW', key: 'w', down: true, repeat: false });
  host.resized({ ...view, width: 400 });
  assert.deepEqual(kinds(), ['ask', 'input', 'view']);
  assert.deepEqual(posted[1], {
    kind: 'input',
    events: [{ kind: 'key', code: 'KeyW', key: 'w', down: true, repeat: false }],
  });
});

test('each page frame sends the input and the pad where either changed, and nothing where neither did', async () => {
  const { host, posted, kinds, setPad } = hostWith();
  await started(host);
  host.frame();
  assert.deepEqual(kinds(), ['ask'], 'nothing heard, nothing sent');
  setPad({ standard: true, buttons: [1], pressed: [true], axes: [] });
  host.frame();
  setPad(undefined);
  host.frame();
  setPad(null);
  host.frame();
  assert.deepEqual(posted.slice(1), [
    { kind: 'input', events: [], pad: { standard: true, buttons: [1], pressed: [true], axes: [] } },
    { kind: 'input', events: [], pad: null },
  ]);
});

test('a start the game refuses shows its line, and its thread ends', async () => {
  const { host, shown, done } = hostWith();
  host.resized(view);
  host.heard({ kind: 'answer', id: 1, answer: { kind: 'refused', why: 'noAdapter' } });
  await settled();
  assert.deepEqual(shown, ['noAdapter']);
  assert.deepEqual(done, ['terminate', 'close sound', 'film false', 'lock false']);
});

test('a fault before the game has started stops it; after, it is shown once and the game goes on', async () => {
  const errors = console.error;
  console.error = () => undefined;
  try {
    const early = hostWith();
    early.host.resized(view);
    early.host.faulted('its script did not load', 'notLoaded');
    await settled();
    assert.deepEqual(early.shown, ['notLoaded'], 'the start the fault refused says nothing more');
    let faults = 0;
    const late = hostWith({ perf: { measured: () => undefined, faulted: () => faults++ } });
    await started(late.host);
    late.host.heard({ kind: 'fault', what: 'TypeError: a part failed' });
    late.host.heard({ kind: 'fault', what: 'TypeError: another part failed' });
    assert.deepEqual(late.shown, ['faulted'], 'shown once');
    assert.deepEqual(late.done, [], 'the game goes on');
    assert.equal(faults, 2, 'the readout counts each');
  } finally {
    console.error = errors;
  }
});

test('once the game has stopped its sound is shut and the page sends its thread nothing more', async () => {
  const errors = console.error;
  console.error = () => undefined;
  try {
    const { host, posted, done } = hostWith();
    await started(host);
    host.heard({ kind: 'lost', why: 'the driver reset' });
    const sent = posted.length;
    host.input.add({ kind: 'blur' });
    host.resized({ ...view, width: 1 });
    host.shown(true);
    assert.equal(host.frame(), false, 'the page asks for no more frames');
    assert.equal(posted.length, sent);
    assert.deepEqual(done, ['terminate', 'close sound', 'film false', 'lock false', 'reload']);
  } finally {
    console.error = errors;
  }
});

test('a lost device reloads the page while the limit allows; lost while hidden, it reloads as the page shows', async () => {
  const errors = console.error;
  console.error = () => undefined;
  try {
    const refused = hostWith({ reloadAllowed: () => false });
    await started(refused.host);
    refused.host.heard({ kind: 'lost', why: 'lost again' });
    assert.deepEqual(refused.shown, ['lost'], 'the line says to reload');
    assert.ok(!refused.done.includes('reload'), 'not past the limit');
    const hidden = hostWith();
    await started(hidden.host);
    hidden.host.shown(true);
    hidden.host.heard({ kind: 'lost', why: 'the browser took the GPU back' });
    assert.ok(!hidden.done.includes('reload'), 'not while hidden');
    hidden.host.shown(false);
    assert.equal(hidden.done.filter((did) => did === 'reload').length, 1, 'but as it shows again');
  } finally {
    console.error = errors;
  }
});

test("the game's ask for the pointer's lock goes to the page's lock", async () => {
  const { host, done } = hostWith();
  await started(host);
  host.heard({ kind: 'lock', want: true });
  assert.deepEqual(done, ['lock true']);
});

test("the game's word to the menus goes to the menus", async () => {
  const { host, done } = hostWith();
  await started(host);
  host.heard({
    kind: 'evidence',
    alias: 'Kestrel',
    slot: 1,
    online: true,
    page: {
      id: 'roll/wreck',
      kind: 'roll',
      world: 'Mire',
      site: 'Mercy of Kestrel',
      room: 'Crew bunks',
      district: 'Reed beds',
      who: 'Ward roll',
      text: 'Nine patients.',
    },
  });
  host.heard({ kind: 'news', text: 'Harrow is waiting.', player: { kind: 'mission', phase: 'pads', by: 'Harrow' } });
  host.heard({ kind: 'amendNews', slot: 'mission', player: null });
  host.heard({ kind: 'announce', text: 'Crate opened' });
  host.heard({ kind: 'returnClock', reading: '2.2 s' });
  host.heard({
    kind: 'menu',
    menu: null,
    prefs: { steady: false, assist: true, story: false, volume: 0.78, sens: 1, saver: false },
  });
  host.heard({ kind: 'playing', where: 'raum' });
  host.heard({ kind: 'cursor', cursor: 'crosshair' });
  assert.deepEqual(done, [
    'menus evidence',
    'menus news',
    'menus amendNews',
    'menus announce',
    'menus returnClock',
    'menus menu',
    'menus playing',
    'menus cursor',
  ]);
});

test("the game's word to the title film plays and pauses it, and the page's being hidden reaches the game", async () => {
  const { host, done, posted } = hostWith();
  await started(host);
  host.heard({ kind: 'film', play: true });
  host.heard({ kind: 'film', play: false });
  host.shown(true);
  assert.deepEqual(done, ['film true', 'film false']);
  assert.deepEqual(posted.at(-1), { kind: 'shown', hidden: true });
});

test("in the desktop app the game's start tells the app the game has drawn; in a browser nothing is told", async () => {
  const asked: DesktopAsk[] = [];
  const desktop: DesktopBridge = {
    info: () => ({ version: 'dev' }) as DesktopInfo,
    onInfo: () => undefined,
    ask: (ask) => void asked.push(ask),
  };
  const { host } = hostWith({ desktop });
  host.heard({ kind: 'desktop', ask: { ask: 'gpuAsked' } });
  assert.deepEqual(asked, [], "the thread's own asks reach the app from the page's entry, not twice");
  await started(host);
  assert.deepEqual(asked, [{ ask: 'drawn' }]);
  const { host: inBrowser, done } = hostWith();
  await started(inBrowser);
  assert.ok(!done.includes('terminate'));
});

test("the room's line replaces its last, and a line for nothing takes it away", async () => {
  const { host, shown, cleared } = hostWith();
  await started(host);
  host.heard({ kind: 'say', line: 'roomFull' });
  host.heard({ kind: 'say', line: 'rejoining' });
  host.heard({ kind: 'say', line: null });
  assert.deepEqual(shown, ['roomFull', 'rejoining']);
  assert.deepEqual(cleared, ['roomFull', 'rejoining'], 'each in turn, never a line the room did not show');
});

test('a page still old after its one reload says so, and asks for the new build each minute it is looked at', async () => {
  const waits: (() => void)[] = [];
  const stale = () => hostWith({ reloadAllowedFor: () => false, inAMinute: (then) => waits.push(then) });
  const seen = stale();
  await started(seen.host);
  seen.host.heard({ kind: 'outdated', protocol: 7 });
  assert.deepEqual(seen.shown, ['updated']);
  assert.ok(!seen.done.includes('reload'), 'not at once');
  waits.pop()!();
  assert.ok(seen.done.includes('reload'));
  const away = stale();
  await started(away.host);
  away.host.heard({ kind: 'outdated', protocol: 7 });
  away.host.shown(true);
  waits.pop()!();
  assert.ok(!away.done.includes('reload'), 'a hidden page waits to be looked at');
  away.host.shown(false);
  assert.ok(away.done.includes('reload'));
});

test('a room on a new build reloads the page once for this build; past that the line says to reload', async () => {
  const builds: number[] = [];
  const once = hostWith({ reloadAllowedFor: (protocol) => (builds.push(protocol), builds.length === 1) });
  await started(once.host);
  once.host.heard({ kind: 'outdated', protocol: 7 });
  assert.deepEqual(once.done, ['reload']);
  once.host.heard({ kind: 'outdated', protocol: 7 });
  assert.ok(once.done.filter((did) => did === 'reload').length === 1, 'not twice');
  assert.ok(once.done.includes('terminate'), 'a game no room of its build plays is kept nowhere: it stops');
  assert.deepEqual(once.shown, ['updated']);
  assert.deepEqual(builds, [7, 7], 'asked for this build each time');
});

test('a room that ends the play here, as one joined from another tab, stops the game under its line: none of it would be kept', async () => {
  const { host, shown, done, posted } = hostWith();
  await started(host);
  host.heard({ kind: 'say', line: 'elsewhere', ends: true });
  assert.deepEqual(shown, ['elsewhere']);
  assert.deepEqual(done, ['terminate', 'close sound', 'film false', 'lock false']);
  const before = posted.length;
  host.resized({ ...view, width: 900 });
  assert.equal(posted.length, before, 'nothing more is sent to it');
  assert.equal(host.frame(), false);
});

test("a fault's line outranks the room's: shown over it, and never replaced by a line the room says after", async () => {
  const errors = console.error;
  console.error = () => undefined;
  try {
    const { host, shown } = hostWith();
    await started(host);
    host.heard({ kind: 'say', line: 'elsewhere' });
    host.heard({ kind: 'fault', what: 'TypeError: a part failed' });
    host.heard({ kind: 'say', line: 'rejoining' });
    host.heard({ kind: 'say', line: null });
    assert.deepEqual(shown, ['elsewhere', 'faulted']);
  } finally {
    console.error = errors;
  }
});

test("what fails in the page's own code that nothing caught is a fault, as the game thread's are", async () => {
  const errors = console.error;
  console.error = () => undefined;
  try {
    let faults = 0;
    const { host, shown } = hostWith({ perf: { measured: () => undefined, faulted: () => faults++ } });
    await started(host);
    const page = new EventTarget();
    hearPageFaults(page, host);
    page.dispatchEvent(Object.assign(new Event('error'), { message: 'Uncaught TypeError: an input handler failed' }));
    page.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: new Error('a promise failed') }));
    assert.equal(faults, 2);
    assert.deepEqual(shown, ['faulted']);
  } finally {
    console.error = errors;
  }
});

test('a game stopped keeps none of the input the page hears after', () => {
  const { host } = hostWith();
  host.faulted('its script did not load', 'notLoaded');
  host.input.add({ kind: 'key', code: 'KeyW', key: 'w', down: true, repeat: false });
  assert.deepEqual(host.input.take(), []);
});

test('chat drops queued gameplay, releases holds, passes the locks and stops with the game', async () => {
  let stopped = false;
  const { host, posted, done, setPad } = hostWith({
    stopChat: () => {
      stopped = true;
    },
  });
  await started(host);
  host.input.add({ kind: 'key', code: 'KeyW', key: 'w', down: true, repeat: false });
  host.chatFocus(true);
  setPad({ standard: true, buttons: [1], pressed: [true], axes: [] });
  host.input.add({ kind: 'move', x: 3, y: 4, dx: 10, dy: 20 });
  host.frame();
  host.heard({ kind: 'lock', want: true });
  assert.deepEqual(done, ['lock true'], 'the lock itself keeps the pointer from the view until chat closes');
  host.input.add({ kind: 'lock', held: false });
  host.input.add({ kind: 'move', x: 3, y: 4, dx: 10, dy: 20 });
  host.frame();
  host.input.add({ kind: 'pointer', phase: 'up', id: 1, type: 'mouse', button: 0, x: 4, y: 12 });
  host.chatFocus(false);
  assert.deepEqual(posted.slice(1), [
    { kind: 'input', events: [{ kind: 'blur' }], pad: null },
    { kind: 'input', events: [{ kind: 'lock', held: false }] },
    { kind: 'input', events: [{ kind: 'blur' }], pad: null },
  ]);
  host.heard({ kind: 'say', line: 'updated', ends: true });
  assert.equal(stopped, true);
});

test('a terminated game detaches its crew reader and cannot reattach it from a queued request', async () => {
  let stopped = 0;
  const { host, done } = hostWith({ stopWatch: () => void stopped++ });
  await started(host);
  const watch = { kind: 'readWatch', commander: 'Iron', slot: 1, localCrew: true, request: 1 } as const;
  host.heard(watch);
  host.heard({ kind: 'say', line: 'updated', ends: true });
  host.heard(watch);
  assert.equal(stopped, 1);
  assert.equal(done.filter((line) => line === 'menus readWatch').length, 1);
});

test('Sol Court forwards a visit and its cancellation to the private reader and ignores requests after shutdown', async () => {
  const { host, done } = hostWith();
  await started(host);
  const request = { kind: 'courtRecords', alias: 'Iron', localCrew: true, visit: 12 } as const;
  host.heard(request);
  host.heard({ ...request, alias: '', visit: 13 });
  host.heard({ kind: 'say', line: 'updated', ends: true });
  host.heard(request);
  assert.equal(done.filter((line) => line === 'menus courtRecords').length, 2);
});

test('the host passes campaign reports and delivery receipts intact to the inbox until shutdown', async () => {
  const seen: MailSaid[] = [];
  const { host } = hostWith({
    menus: {
      heard(message) {
        if (message.kind === 'mail') seen.push(message);
      },
    },
  });
  await started(host);
  const delivery = deliveryMail(2, {
    alias: 'Iron',
    receipts: [{ id: 'supply', at: 1000, subject: 'Supply', body: 'For the watch.', credits: 0, alloy: 2, shards: 0 }],
  });
  const report: MailSaid = {
    kind: 'mail',
    slot: 1,
    alias: 'Wren',
    letters: [{ id: 'war/1', kind: 'conquest', at: 2000, subject: 'Defense held', body: 'Tern', sender: 'Command' }],
  };
  host.heard(report);
  host.heard(delivery);
  host.heard({ kind: 'say', line: 'updated', ends: true });
  host.heard(report);
  assert.deepEqual(seen, [report, delivery]);
});
