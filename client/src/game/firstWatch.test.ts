import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { breaches, termsOf } from '../../../tools/words/breaches.ts';
import { factions } from '../../../shared/crew/portrait.ts';
import { districts } from '../../../shared/crew/districts.ts';
import type { MenuSaid } from '../platform/messages.ts';
import type { Platform, Store } from '../platform/platform.ts';
import type { UiMotion } from '../platform/uiMotion.ts';
import { courtCommands } from './courtControls.ts';
import {
  memorialTarget,
  messTarget,
  destinations,
  routeOrder,
  courtStrip,
  courtLayout,
  type Box,
} from './courtDirectory.ts';
import { chart } from './conquestJourneyForTests.ts';
import { FirstWatch } from './firstWatch.ts';
import { HomeRoute } from './homeRoute.ts';
import { HOME_TIMING, type HomeFrame } from './homeInput.ts';
import { fileOf, key, PREFS, shellAt, VIEW } from './shellForTests.ts';
import { belowTracker, drawObjective, trackerBounds, trackWatch } from './watchTracker.ts';

const profile = fileOf({
  cleared: true,
  save: 'orbit',
  pledge: 'Dorset',
  intro: { seed: 75, livery: 0, commander: true, vessel: 'Arc' },
});
const city = { view: VIEW, target: -1, cursor: -1 };
const keys = { touch: false };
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
    fault(error: unknown) {
      throw error;
    },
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
    assert.equal(route.canChat, false, 'chat would open over the letter');
    route.step(shell, 1, [key('n'), key('Escape'), key('Tab')]);
    route.step(shell, 2, [key('Enter')]);
    assert.equal(shell.route, '');
    assert.equal(route.transferAge, -1);
    assert.equal(said.filter((message) => message.kind === 'menu' && message.menu?.kind === 'welcome').length, 1);
    route.step(shell, 0.1, [key('n')], [start]);
    route.step(shell, 2, []);
    assert.equal(route.transferAge, -1);
    assert.equal(watch.modal, false);
    assert.equal(route.canChat, true);
    assert.equal(watch.objective(keys, city)?.step, 1);
    route.step(shell, 0.01, [key('Tab')]);
    assert.match(said.filter((msg) => msg.kind === 'announce').at(-1)!.text, /City directory. Sol Memorial\./);
    assert.equal(watch.objective(keys, city)?.step, 1);
    route.step(shell, 0.01, [key('Enter')]);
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
  assert.match(messages().at(-1)!, /Drag on the left.*Tap Directory/s);
  assert.equal(messages().filter((line) => line.includes('Find Sol Memorial')).length, 1);
  route.step(shell, 0.016, tap(courtCommands(VIEW, true, false).directory));
  const row = courtLayout(VIEW).list.find((row) => destinations[row.target]?.title === 'Sol Memorial')!;
  route.step(shell, 0.016, tap(row));
  assert.equal(watch.destination, row.target);
  assert.match(messages().at(-1)!, /Tracking Sol Memorial.*Use a memorial terminal/s);
  route.stop();
});

test('a reload after the meeting checkpoint but before the flight still delivers the letter in Sol Court', async () => {
  const { make, said } = fixture();
  make().follow(profile, true);
  await Promise.resolve();
  const reconnect = make();
  reconnect.deck(profile);
  await Promise.resolve();
  assert.equal(said.length, 0);
  assert.match(reconnect.objective(keys)!.detail, /letter/);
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

function inspectPlanet(watch: FirstWatch, file: typeof profile) {
  const { state, activate } = chart();
  watch.deck(file, { chart: state });
  assert.equal(watch.active, true);
  activate('cell-tern', 'details');
  watch.deck(file, { chart: state });
  assert.equal(watch.active, false);
}

test('the staffed desks, stations and Intel advance exactly one tour', async () => {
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
    const target = destinations.find((place) => place.title === 'Sol Memorial')!.target;
    watch.city({ ...city, target });
    watch.meet(index);
    assert.equal(watch.objective(keys, city)?.step, 2);
    watch.visitTerminal();
    assert.equal(watch.destination, index);
    assert.ok(watch.objective(keys, city)!.hint.includes(districts[index]!.name));
    watch.meet((index + 1) % 4);
    watch.deck(file, { chart: chart().state });
    assert.equal(watch.objective(keys)?.step, 3);
    assert.equal(
      said.some((message) => message.kind === 'news'),
      false,
    );
    const resume = make();
    resume.follow(file);
    await Promise.resolve();
    assert.equal(resume.destination, index);
    resume.meet(index);
    assert.equal(resume.objective(keys, city)?.step, 4);
    assert.equal(resume.destination, index);
    assert.equal(resume.browse((index + 1) % 4), false);
    assert.equal(resume.browse(index), true);
    assert.equal(resume.browse(index), false);
    assert.equal(resume.objective(keys, city)?.step, 5);
    assert.equal(resume.destination, -1);
    assert.equal(resume.objective(keys, city)?.total, 10);
    assert.equal(resume.visitTerminal(), false);
    resume.deck(file);
    assert.equal(resume.objective(keys)?.step, 6);
    assert.match(resume.objective(keys, city)!.title, /Board/);
    assert.equal(resume.objective(keys, city)?.step, 5, 'a return to the city still requires boarding');
    assert.equal(resume.objective(keys)?.step, 6);
    resume.deck(file, { crew: true });
    assert.equal(resume.objective(keys)?.step, 7);
    assert.equal(resume.station, 'range');
    resume.visitRange();
    resume.visitRange();
    assert.equal(resume.objective(keys)?.step, 8);
    resume.deck(file, { operations: true });
    assert.equal(resume.objective(keys)?.step, 9);
    assert.match(resume.objective(keys)!.hint, /press E/);
    assert.match(resume.objective({ touch: true })!.hint, /Tap/);
    assert.match(resume.objective({ ...keys, padMode: true })!.hint, /press A/);
    resume.deck(file, { chart: chart().state });
    assert.equal(resume.objective(keys)?.step, 10);
    inspectPlanet(resume, file);
    resume.deck(file, { chart: chart().state });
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
  first.visitTerminal();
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
    assert.ok(belowTracker(view) > box.y + box.h, 'the chat button starts under it');
    assert.ok(box.x >= 14 && box.x + box.w < width - 23 && box.y + box.h < height - 80);
  }
});

test('the guide gives its place to the prompt to speak on a phone held upright, and keeps it on a wider screen', () => {
  const said: unknown[] = [];
  const watch = { objective: () => ({ step: 2 }), announce: (one: unknown) => said.push(one) } as unknown as FirstWatch;
  const drawn = (width: number, height: number, speaker?: number) => {
    const view = { width, height, ratio: 1 };
    const keys: string[] = [];
    const motion = { draw: (_ctx: unknown, key: string) => keys.push(key) } as unknown as UiMotion;
    const place = { view, target: 0, cursor: -1, ...(speaker !== undefined && { speaker }) };
    trackWatch(watch, motion, {} as OffscreenCanvasRenderingContext2D, view, width, true, false, place);
    return keys.length > 0;
  };
  assert.ok(drawn(390, 219));
  assert.ok(!drawn(390, 219, 0));
  assert.ok(drawn(844, 390, 0) && drawn(1024, 768, 0));
  assert.equal(said.length, 4, 'a screen reader hears it all the same');
});

test('a detour to another planet never offers an unavailable landing control', async () => {
  const { make } = fixture();
  const watch = make();
  watch.follow(profile, true);
  await Promise.resolve();
  watch.welcome(PREFS, [], keys);
  watch.welcome(PREFS, [start], keys);
  watch.deck(profile, { berth: '' });
  assert.equal(watch.objective(keys), undefined);
  watch.deck(profile, { berth: 'Calyx', chart: chart().state });
  assert.match(watch.objective(keys)!.hint, /Raum.*galaxy map/);
  watch.deck(profile, { berth: 'Raum' });
  assert.match(watch.objective(keys)!.hint, /Hold N/);
  assert.match(watch.objective({ touch: true })!.hint, /Hold Sol Court/);
  assert.match(watch.objective({ ...keys, padMode: true })!.hint, /Hold Y/);
  assert.equal(watch.objective(keys, city)?.step, 1);
});

test('a drill or practice session cannot complete a previous commander’s tour', async () => {
  const { make, said } = fixture();
  const watch = make();
  watch.follow(profile, true);
  await Promise.resolve();
  watch.welcome(PREFS, [], keys);
  watch.welcome(PREFS, [start], keys);
  watch.visitTerminal();
  watch.meet(factions.indexOf('Dorset'));
  watch.deck({ ...profile, practice: true }, { chart: chart().state });
  assert.equal(watch.active, false);
  assert.equal(
    said.some((msg) => msg.kind === 'news'),
    false,
  );
  watch.follow(profile);
  await Promise.resolve();
  assert.equal(watch.objective(keys, city)?.step, 4);
});

test('the final tutorial text fits every faction and control scheme, including spoken directions', async () => {
  const terms = termsOf(readFileSync(new URL('../../../bible/01-Rules/Terms.md', import.meta.url), 'utf8'));
  const check = (text: string, kind: 'message' | 'heading') =>
    assert.deepEqual(breaches({ text, kind }, terms), [], text);
  for (const pledge of [...factions, null]) {
    for (const mode of [keys, { touch: true }, { touch: false, padMode: true }]) {
      const { make, said } = fixture();
      const watch = make();
      const file = { ...profile, pledge };
      watch.follow(file, true);
      await Promise.resolve();
      watch.welcome(PREFS, [], mode);
      watch.welcome(PREFS, [start], mode);
      function review(target?: number) {
        const goal = watch.objective(mode, target === undefined ? undefined : { target });
        assert.ok(goal);
        check(goal.title, 'heading');
        check(goal.hint, 'message');
        watch.announce(goal);
      }
      review(-1);
      watch.city({ ...city, target: watch.suggestion });
      review(watch.destination);
      review(-1);
      watch.visitTerminal();
      const district = watch.destination;
      review(district);
      review(-1);
      watch.deck(file, { berth: 'Calyx' });
      review();
      watch.deck(file, { berth: 'Raum' });
      review();
      watch.meet(Math.max(0, district));
      review(district);
      watch.browse(Math.max(0, district));
      review(-1);
      watch.deck(file);
      review();
      watch.deck(file, { crew: true });
      review();
      watch.visitRange();
      review();
      watch.deck(file, { operations: true });
      review();
      inspectPlanet(watch, file);
      assert.equal(watch.active, false);
      const news = said.filter((msg) => msg.kind === 'news');
      assert.equal(news.length, 1);
      check(news[0]!.text, 'message');
      for (const msg of said)
        if (msg.kind === 'announce' && msg.text) for (const line of msg.text.split('\n')) check(line, 'message');
    }
  }
});

test('a delayed saved route restores the compass without replacing a new choice', async () => {
  for (const choose of [false, true]) {
    const { platform, make, said } = fixture();
    const watch = make();
    let deliver!: (value: string) => void;
    const saved = new Promise<string>((resolve) => {
      deliver = resolve;
    });
    platform.store.read = () => saved;
    const { shell } = shellAt('meeting', { age: 19, profile, paused: true }, false);
    const route = new HomeRoute(platform, () => Promise.resolve({ canBoard: () => true, draw() {} }), undefined, watch);
    route.enter(shell);
    await Promise.resolve();
    route.step(shell, 0, []);
    route.step(shell, HOME_TIMING.control + 0.1, []);
    if (choose) {
      route.step(shell, 0.02, [key('Tab')]);
      route.step(shell, 0.02, [key('Enter')]);
    }
    deliver('envoy');
    await saved;
    route.step(shell, 0.02, [key('Tab')]);
    const last = said.filter((msg) => msg.kind === 'announce').at(-1)?.text;
    assert.ok(last?.includes(choose ? 'Sol Memorial' : 'Bastion Row'));
    assert.match(last ?? '', /Tracking/);
    route.stop();
  }
});

test('visiting the terminal and browsing stock advances the route without a purchase or hire and waits for actual boarding', async () => {
  const { platform, make, said } = fixture();
  const watch = make();
  const { shell } = shellAt('meeting', { age: 19, profile, paused: true }, false);
  const envoy = factions.indexOf('Dorset');
  const route = new HomeRoute(
    platform,
    () =>
      Promise.resolve({
        canBoard: () => true,
        draw(_target, _ctx, frame) {
          assert.ok(frame.use);
          assert.ok(frame.meet);
          if (watch.destination === envoy) {
            assert.equal(frame.city?.target, envoy);
            frame.meet(envoy, 'Orin Vale', []);
          } else {
            assert.equal(frame.city?.target, watch.destination);
            frame.visitPlace?.('terminal', undefined, []);
          }
        },
      }),
    undefined,
    watch,
  );
  const ctx = { save() {}, restore() {}, clearRect() {} } as unknown as OffscreenCanvasRenderingContext2D;
  const target = { width: 768, height: 432 } as GPUTexture;
  route.enter(shell);
  await Promise.resolve();
  route.step(shell, 0, []);
  route.step(shell, 57, []);
  route.step(shell, 0.02, [], [start]);
  route.step(shell, 0.02, [key('Tab')]);
  route.step(shell, 0.02, [key('Enter')]);
  for (const step of [2, 3]) {
    assert.equal(watch.objective(keys, city)?.step, step);
    route.step(shell, 0.02, [key('e')]);
    route.draw(target, ctx, { glyphs: {} });
    if (step === 2) {
      assert.equal(shell.route, 'paused');
      assert.ok(!said.some((msg) => msg.kind === 'envoy'));
      route.step(shell, 0.02, [], [{ kind: 'resume' }]);
    } else {
      const desk = said.filter((msg) => msg.kind === 'envoy').at(-1)?.data;
      assert.equal(desk?.index, envoy);
      assert.equal(desk?.market, undefined);
      assert.equal(desk?.reviewTrade, true);
      route.step(shell, 0.02, [], [{ kind: 'envoy', action: 'leave' }]);
      assert.equal(watch.destination, envoy);
      assert.match(watch.objective(keys, city)!.title, /gear shop/);
      route.step(shell, 0.02, [key('e')]);
      route.draw(target, ctx, { glyphs: {} });
      route.step(shell, 0.02, [], [{ kind: 'envoy', action: 'stock', id: 'Dorset', ahead: 0 }]);
      assert.equal(watch.destination, envoy);
      route.step(
        shell,
        0.02,
        [],
        [
          { kind: 'envoy', action: 'browse' },
          { kind: 'envoy', action: 'leave' },
        ],
      );
    }
    assert.equal(watch.objective(keys, city)?.step, step === 2 ? 3 : 5);
  }
  assert.equal(watch.destination, -1);
  route.step(shell, 0.02, [key('n')]);
  route.step(shell, 1.25, []);
  route.step(shell, 1.51, []);
  assert.equal(shell.boarding, true);
  assert.equal(watch.objective(keys, city)?.step, 5);
  shell.run = { ...shell.run!, step: 'orbit', paused: false };
  route.step(shell, 0.01, []);
  route.step(shell, 2, []);
  assert.equal(route.active, false);
  watch.deck(profile);
  assert.equal(watch.objective(keys)?.step, 6);
  watch.deck(profile, { crew: true });
  watch.deck(profile, { operations: true });
  inspectPlanet(watch, profile);
  assert.equal(said.filter((msg) => msg.kind === 'news').length, 1);
});

const pen: unknown = new Proxy({}, { get: (_pen, name) => (name === 'width' ? 0 : () => pen), set: () => true });
test('a terminal moves on only the pin of its own stop, never another the commander set by hand', async () => {
  const hall = factions.indexOf('Dorset');
  for (const [pledge, pinned, then] of [
    ['Dorset', messTarget, messTarget],
    ['Dorset', memorialTarget, hall],
    ['Dorset', -1, hall],
    [null, memorialTarget, -1],
  ] as const) {
    const { platform, make } = fixture();
    const { shell } = shellAt('meeting', { age: 19, profile: { ...profile, pledge }, paused: true }, false);
    let pin = -1;
    let visit = false;
    const scene = {
      canBoard: () => true,
      draw(_target: GPUTexture, _ctx: OffscreenCanvasRenderingContext2D, frame: HomeFrame) {
        pin = frame.city!.target;
        if (visit) frame.visitPlace!('terminal', undefined, []);
      },
    };
    const route = new HomeRoute(platform, () => Promise.resolve(scene), undefined, make());
    const look = (...keys: string[]) => {
      for (const code of keys) route.step(shell, 0.02, [key(code)]);
      route.step(shell, 0.02, []);
      route.draw({ width: 768, height: 432 } as GPUTexture, pen as OffscreenCanvasRenderingContext2D, { glyphs: {} });
      return pin;
    };
    route.enter(shell);
    await Promise.resolve();
    route.step(shell, 0, []);
    route.step(shell, 57, []);
    route.step(shell, 0.02, [], [start]);
    if (pinned >= 0) {
      const down = routeOrder.indexOf(pinned) - routeOrder.indexOf(memorialTarget);
      assert.equal(look('Tab', ...Array<string>(down).fill('ArrowDown'), 'Enter'), pinned);
    }
    visit = true;
    look();
    visit = false;
    route.step(shell, 0.02, [], [{ kind: 'resume' }]);
    assert.equal(look(), then, pledge + ' / ' + pinned);
    route.stop();
  }
});

test('the terminal can be visited without a pin and repeated visits cannot skip the envoy', async () => {
  const { make } = fixture();
  const watch = make();
  watch.follow(profile, true);
  await Promise.resolve();
  watch.welcome(PREFS, [], keys);
  watch.welcome(PREFS, [start], keys);
  assert.equal(watch.suggestion, memorialTarget);
  assert.match(watch.objective(keys, { ...city, speaker: memorialTarget })!.hint, /Press E/);
  assert.equal(watch.visitTerminal(), true);
  assert.equal(watch.visitTerminal(), false);
  assert.equal(watch.destination, factions.indexOf('Dorset'));
  assert.equal(watch.objective(keys, city)?.step, 3);
});

test('compact cards retain the way past optional stops and yield to the live station prompt', async () => {
  const { make } = fixture();
  const watch = make();
  watch.follow(profile, true);
  await Promise.resolve();
  const mode = { touch: true };
  watch.welcome(PREFS, [], mode);
  watch.welcome(PREFS, [start], mode);
  watch.visitTerminal();
  watch.meet(factions.indexOf('Dorset'));
  watch.browse(factions.indexOf('Dorset'));
  const view = { width: 568, height: 320, ratio: 1 };
  const box = trackerBounds(view, view.width);
  assert.equal(box.h, 57);
  const seen: string[] = [];
  const nothing = () => {};
  const pen = {
    save: nothing,
    restore: nothing,
    translate: nothing,
    scale: nothing,
    beginPath: nothing,
    moveTo: nothing,
    lineTo: nothing,
    closePath: nothing,
    fill: nothing,
    stroke: nothing,
    fillRect: nothing,
    fillText: (line: string) => seen.push(line),
  } as unknown as OffscreenCanvasRenderingContext2D;
  drawObjective(pen, watch.objective(mode, city)!, box);
  assert.ok(seen.some((text) => text.includes('Hold Vessel')));
  watch.deck(profile, { crew: true, actor: { x: 0, y: 1.6, z: 0, yaw: -Math.PI / 2, pitch: 0 } });
  drawObjective(pen, watch.objective(mode)!, box);
  assert.ok(seen.some((text) => text.includes('Operations')));
  const draws: string[] = [];
  const motion = { draw: (_ctx: unknown, key: string) => draws.push(key) } as unknown as UiMotion;
  trackWatch(watch, motion, pen, { width: 390, height: 219, ratio: 1 }, 390, true, false);
  assert.equal(draws.length, 0);
  trackWatch(watch, motion, pen, view, 568, true, false);
  assert.deepEqual(draws, ['first-watch']);
});

test('a saved shop lesson waits for stock after a pause and a reload', async () => {
  const { make, records } = fixture();
  const watch = make();
  watch.follow(profile);
  await Promise.resolve();
  watch.change('start', profile);
  watch.visitTerminal();
  const index = watch.destination;
  assert.ok(watch.meet(index));
  assert.ok(watch.change('stop', profile));
  assert.equal(watch.browse(index), false);
  assert.deepEqual([...records.values()], ['paused/trade']);
  const again = make();
  again.follow(profile);
  await Promise.resolve();
  assert.ok(again.change('resume', profile));
  assert.equal(again.destination, index);
  assert.ok(again.meet(index));
  assert.ok(again.browse(index));
  assert.deepEqual([...records.values()], ['board']);
});
