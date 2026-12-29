import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deckSection, DECK_SECTIONS } from '../mission/keel/sections.ts';
import type { InputEvent } from '../platform/input.ts';
import type { Platform } from '../platform/platform.ts';
import { freshPrefs } from '../platform/preferences.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import { touchButtons } from '../mission/scene/touch.ts';
import { deckControls } from './vesselHud.ts';
import { HomeRoute } from './homeRoute.ts';
import { controls, hear } from './controls.ts';
import { fileOf, key, padOf, painted, pointer, shellAt, VIEW } from './shellForTests.ts';

test('section names follow the deck from the normal spawn to the hangar rail in both directions', () => {
  const z = [-6.15, 0, 10, 20.3];
  assert.deepEqual(z.map(deckSection), DECK_SECTIONS);
  assert.deepEqual(z.reverse().map(deckSection), [...DECK_SECTIONS].reverse());
});

function deck() {
  const fixture = shellAt('orbit', { profile: fileOf({ cleared: true, save: 'orbit' }) });
  fixture.shell.locked = true;
  fixture.shell.prefs = freshPrefs(false);
  fixture.clear();
  return fixture;
}

function trip(view = VIEW, vessel = { berth: 'Raum' }) {
  const { shell, said, asked } = shellAt('orbit', { profile: fileOf({ cleared: true, save: 'orbit' }) });
  let transfers = 0;
  let pad: ReturnType<typeof padOf> | null = null;
  const platform = {
    view,
    get pad() {
      return pad;
    },
    menus() {},
    sound: {
      score(command: { action?: string }) {
        if (command.action === 'transmit') transfers++;
      },
    },
  } as unknown as Platform;
  const home = new HomeRoute(platform, () => Promise.resolve({ canBoard: () => true, draw() {} }), vessel);
  const step = (dt: number, ...events: InputEvent[]) => {
    if (home.active) home.step(shell, dt, events);
    else {
      const rest = home.deckInput(shell, REF_SCREEN, dt, events);
      if (!home.active) hear(shell, rest, view);
    }
  };
  return {
    home,
    shell,
    step,
    asked,
    said,
    transfers: () => transfers,
    buttons: (pressed: number[] | null) => {
      pad = pressed ? padOf(pressed) : null;
    },
  };
}

test('interacting on the deck and releasing pointer lock cannot land the player', () => {
  const { shell, step, asked, transfers } = trip();
  step(0, key('e'), key('e', false), { kind: 'lock', held: false });
  controls(shell, padOf([0]));
  step(3);
  assert.equal(shell.locked, false);
  assert.equal(asked.includes('land'), false);
  assert.deepEqual(shell.take(), {});
  assert.equal(transfers(), 0);
});

test('A does not steal the Start button on the deck', () => {
  const { shell, said, asked } = deck();
  controls(shell, padOf([0, 9]));
  controls(shell, padOf([0, 9]));
  assert.equal(shell.route, 'paused');
  assert.equal(said.filter((message) => message.kind === 'menu' && message.menu?.kind === 'paused').length, 1);
  assert.equal(asked.includes('land'), false);
  assert.equal(shell.interaction.held, false);
});

test('deck pause interrupts a departure on the last frame with P, Escape, Start or a tap', () => {
  for (const control of ['P', 'Escape', 'Start', 'tap']) {
    const { shell, said, step, transfers, buttons } = trip();
    step(0, key('n'));
    step(1);
    if (control === 'Start') {
      buttons([9]);
      step(0.25);
      controls(shell, padOf([9]));
    } else if (control === 'tap') {
      shell.touchMode = true;
      painted(shell);
      assert.deepEqual(touchButtons(), []);
      const { pause } = deckControls(REF_SCREEN, { touch: true, padMode: false }, VIEW).strip;
      step(0.25, pointer('down', 'touch', pause.x + pause.w / 2, pause.y + pause.h / 2));
    } else step(0.25, key(control));
    assert.equal(transfers(), 0, control);
    const message = said.at(-1);
    assert.ok(message?.kind === 'menu' && message.menu?.kind === 'paused', control);
    assert.equal(message.menu.context, 'vessel');
    assert.equal(message.menu.canDress, true);
    assert.equal(message.menu.social?.place, 'orbit');
    assert.equal(message.menu.openSocial, undefined);
    assert.equal(message.menu.primary, null);
    assert.equal(message.menu.haul, undefined);
    shell.choose({ kind: 'resume' });
    assert.equal(shell.route, '');
    assert.deepEqual(shell.take(), { acts: ['pause', 'pause'] });
  }
});

test("joining a friend's city from the menu closes it and goes down as soon as the bridge is free, once", () => {
  const { home, shell, step, transfers } = trip();
  assert.equal(home.canVisit(shell), true);
  shell.action('p');
  assert.equal(shell.route, 'paused');
  home.visit(shell);
  assert.equal(shell.route, '');
  shell.take();
  step(0);
  assert.deepEqual([home.active, transfers()], [true, 1]);
  assert.equal(home.canVisit(shell), false, 'not while crossing');
  home.stop(shell);
  step(0);
  assert.deepEqual([home.active, transfers()], [false, 1]);
});

test('Sol Court is reached only while the vessel is at Raum', () => {
  const vessel = { berth: 'Kestrel' };
  const { home, shell, step, transfers } = trip(VIEW, vessel);
  assert.equal(home.canVisit(shell), false);
  step(8, key('N'));
  step(8);
  assert.deepEqual([home.active, transfers()], [false, 0]);
  step(0, key('N', false));
  vessel.berth = 'Raum';
  assert.equal(home.canVisit(shell), true);
  step(8, key('N'));
  step(8);
  assert.deepEqual([home.active, transfers()], [true, 1]);
});

test('a friend cannot be joined before the ship is the commander’s own', () => {
  const { shell } = shellAt('meeting', { profile: fileOf({ cleared: true, save: 'orbit' }) });
  const home = new HomeRoute({} as Platform, () => Promise.reject(new Error('unused')));
  assert.equal(home.canVisit(shell), false);
});

test('only a fresh full hold can transmat back, even across arrival and a whole second crossing', async () => {
  const { step, home, shell, transfers } = trip();
  step(8, key('N'));
  step(1.249);
  step(0.01, key('n', false));
  step(3, key('n', true, true));
  assert.equal(transfers(), 0);
  step(0, key('n'));
  step(1.25);
  assert.equal(transfers(), 1);
  await Promise.resolve();
  step(1.5);
  step(2);
  step(2.1);
  step(3, key('n', true, true));
  step(0, key('e'), key('Escape'));
  assert.equal(shell.route, 'paused');
  step(3);
  assert.ok(home.showsHome);
  assert.equal(transfers(), 1);
  home.step(shell, 0, [], [{ kind: 'resume' }]);
  assert.equal(shell.route, '');
  step(0, key('n', false), key('n'));
  step(1.25);
  step(1.5);
  step(2);
  assert.equal(home.active, false);
  step(3, key('n', true, true));
  step(2);
  assert.equal(transfers(), 2);
  step(0, key('n', false), key('n'));
  step(1.25);
  assert.equal(transfers(), 3);
});

test('any interruption consumes a deck hold until N is pressed again', () => {
  for (const event of [{ kind: 'blur' }, { kind: 'lock', held: true }, key('e'), key('Meta')] as const) {
    const { step, transfers } = trip();
    step(0, key('n'));
    step(1);
    step(0.25, event);
    step(2, key('n', true, true));
    assert.equal(transfers(), 0);
  }
  const { step, home, shell, transfers } = trip();
  step(0, key('n'));
  step(1);
  home.shown(true);
  home.shown(false);
  step(3);
  assert.equal(transfers(), 0);
  step(0, key('n'));
  step(1);
  step(0.25, key('p'));
  assert.equal(shell.route, 'paused');
  step(3);
  assert.equal(transfers(), 0);
});

test('a disconnected controller and a held Y across both arrivals require a release', async () => {
  const { step, buttons, transfers, home } = trip();
  buttons([3]);
  step(0);
  step(1.1);
  buttons(null);
  step(0.3);
  buttons([3]);
  step(0);
  step(2);
  assert.equal(transfers(), 0);
  buttons([]);
  step(0);
  buttons([3]);
  step(0);
  step(1.25);
  assert.equal(transfers(), 1);
  await Promise.resolve();
  step(1.5);
  step(2);
  step(2.1);
  step(3);
  assert.equal(transfers(), 1);
  buttons([]);
  step(0);
  buttons([3]);
  step(0);
  step(1.25);
  step(1.5);
  step(2);
  assert.equal(home.active, false);
  step(0);
  step(3);
  assert.equal(transfers(), 2);
});

test('only an uninterrupted press inside the deck control can land by pointer', () => {
  for (const type of ['mouse', 'touch']) {
    const { step, transfers, shell } = trip();
    shell.touchMode = type === 'touch';
    const press = pointer('down', type, 680, 28);
    const up = pointer('up', type, 680, 28);
    step(0, press, up);
    step(2);
    step(0, press);
    step(1);
    step(
      0.25,
      type === 'touch' ? pointer('move', type, 480, 140) : { kind: 'move', x: 480, y: 140, dx: -200, dy: 112 },
    );
    step(2);
    assert.equal(transfers(), 0);
    step(0, up, press);
    step(1.25);
    assert.equal(transfers(), 1);
  }
});

test('deck look settings affect only the camera stick, including before boarding', () => {
  const { shell } = deck();
  const pad = { standard: true, buttons: [], pressed: [], axes: [0, -1, 1, 1] };
  const baseline = controls(shell, pad);
  shell.prefs = { ...shell.prefs, padSens: 0.5, invertY: true };
  const changed = controls(shell, pad);
  assert.equal(baseline.turn, 1);
  assert.equal(changed.turn, 0.5);
  assert.equal(changed.tilt, -baseline.tilt * 0.5);
  assert.equal(changed.z, baseline.z);
});

test('V, R3 and View toggle locally away from Raum without sending a crouch, fuse or glass tap', () => {
  const { home, shell, step, buttons, transfers } = trip(VIEW, { berth: 'Nacre' });
  function pad(...pressed: number[]) {
    buttons(pressed);
    step(0);
    controls(shell, padOf(pressed));
  }
  assert.equal(home.commander.third, true);
  step(0, key('V'));
  step(0, key('v', true, true), key('v', false));
  assert.equal(home.commander.third, false);
  pad(11);
  pad(11);
  pad();
  assert.equal(home.commander.third, true);
  const { camera } = deckControls(REF_SCREEN, { touch: true, padMode: false }, VIEW).strip;
  shell.touchMode = true;
  const touch = (phase: 'down' | 'up') => pointer(phase, 'touch', camera.x + 24, camera.y + 20);
  assert.deepEqual(home.deckInput(shell, REF_SCREEN, 0, [touch('down')]), []);
  step(0, touch('up'));
  assert.equal(home.commander.third, false);
  assert.deepEqual(shell.take(), {});
  assert.equal(transfers(), 0);
  pad(11, 9);
  assert.equal(shell.route, 'paused');
  step(0, key('v'));
  pad();
  pad(11);
  assert.equal(home.commander.third, false);
});

test('R3 is a deck edge even without gameplay ticks and stays consumed through a chart or transfer', () => {
  const { home, shell, buttons, step } = trip();
  buttons([11]);
  step(0);
  step(0);
  assert.equal(home.commander.third, false);
  buttons([]);
  step(0);
  buttons([11]);
  home.deckInput(shell, REF_SCREEN, 0, [], [], true);
  step(0);
  assert.equal(home.commander.third, false);
  buttons([]);
  home.leaveDeckInput();
  buttons([11]);
  step(0);
  assert.equal(home.commander.third, true);
  buttons([]);
  step(0, key('v'), { kind: 'blur' });
  assert.equal(home.commander.third, true);
});

test('a second thumb can change view on the frame walking begins, while Pause still takes priority', () => {
  const { home, shell } = trip();
  shell.touchMode = true;
  const { camera, pause } = deckControls(REF_SCREEN, { touch: true, padMode: false }, VIEW).strip;
  const stick = pointer('down', 'touch', 55, 312);
  const change = pointer('down', 'touch', camera.x + 22, camera.y + 22, 0, 2);
  assert.deepEqual(home.deckInput(shell, REF_SCREEN, 0, [stick, change]), [stick]);
  assert.equal(home.commander.third, false);
  const menu = pointer('down', 'touch', pause.x + 22, pause.y + 22, 0, 3);
  assert.deepEqual(home.deckInput(shell, REF_SCREEN, 0, [change, menu]), []);
  assert.equal(shell.route, 'paused');
  assert.equal(home.commander.third, false);
});

test('the mobile deck transfer stays inside the safe area with at least 44 CSS pixels of height', () => {
  const screen = { width: 768, height: 432, safe: [12, 24, 0, 0] as const };
  const tap = (x: number, y: number) => {
    const { home, shell } = trip({ width: 1280, height: 720, ratio: 2 });
    shell.touchMode = true;
    return home.deckInput(shell, screen, 0, [pointer('down', 'touch', x, y)]).length === 0;
  };
  assert.equal(tap(576, 11), false);
  assert.equal(tap(576, 12.5), true);
  assert.equal(tap(576, 56.5), true);
  assert.equal(tap(576, 57.5), false);
  assert.equal(tap(620, 32), false);
});

test('Iron Vow keeps secured stock in debrief and ignores Starfarer inputs and stale equipment actions', () => {
  const bank = { credits: 407, alloy: 53, plate: [0, 0, 1, 0, 0], medkit: [1, 0, 0, 0, 0] };
  const field = { credits: 0, alloy: 0, plate: [0, 0, 0, 0, 0], medkit: [0, 0, 0, 0, 0] };
  const profile = fileOf({ save: 'orbit', cleared: true, haul: { bank, field, claims: [57] } });
  const { shell, said } = shellAt('orbit', { profile });
  hear(shell, [key('I'), key('F')], VIEW);
  shell.togglePause('utility');
  assert.equal(shell.route, '');
  assert.deepEqual(shell.take(), {});
  hear(shell, [key('P')], VIEW);
  assert.equal(shell.route, 'paused');
  const message = said.at(-1);
  assert.ok(message?.kind === 'menu' && message.menu?.kind === 'paused');
  assert.equal(message.menu.haul, undefined);
  shell.choose({ kind: 'packAction', action: 'reload' });
  assert.equal(shell.route, 'paused');
  assert.deepEqual(shell.take(), { acts: ['pause'] });
  shell.debrief();
  const end = said.at(-1);
  assert.ok(end?.kind === 'menu' && end.menu?.kind === 'complete');
  assert.deepEqual(end.menu.bank, bank);
});
