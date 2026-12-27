import assert from 'node:assert/strict';
import { test } from 'node:test';
import { factions } from '../../../shared/crew/portrait.ts';
import { counters } from '../../../shared/crew/market.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { MenuSaid } from '../platform/messages.ts';
import type { Platform, Store } from '../platform/platform.ts';
import { courtCommands } from './courtControls.ts';
import { destinations, courtStrip, courtLayout, type Box } from './courtDirectory.ts';
import { FirstWatch } from './firstWatch.ts';
import { HomeRoute } from './homeRoute.ts';
import { HOME_TIMING } from './homeInput.ts';
import { fileOf, key, PREFS, shellAt, VIEW } from './shellForTests.ts';
import { trackerBounds } from './watchTracker.ts';

const profile = fileOf({
  cleared: true,
  save: 'orbit',
  pledge: 'Dorset',
  intro: { seed: 75, livery: 0, commander: true, vessel: 'Arc' },
});
const city = { view: VIEW, target: -1, cursor: -1 };
const keys = { touch: false };
const seller = counters.indexOf('convenience');
const start = { kind: 'welcome', guide: true } as const;

function fixture() {
  const records = new Map<string, unknown>();
  const said: MenuSaid[] = [];
  const store: Store = {
    read: (key) => Promise.resolve(records.get(key)),
    keep: (key, value) => {
      records.set(key, value);
      return Promise.resolve();
    },
  };
  const platform = {
    view: VIEW,
    store,
    menus: (message: MenuSaid) => void said.push(message),
    lock() {},
    pad: null,
    sound: { score() {} },
  } as unknown as Platform;
  return { platform, said, records, make: (slot = 0) => new FirstWatch(platform, () => slot) };
}

test('the welcome waits for control on either landing, owns input and never answers itself', async () => {
  for (const skip of [false, true]) {
    const { platform, said, make } = fixture();
    const watch = make();
    const { shell } = shellAt('meeting', { age: 19, profile, paused: true }, false);
    const route = new HomeRoute(platform, () => Promise.resolve({ canBoard: () => true, draw() {} }), undefined, watch);
    route.enter(shell);
    await Promise.resolve();
    route.step(shell, 0, []);
    if (skip) route.step(shell, 0, [], [{ kind: 'skip' }]);
    const land = HOME_TIMING.control - (skip ? HOME_TIMING.skip : 0);
    route.step(shell, land - 0.1, []);
    assert.equal(watch.modal, false);
    route.step(shell, 0.11, [key('p')], [start]);
    assert.equal(watch.modal, true);
    route.step(shell, 1, [key('n'), key('Escape'), key('Tab')]);
    route.step(shell, 2, [key('Enter')]);
    assert.equal(shell.route, '');
    assert.equal(route.transferAge, -1);
    assert.equal(said.filter((message) => message.kind === 'menu' && message.menu?.kind === 'welcome').length, 1);
    route.step(shell, 0.1, [key('n')], [start]);
    route.step(shell, 2, []);
    assert.equal(route.transferAge, -1);
    assert.equal(watch.modal, false);
    assert.equal(watch.objective(keys, city)?.step, 1);
    route.step(shell, 0.01, [key('Tab')]);
    route.step(shell, 0.01, [key('ArrowDown'), key('Enter')]);
    assert.equal(watch.objective(keys, city)?.step, 2);
    route.stop();
    route.enter(shell);
    route.step(shell, 0, []);
    route.step(shell, 58, []);
    assert.equal(watch.modal, false);
    assert.equal(watch.objective(keys, city)?.step, 2);
  }
});

test('touch continues from the letter through the directory and announces each change once', async () => {
  const { platform, said, make } = fixture();
  const { shell } = shellAt('meeting', { age: 19, profile, paused: true }, false);
  const watch = make();
  const route = new HomeRoute(platform, () => Promise.resolve({ canBoard: () => true, draw() {} }), undefined, watch);
  const touch = { touch: true };
  const tap = ({ x, y, w, h }: Box) =>
    (['down', 'up'] as const).map((phase) => ({
      phase,
      kind: 'pointer' as const,
      type: 'touch',
      id: 4,
      button: 0,
      x: x + w / 2,
      y: y + h / 2,
    }));
  route.enter(shell);
  await Promise.resolve();
  route.step(shell, 0, []);
  route.step(shell, HOME_TIMING.control + 0.1, []);
  route.step(shell, 0.016, [], [{ kind: 'pointer', ...touch }, start]);
  assert.equal(shell.touchMode, true);
  watch.announce(watch.objective(touch, city)!);
  const messages = () => said.filter((message) => message.kind === 'announce').map((message) => message.text);
  assert.match(messages().at(-1)!, /Drag on the left.*Tap Directory/);
  assert.equal(messages().filter((line) => line.includes('Find the Market')).length, 1);
  route.step(shell, 0.016, tap(courtCommands(VIEW, true, false).directory));
  const row = courtLayout(VIEW).list.find((row) => destinations[row.target]?.title === 'Market')!;
  route.step(shell, 0.016, tap(row));
  assert.equal(watch.destination, row.target);
  assert.match(messages().at(-1)!, /Tracking Market.*Speak to the Market seller/);
  route.stop();
});

test('a reload after the meeting checkpoint but before the flight still delivers the letter in Sol Court', async () => {
  const { make, said } = fixture();
  make().follow(profile, true);
  await Promise.resolve();
  const reconnect = make();
  reconnect.deck(profile, false);
  await Promise.resolve();
  assert.equal(said.length, 0);
  assert.equal(reconnect.objective(keys), undefined);
  assert.equal(reconnect.welcome(PREFS, [], keys), true);
  assert.equal(reconnect.modal, true);
});

test('a visit can resume from orbit, and the letter survives closing the game before answering', async () => {
  const { make, said } = fixture();
  const first = make();
  first.follow(profile, true);
  await Promise.resolve();
  first.welcome(PREFS, [], keys);
  first.leave();
  const next = make();
  next.follow(profile);
  await Promise.resolve();
  assert.equal(next.welcome(PREFS, [], keys), true);
  next.welcome(PREFS, [{ ...start, guide: false }], keys);
  const returning = make();
  returning.follow(profile, true);
  await Promise.resolve();
  assert.equal(returning.welcome(PREFS, [], keys), false);
  assert.equal(returning.active, false);
  const last = said.filter((message) => message.kind === 'menu').at(-1);
  assert.equal(last?.menu, null);
});

test('the directory, staffed desks, live deck and fully open map advance exactly one tour', async () => {
  for (const [index, pledge] of factions.entries()) {
    const { make, said } = fixture();
    const file = { ...profile, pledge };
    const watch = make();
    watch.follow(file, true);
    await Promise.resolve();
    watch.welcome(PREFS, [], keys);
    watch.welcome(PREFS, [start], keys);
    assert.match(watch.objective({ touch: true }, city)!.hint, /Tap/);
    assert.match(watch.objective({ ...keys, padMode: true }, city)!.hint, /View/);
    watch.city({ ...city, target: 0 });
    assert.equal(watch.objective(keys, city)?.step, 1);
    const target = destinations.find((place) => place.title === 'Market')!.target;
    watch.city({ ...city, target });
    watch.meet(index, false);
    watch.meet(counters.indexOf('black'), true);
    assert.equal(watch.objective(keys, city)?.step, 2);
    watch.meet(seller, true);
    assert.equal(watch.destination, index);
    assert.ok(watch.objective(keys, city)!.title.includes(districts[index]!.name));
    watch.meet((index + 1) % 4, false);
    watch.deck(file, true);
    assert.equal(watch.objective(keys)?.step, 3);
    assert.equal(
      said.some((message) => message.kind === 'news'),
      false,
    );
    const resume = make();
    resume.follow(file);
    await Promise.resolve();
    assert.equal(resume.destination, index);
    resume.meet(index, false);
    assert.equal(resume.objective(keys, city)?.step, 4);
    assert.equal(resume.destination, -1);
    resume.deck(file, false);
    assert.equal(resume.objective(keys)?.step, 5);
    assert.match(resume.objective(keys)!.hint, /press E/);
    assert.match(resume.objective({ touch: true })!.hint, /tap/);
    assert.match(resume.objective({ ...keys, padMode: true })!.hint, /press A/);
    resume.deck(file, true);
    resume.deck(file, true);
    assert.equal(said.filter((message) => message.kind === 'news').length, 1);
    assert.equal(resume.active, false);
    const again = make();
    again.follow(file);
    await Promise.resolve();
    assert.equal(again.objective(keys, city), undefined);
  }
});

test('legacy saves and practice stay quiet, and a new slot or seed never inherits a tour', async () => {
  const { make, records } = fixture();
  const old = make();
  old.follow(profile);
  await Promise.resolve();
  assert.equal(old.welcome(PREFS, [], keys), false);
  old.follow({ ...profile, practice: true }, true);
  await Promise.resolve();
  assert.equal(records.size, 0);
  const first = make();
  first.follow(profile, true);
  await Promise.resolve();
  first.welcome(PREFS, [], keys);
  first.welcome(PREFS, [start], keys);
  first.meet(seller, true);
  assert.equal(first.objective(keys, city)?.step, 3);
  const second = make(1);
  second.follow(profile, true);
  await Promise.resolve();
  assert.equal(second.welcome(PREFS, [], keys), true);
  first.follow({ ...profile, intro: { ...profile.intro!, seed: 99 } }, true);
  await Promise.resolve();
  assert.equal(first.welcome(PREFS, [], keys), true);
  assert.equal(records.size, 3);
});

test('a late read for an old commander cannot dismiss a new landing', async () => {
  const { platform, make } = fixture();
  const calls: ((value: unknown) => void)[] = [];
  platform.store.read = () => new Promise((resolve) => calls.push(resolve));
  const watch = make();
  watch.follow(profile);
  watch.follow({ ...profile, alias: 'Star' }, true);
  calls[1]!(undefined);
  calls[0]!('complete');
  await Promise.resolve();
  assert.ok(watch.welcome(PREFS, [], keys));
});

test('the watch stays under the compass and city name and inside the safe area', () => {
  for (const [width, height] of [
    [640, 320],
    [1024, 768],
    [1440, 810],
    [2560, 1080],
  ] as const) {
    const view = { width, height, ratio: 1, safe: [7, 23, 4, 14] as const };
    const { plate, tapeY, zoom } = courtStrip(view);
    const box = trackerBounds(view, width);
    assert.ok(box.y > Math.max(plate.y + plate.h, tapeY + 55 * zoom));
    assert.ok(box.x >= 14 && box.x + box.w < width - 23 && box.y + box.h < height - 80);
  }
});
