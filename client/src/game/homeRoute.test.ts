import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { InputEvent, Pad } from '../platform/input.ts';
import type { Platform } from '../platform/platform.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { HomeFrame } from './homeInput.ts';
import type { CourtPresence } from './homecoming.ts';
import type { Shell } from './shell.ts';
import { HomeRoute } from './homeRoute.ts';
import { badgeBusy } from './courtRoster.ts';
import { fileOf, key, shellAt, VIEW } from './shellForTests.ts';

const look = { face: 3, skin: 1, hair: 5, color: 4, beard: 0, headset: 2, outfit: 2 };

function fixture(step: 'orbit' | 'meeting', accept = true) {
  let requests = 0;
  let queued = false;
  let pad: Pad | null = null;
  let free = false;
  let fault: Error | null = null;
  const faults: unknown[] = [];
  const announcements: string[] = [];
  const labels: (string | null)[] = [];
  const asked: ScoreCommand[] = [];
  const frames: HomeFrame[] = [];
  let landed = 0;
  let debriefs = 0,
    pauses = 0;
  let locks = 0,
    handed = 0;
  const view = { width: 960, height: 540, ratio: 1 };
  const platform = {
    lock() {},
    view,
    get pad() {
      return pad;
    },
    menus(message: { kind: string; text?: string; label?: string | null }) {
      if (message.kind === 'skip') labels.push(message.label ?? null);
      if (message.kind === 'announce' && message.text) announcements.push(message.text);
      if (message.kind === 'announce' && message.text?.startsWith('Sol Court.')) landed++;
    },
    fault(error: unknown) {
      faults.push(error);
    },
    sound: {
      score(command: ScoreCommand) {
        asked.push(command);
      },
    },
  } as unknown as Platform;
  const shell = {
    run: { step, paused: step === 'meeting', age: 18.5, profile: { cleared: true, save: 'orbit' } },
    get paused(): boolean {
      return !!shell.run?.paused;
    },
    profile: { alias: 'Kestrel', look },
    prefs: { sens: 1, steady: false },
    wrist: { active: false },
    get boarding() {
      return queued;
    },
    boardVessel() {
      requests++;
      queued = accept;
      return accept;
    },
    togglePause() {
      pauses++;
    },
    choose() {
      shell.route = '';
    },
    release() {},
    takeLock() {
      locks++;
    },
    handBack() {
      handed++;
    },
    debrief() {
      debriefs++;
    },
  } as unknown as Shell;
  let ready = () => {};
  let released = 0;
  let refreshes = 0;
  const home = new HomeRoute(
    platform,
    () =>
      new Promise((resolve) => {
        ready = () =>
          resolve({
            canBoard: () => free,
            refreshVisitors: () => void refreshes++,
            release: () => void released++,
            draw(_target, _ctx, frame) {
              if (fault) throw fault;
              frames.push(frame);
            },
          });
      }),
  );
  home.enter(shell);
  const advance = (dt: number, leave = false, skip = false) =>
    home.step(shell, dt, leave ? [key('Escape')] : [], skip ? [{ kind: 'skip' }] : []);
  const draw = (resized = false, registry?: HomeFrame['registry']) => {
    assert.equal(home.showsHome, true);
    const ctx = {
      save() {},
      restore() {},
      clearRect() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      closePath() {},
      fill() {},
      stroke() {},
      translate() {},
      scale() {},
      fillRect() {},
      fillText() {},
    } as unknown as OffscreenCanvasRenderingContext2D;
    home.draw({ width: 960, height: 540 } as GPUTexture, ctx, { glyphs: {} }, resized, registry);
    return frames.at(-1)!;
  };
  return {
    home,
    shell,
    view,
    released: () => released,
    refreshes: () => refreshes,
    pauses: () => pauses,
    faults,
    announcements,
    labels,
    buttons(...held: number[]) {
      pad = {
        pressed: Array.from({ length: 17 }, (_value, i) => held.includes(i)),
        standard: true,
        buttons: [],
        axes: [],
      };
    },
    failDraw(value: Error | null) {
      fault = value;
    },
    drain() {
      queued = false;
    },
    requested: () => requests,
    free(this: void, value: boolean) {
      free = value;
    },
    hold: (dt = 0, repeat = false) => {
      const key = { kind: 'key' as const, key: 'n', code: 'KeyN', down: true, repeat };
      home.step(shell, dt, repeat ? [key] : [{ ...key, down: false }, key]);
    },
    asked,
    advance,
    ready,
    draw,
    landed: () => landed,
    locks: () => locks,
    handed: () => handed,
    completed: () => debriefs,
    drawn: () => frames.length,
    revisit: () => home.enter(shell),
  };
}
test('the first flight reads the current ship even when the city streamed before commissioning', async () => {
  const { ready, advance, draw } = fixture('meeting');
  ready();
  await Promise.resolve();
  advance(0);
  advance(4);
  const registry = { intro: { vessel: 'Warden', livery: 2 }, pledge: null };
  assert.deepEqual(draw(false, registry).registry, registry);
  advance(9);
  const restored = { ...registry, pledge: 'Jovian' } as const;
  assert.deepEqual(draw(false, restored).registry, restored);
});

test('Sol Court opens pause with the instance roster over the active visit, preserving the first meeting and normal orbit pause', async () => {
  for (const step of ['meeting', 'orbit'] as const) {
    const first = step === 'meeting';
    const profile = fileOf({ cleared: true, save: 'orbit', wardrobe: { headset: 0b100, outfit: 0b10 } });
    const { shell, said } = shellAt(step, { age: 18.5, paused: first, profile }, false);
    const platform = { view: VIEW, pad: null, menus() {}, sound: { score() {} } } as unknown as Platform;
    const visitor = { id: '7', account: 'Rey', name: 'Peregrine', level: 23, glyph: 3, title: 'Vanguard', busy: true };
    const heard: string[] = [];
    const guest = { id: '8', name: 'Harrow', level: 1 };
    let here: ReturnType<CourtPresence['roster']> = [visitor, guest].map((peer) => ({ ...peer, x: 500, z: -40 }));
    const presence = {
      selfId: 'here',
      roster: () => here,
      stands: () => undefined,
      frame: (still: boolean, busy: boolean, title: number) =>
        void heard.push(busy ? 'busy-' + title : still ? 'still' : 'free'),
      leave: () => void heard.push('left'),
    };
    const home = new HomeRoute(platform, () =>
      Promise.resolve({
        ...(first && { presence }),
        draw() {},
        canBoard: () => true,
      }),
    );
    home.enter(shell);
    await Promise.resolve();
    home.step(shell, 1.5, []);
    home.step(shell, 57, []);
    home.step(shell, 0, [key('p')]);
    const message = said.at(-1);
    assert.ok(message?.kind === 'menu' && message.menu?.kind === 'paused');
    assert.equal(message.menu.context, 'city');
    assert.equal(message.menu.openSocial, undefined);
    const own = { id: 'self', name: profile.alias, online: true };
    const { account, ...shown } = visitor;
    // Another is known by the username of their account; a guest, whom nothing can be asked of, by their number.
    const others = [
      { ...shown, id: `@${account}`, online: true },
      { ...guest, id: '#8', online: true, guest: true },
    ];
    assert.deepEqual(message.menu.social, {
      place: 'space',
      location: 'Sol Court',
      selfId: own.id,
      friends: [],
      game: first ? [own, ...others] : [own],
    });
    assert.equal(shell.paused, true);
    heard.length = 0;
    // A menu keeps the commander standing, but title changes from the run still reach the city.
    for (const title of [9, 0]) {
      shell.run = { ...shell.run!, profile: { ...profile, title } };
      home.step(shell, 1, []);
    }
    assert.deepEqual(heard, first ? ['busy-9', 'busy-0'] : []);
    here = [];
    assert.deepEqual(home.court(profile.alias)?.game, [own]);
    home.step(shell, 5, [key('Escape')], [{ kind: 'resume' }]);
    assert.equal(shell.route, '');
    assert.equal(shell.paused, first);
    assert.deepEqual(shell.take(), first ? {} : { acts: ['pause', 'pause'] });
    home.step(shell, 1, []);
    if (first) assert.equal(heard.at(-1), 'free', 'the meeting is still paused, the menu is closed');
    assert.equal(home.showsHome, true);
    assert.equal(home.transferAge, -1);
    home.step(shell, 0, [], [{ kind: 'wardrobe', owner: profile.alias, outfit: 1, headset: 2 }]);
    assert.deepEqual(shell.take(), { acts: [{ wardrobe: { outfit: 1, headset: 2 } }] });
    home.step(shell, 0, [key('p')]);
    home.step(shell, 0, [], [{ kind: 'saveTitle' }]);
    assert.equal(home.active, false);
    if (first) assert.equal(heard.at(-1), 'left');
    assert.deepEqual(shell.take().acts?.at(-1), { title: true });
  }
});
test('one who transmits up leaves the shared city at once, before the crossing covers the view', async () => {
  const { shell } = shellAt('orbit', { age: 18.5, profile: fileOf({ cleared: true, save: 'orbit' }) }, false);
  const platform = { view: VIEW, pad: null, menus() {}, lock() {}, sound: { score() {} } } as unknown as Platform;
  let left = 0;
  const presence = { selfId: '1', roster: () => [], stands: () => {}, frame: () => {}, leave: () => void left++ };
  const home = new HomeRoute(platform, () => Promise.resolve({ presence, draw() {}, canBoard: () => true }));
  home.enter(shell);
  await Promise.resolve();
  home.step(shell, 1.5, []);
  home.step(shell, 57, []);
  assert.equal(left, 0);
  home.step(shell, 0, [key('n')]);
  home.step(shell, 0.2, []);
  for (let held = 0; held < 20 && !left; held++) home.step(shell, 0.1, []);
  assert.equal(left, 1);
  assert.equal(home.active, true);
});

test('the field inventory shortcut and vessel storage hide the remote level until the player returns', () => {
  const { shell } = shellAt('breach', { context: 'deployment' });
  assert.equal(badgeBusy(shell), false);
  shell.action('i');
  assert.equal(badgeBusy(shell), true);
  shell.choose({ kind: 'resume' });
  assert.equal(badgeBusy(shell), false);
  const deck = shellAt('orbit').shell;
  assert.equal(badgeBusy(deck, true), true);
  assert.equal(badgeBusy(deck, false), false);
});

test('the command bay pause uses its own instance and does not force the Social tab', () => {
  const { shell, said } = shellAt('orbit', { profile: fileOf({ cleared: true, save: 'orbit' }) });
  shell.action('p');
  const message = said.at(-1);
  assert.ok(message?.kind === 'menu' && message.menu?.kind === 'paused');
  assert.equal(message.menu.openSocial, undefined);
  assert.equal(message.menu.context, 'vessel');
  assert.equal(message.menu.social?.place, 'orbit');
  assert.deepEqual(message.menu.social?.game, [{ id: 'self', name: 'Kestrel', online: true }]);
});

test('a hidden court cannot advance dialogue, departure and disconnect clear each visit once', async () => {
  const { home, asked, advance, ready, draw, drawn, revisit, free, hold } = fixture('meeting');
  ready();
  await Promise.resolve();
  advance(0);
  advance(57);
  const person = { id: 'local', name: 'Rae Tun', lines: ['Hello.'], track: [], role: 'Resident', outfit: 0 };
  const player = { x: 0, z: 0, yaw: 0 };
  const first = draw();
  assert.ok(first.speech);
  first.speech.follow([], player, first.time, person, person.lines[0]);
  home.shown(true);
  advance(10);
  draw();
  assert.equal(drawn(), 1);
  home.shown(false);
  advance(0.1);
  const second = draw();
  assert.equal(second.time, 57.1);
  second.speech!.follow([], player, second.time, person, person.lines[0]);
  free(true);
  hold();
  advance(1.25);
  assert.deepEqual(asked.at(-2), { kind: 'blurb', line: null, offset: 0 });
  assert.deepEqual(asked.at(-1), { kind: 'home', action: 'transmit' });
  home.stop();
  assert.equal(asked.filter((command) => command.kind === 'blurb').length, 2);
  revisit();
  advance(0);
  advance(57);
  const third = draw();
  third.speech!.follow([], player, third.time, person, person.lines[0]);
  home.stop();
  assert.deepEqual(asked.at(-2), { kind: 'blurb', line: null, offset: 0 });
  assert.equal(asked.filter((command) => command.kind === 'blurb').length, 4);
});
test('a deck transfer holds at full cover while streaming and reveals the court without replaying the descent', async () => {
  const { home, asked, advance, ready, draw, landed, completed, free, hold, pauses } = fixture('orbit');
  advance(0.75);
  assert.equal(home.showsHome, false);
  assert.equal(home.transferAge, 0.75);
  advance(2);
  assert.equal(home.transferAge, 1.5);
  advance(5);
  assert.equal(home.transferAge, 1.5);
  ready();
  await Promise.resolve();
  advance(0.01);
  assert.equal(home.showsHome, true);
  assert.equal(home.transferAge, -1);
  const arrival = draw();
  assert.equal(arrival.time, 52.5);
  assert.deepEqual(arrival.look, look);
  assert.equal(arrival.departure, undefined);
  advance(2, true);
  assert.equal(draw().time, 54.5);
  advance(1.75, true, true);
  assert.equal(draw().time, 56.25);
  assert.equal(landed(), 0);
  advance(0.25);
  assert.equal(draw().time, 56.5);
  assert.equal(landed(), 1);
  free(true);
  advance(0.1, true);
  assert.equal(pauses(), 1);
  advance(0);
  assert.equal(draw().departure, undefined);
  hold();
  advance(1.25);
  assert.equal(draw().departure, 0);
  advance(0.75, true, true);
  assert.equal(draw().departure, 0.75);
  assert.equal(home.transferAge, 0.75);
  assert.equal(home.showsHome, true);
  advance(1);
  assert.equal(home.showsHome, false);
  assert.equal(home.active, true);
  advance(2);
  assert.equal(home.active, false);
  assert.equal(completed(), 0);
  assert.deepEqual(asked, [
    { kind: 'home', action: 'court' },
    { kind: 'home', action: 'transmit' },
    { kind: 'home', action: 57 },
    { kind: 'fx', voice: 'court.hold', pan: 0 },
    { kind: 'home', action: 'transmit' },
    { kind: 'home', action: 'stop' },
    { kind: 'cue', name: 'vessel' },
  ]);
});
test('each step asks for its sound again once the city has streamed, so another commander’s flight has its music', async () => {
  const { home, asked, ready } = fixture('meeting');
  ready();
  await Promise.resolve();
  asked.splice(0);
  home.prepare('meeting');
  home.prepare('orbit');
  assert.deepEqual(asked, [
    { kind: 'home', action: 'prepare' },
    { kind: 'home', action: 'court' },
  ]);
});
test('Venn hands off once, a skip seeks into the embedded transfer and Escape cannot leave the court', async () => {
  const { home, asked, advance, ready, draw, landed, completed, pauses } = fixture('meeting');
  ready();
  await Promise.resolve();
  advance(0.016);
  advance(1, false, true);
  assert.equal(home.showsHome, true);
  assert.equal(draw().time, 51);
  advance(1.5, true, true);
  assert.equal(draw().time, 52.5);
  advance(3.75, true);
  assert.equal(landed(), 0);
  advance(0.25);
  assert.equal(draw().time, 56.5);
  assert.equal(landed(), 1);
  advance(0.1, true);
  assert.equal(pauses(), 1);
  advance(0);
  assert.equal(draw().departure, undefined);
  advance(4);
  assert.equal(completed(), 0);
  assert.ok(home.showsHome);
  assert.deepEqual(asked, [
    { kind: 'home', action: 'prepare' },
    { kind: 'home', action: 0 },
    { kind: 'home', action: 51 },
  ]);
});

test('an uninterrupted flight locks controls until the third-person shot resolves', async () => {
  const { home, asked, advance, ready, draw, landed } = fixture('meeting');
  ready();
  await Promise.resolve();
  advance(0.01);
  advance(51, true);
  assert.equal(draw().time, 51);
  advance(5.25, true);
  assert.equal(draw().departure, undefined);
  assert.equal(landed(), 0);
  advance(0.25);
  advance(0.5);
  assert.equal(draw().time, 57);
  assert.equal(landed(), 1);
  assert.equal(home.transferAge, -1);
  assert.deepEqual(asked, [
    { kind: 'home', action: 'prepare' },
    { kind: 'home', action: 0 },
  ]);
});

test('first hold waits under cover for the room, boards exactly once and bypasses the debrief', async () => {
  const scene = fixture('meeting');
  scene.ready();
  await Promise.resolve();
  scene.advance(0);
  scene.advance(57);
  scene.free(true);
  assert.equal(scene.shell.paused, true);
  scene.hold();
  scene.advance(1.24);
  assert.equal(scene.draw().departure, undefined);
  scene.advance(0.01);
  assert.equal(scene.draw().departure, 0);
  scene.advance(1.49);
  assert.equal(scene.requested(), 0);
  scene.advance(0.02);
  assert.equal(scene.requested(), 1);
  scene.advance(6);
  assert.equal(scene.home.transferAge, 1.5);
  assert.equal(scene.home.showsHome, true);
  assert.equal(scene.requested(), 1);
  assert.equal(scene.completed(), 0);
  assert.deepEqual(scene.asked.slice(-2), [
    { kind: 'home', action: 'transmit' },
    { kind: 'home', action: 'stop' },
  ]);
  // The authoritative Orbit scene plays its own score and announces its arrival.
  scene.shell.run = { ...scene.shell.run!, step: 'orbit', paused: false };
  scene.advance(0.01);
  assert.equal(scene.home.showsHome, false);
  assert.equal(scene.home.active, true);
  scene.advance(2);
  assert.equal(scene.home.active, false);
  assert.equal(scene.requested(), 1);
  assert.equal(scene.completed(), 0);
  assert.equal(
    scene.asked.some((command) => command.kind === 'cue'),
    false,
  );
});

test('a disabled view, menu or tab change interrupts a hold and a held key cannot port across it', async () => {
  const scene = fixture('meeting');
  scene.ready();
  await Promise.resolve();
  scene.advance(0);
  scene.advance(57);
  scene.hold();
  scene.free(true);
  scene.hold(2, true);
  scene.hold();
  scene.advance(0.8);
  scene.free(false);
  scene.advance(0.6);
  scene.free(true);
  scene.hold(1.4, true);
  scene.hold();
  scene.shell.route = 'paused';
  scene.advance(1.4);
  scene.shell.route = '';
  scene.hold();
  scene.advance(1);
  scene.home.shown(true);
  scene.advance(60);
  scene.home.shown(false);
  scene.hold(2, true);
  assert.equal(scene.draw().departure, undefined);
  assert.equal(scene.requested(), 0);
  assert.equal(
    scene.asked.some((command) => command.kind === 'home' && command.action === 'transmit'),
    false,
  );
});

test('a refusal leaves the Court playable and arms a fresh attempt', async () => {
  const scene = fixture('meeting', false);
  scene.ready();
  await Promise.resolve();
  scene.advance(0);
  scene.advance(57);
  scene.free(true);
  scene.hold();
  scene.advance(1.25);
  scene.advance(2);
  assert.equal(scene.requested(), 1);
  assert.equal(scene.draw().departure, undefined);
  assert.equal(scene.home.transferAge, -1);
  assert.equal(scene.home.showsHome, true);
  assert.equal(scene.completed(), 0);
  scene.hold();
  scene.advance(1.25);
  assert.equal(scene.draw().departure, 0);
});

test('on later visits N returns to the existing orbit without reloading the checkpoint', async () => {
  const scene = fixture('orbit');
  scene.ready();
  await Promise.resolve();
  scene.advance(1.5);
  scene.advance(4);
  scene.free(true);
  scene.hold();
  scene.advance(1.25);
  assert.equal(scene.draw().departure, 0);
  scene.advance(4);
  assert.equal(scene.home.active, false);
  assert.equal(scene.requested(), 0);
  assert.equal(scene.completed(), 0);
  assert.deepEqual(scene.asked.at(-1), { kind: 'cue', name: 'vessel' });
});

test('a deck unlock arrives during loading and a cancelled stream cannot open the Court later', async () => {
  const scene = fixture('orbit');
  scene.shell.locked = true;
  scene.home.step(scene.shell, 5, [{ kind: 'lock', held: false }]);
  assert.equal(scene.shell.locked, false);
  assert.equal(scene.home.transferAge, 1.5);
  scene.home.step(scene.shell, 1, [key('Escape')]);
  assert.equal(scene.home.active, false);
  assert.equal(scene.home.transferAge, -1);
  scene.ready();
  await Promise.resolve();
  scene.advance(10);
  assert.equal(scene.home.active, false);
  scene.revisit();
  scene.advance(1.5);
  assert.equal(scene.draw().time, 52.5);
});

test('after a consumed boarding act is refused, the score resumes and Y must be released before retry', async () => {
  const scene = fixture('meeting');
  scene.ready();
  await Promise.resolve();
  scene.buttons(0);
  scene.advance(0);
  scene.buttons();
  scene.advance(57);
  assert.match(scene.announcements.at(-1)!, /Hold Y/);
  scene.free(true);
  scene.buttons(3);
  scene.advance(0);
  scene.advance(1.25);
  scene.advance(1.5);
  assert.equal(scene.requested(), 1);
  scene.advance(30);
  assert.equal(scene.home.transferAge, 1.5);
  scene.drain();
  scene.advance(0.25);
  assert.equal(scene.home.transferAge, -1);
  const restored = scene.draw();
  assert.equal(restored.departure, undefined);
  assert.deepEqual(scene.asked.at(-1), { kind: 'home', action: restored.time });
  scene.advance(1);
  scene.advance(2);
  assert.equal(scene.draw().departure, undefined);
  scene.buttons();
  scene.advance(0);
  scene.buttons(3);
  scene.advance(0);
  scene.advance(1.25);
  assert.equal(scene.draw().departure, 0);
  assert.equal(scene.completed(), 0);
});

test('an overlaid menu cancels movement, use and leave as well as boarding', async () => {
  const scene = fixture('orbit');
  scene.ready();
  await Promise.resolve();
  scene.advance(1.5);
  scene.advance(4);
  scene.free(true);
  scene.hold();
  scene.advance(1.1);
  scene.shell.route = 'paused';
  scene.buttons(0, 9);
  scene.advance(1, true);
  scene.draw();
  assert.equal(scene.drawn(), 0);
  scene.shell.route = '';
  scene.advance(1);
  const frame = scene.draw();
  assert.equal(frame.use, false);
  assert.equal(frame.departure, undefined);
  assert.equal(scene.home.transferAge, -1);
});

test('a walking key still down as a menu over the court closes walks on at once, and no action key does', async () => {
  const press = (name: string, down = true, repeat = false) => ({
    ...{ kind: 'key' as const, code: `Key${name}`, key: name.toLowerCase(), down, repeat },
  });
  for (const [what, under, after, z] of [
    ['held all the while', [], [], 1],
    ['let go under it', [press('W', false)], [], 0],
    ['let go, and pressed under it, where the page keeps the press', [press('W', false)], [press('W', true, true)], 1],
  ] as const) {
    const scene = fixture('orbit'),
      { home, shell } = scene;
    scene.ready();
    await Promise.resolve();
    scene.advance(1.5);
    scene.advance(4);
    scene.free(true);
    home.step(shell, 0.02, [press('W'), press('E')]);
    shell.route = 'paused';
    home.step(shell, 0.02, under);
    home.step(shell, 0.02, [], [{ kind: 'resume' }]);
    home.step(shell, 0.02, after);
    const { z: walks, use } = scene.draw();
    assert.deepEqual([walks, use], [z, false], what);
  }
});

test('behind a menu the court is painted again only as its layers are resized, with no time or input in it', async () => {
  const scene = fixture('orbit');
  scene.ready();
  await Promise.resolve();
  scene.advance(1.5);
  scene.advance(4);
  scene.free(true);
  scene.advance(0.5);
  scene.home.step(scene.shell, 0.02, [key('w'), key('e')]);
  const last = scene.draw();
  assert.ok(last.z > 0 && last.use, 'the last frame walks and uses');
  scene.shell.route = 'paused';
  scene.advance(0.02);
  scene.draw();
  assert.equal(scene.drawn(), 1, 'the picture stays');
  assert.equal(scene.refreshes(), 1, 'Social still sees new arrivals and departures');
  scene.view.width = 640;
  const again = scene.draw(true);
  assert.equal(scene.drawn(), 2, 'resized layers are empty until they are painted');
  assert.deepEqual([again.time, again.dt, again.turn, again.tilt, again.use], [last.time, 0, 0, 0, false]);
  assert.equal(again.city?.view.width, 640, 'laid out for the new size');
  scene.draw();
  assert.equal(scene.drawn(), 2, 'and painted once');
});

test('a transient draw failure ends only the current visit', async () => {
  const scene = fixture('orbit');
  scene.ready();
  await Promise.resolve();
  scene.advance(1.5);
  const error = new Error('one lost frame');
  scene.failDraw(error);
  scene.draw();
  scene.advance(0.1);
  assert.equal(scene.home.active, false);
  assert.deepEqual(scene.faults, [error]);
  scene.failDraw(null);
  scene.revisit();
  scene.advance(1.5);
  assert.equal(scene.draw().time, 52.5);
  assert.deepEqual(scene.faults, [error]);
});

test('a stalled trip offers a touch exit on top of the scan and honors a tap during the final load frame', async () => {
  for (const cancel of [true, false]) {
    const scene = fixture('orbit');
    scene.advance(1);
    assert.equal(scene.labels.at(-1), null);
    scene.advance(0.5);
    scene.advance(8);
    assert.deepEqual(scene.labels, [null, 'cancel']);
    scene.ready();
    await Promise.resolve();
    scene.advance(0.02, false, cancel);
    assert.equal(scene.labels.at(-1), null);
    assert.equal(scene.home.active, !cancel);
    assert.equal(scene.home.showsHome, !cancel);
    scene.advance(6);
    assert.equal(scene.home.active, !cancel);
  }
});

test("the meeting's route leaves while its scene has not streamed, and skips the scene once it has", async () => {
  const stalled = fixture('meeting');
  assert.deepEqual(stalled.labels, ['cancel']);
  for (let second = 0; second < 20; second++) stalled.advance(1);
  stalled.advance(0.02, false, true);
  assert.equal(stalled.home.active, false, 'a stalled download keeps an exit');
  const streamed = fixture('meeting');
  streamed.ready();
  await Promise.resolve();
  streamed.advance(0.02);
  assert.deepEqual(streamed.labels, ['cancel', 'scene']);
  assert.equal(streamed.home.active, true);
  streamed.home.stop(streamed.shell);
  assert.equal(streamed.released(), 1, 'the court lets go of its screen targets once left');
});

test('the pointer is the walk’s as they land, and the deck’s as they come back aboard, with no press', async () => {
  const { shell, home, advance, ready, landed, handed, free } = fixture('orbit');
  ready();
  await Promise.resolve();
  advance(1.5);
  advance(1);
  assert.deepEqual([landed(), handed()], [0, 0], 'the flight has no use for it');
  advance(57);
  assert.deepEqual([landed(), handed()], [1, 1]);
  advance(1);
  assert.equal(handed(), 1, 'once');
  free(true);
  home.step(shell, 0, [{ ...key('n'), code: 'KeyN' } as InputEvent]);
  for (let i = 0; i < 40 && home.active; i++) advance(0.25);
  assert.equal(home.active, false, 'aboard');
  assert.equal(handed(), 2);
});

test('in the court a mouse press asks for the pointer, as in play, so the look follows the mouse', async () => {
  const { home, shell, advance, ready, landed, locks } = fixture('orbit');
  advance(2.75);
  ready();
  await Promise.resolve();
  advance(0.01);
  advance(4);
  assert.equal(landed(), 1, 'the player has control');
  const press = { kind: 'pointer' as const, id: 1, type: 'mouse', x: 300, y: 200, button: 0 };
  home.step(shell, 0.02, [
    { ...press, phase: 'down' },
    { ...press, phase: 'up' },
  ]);
  assert.equal(locks(), 1);
});

test('location changes are announced once and marking a stop does not move the commander or start a transfer', async () => {
  const { home, shell, advance, ready, announcements, draw, free, handed } = fixture('orbit');
  ready();
  await Promise.resolve();
  advance(1.5);
  advance(57);
  free(true);
  home.step(shell, 0, [key('Tab')]);
  assert.match(announcements.at(-1)!, /City directory.*Sol Memorial/);
  const count = announcements.length;
  advance(0.1);
  assert.equal(announcements.length, count);
  home.step(shell, 0.1, [key('s'), key('s')]);
  assert.match(announcements.at(-1)!, /North lookout/);
  assert.equal(handed(), 1, 'as they landed: the directory is still open');
  home.step(shell, 0.1, [key('Enter')]);
  assert.equal(handed(), 2, 'the pointer is the walk’s again as it shuts');
  assert.match(announcements.at(-1)!, /Tracking North lookout/);
  assert.equal(draw().city?.target, 5);
  assert.equal(draw().use, false);
  assert.equal(home.transferAge, -1);
});
