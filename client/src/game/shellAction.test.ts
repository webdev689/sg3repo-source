import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edges, screenOf, REF_SCREEN } from '../mission/scene/screen.ts';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import type { InputEvent } from '../platform/input.ts';
import type { View } from '../platform/messages.ts';
import { orbitalHit, orbitalLayout } from '../mission/scene/quickOrbitals.ts';
import { pieceOf } from '../platform/ordnance.ts';
import { controls, hear, stick } from './controls.ts';
import { fileOf, key, padOf, painted, pointer, PREFS, runAt, scene, shellAt, VIEW } from './shellForTests.ts';

/** Whether `got` is `want`, each number to within float rounding. */
function near(got: readonly number[] | null, want: readonly number[], what?: string): void {
  assert.ok(got && got.length === want.length && got.every((n, i) => Math.abs(n - want[i]!) < 1e-12), what);
}

test('the keys held are the tick’s controls', () => {
  const { shell } = shellAt('search');
  hear(shell, [key('w'), key('d'), key('Shift'), key('k'), key('j'), key('ArrowLeft')], VIEW);
  assert.deepEqual(controls(shell, null), { x: 1, z: 1, turn: -1, tilt: 0, sprint: true, aim: true, fire: true });
  hear(shell, [key('w', false), { kind: 'blur' }], VIEW);
  assert.deepEqual(controls(shell, null), { x: 0, z: 0, turn: 0, tilt: 0, sprint: false, aim: false, fire: false });
});

test("the mouse turns the look the next tick takes: locked, by its motion; a drag, by the pointer's way", () => {
  const { shell, asked } = shellAt('search');
  hear(shell, [pointer('down', 'mouse', 10, 10)], VIEW);
  assert.deepEqual(asked, ['lock true'], 'a press in play asks for the lock');
  assert.equal(shell.held, true);
  hear(shell, [{ kind: 'move', x: 30, y: 0, dx: 99, dy: 99 }], VIEW);
  const drag = 0.0023;
  near(shell.look, [0.5 + 20 * drag, 10 * drag], 'unlocked, the pointer moved 20 right and 10 up');
  shell.take();
  hear(
    shell,
    [
      { kind: 'lock', held: true },
      { kind: 'move', x: 0, y: 0, dx: 100, dy: 0 },
    ],
    VIEW,
  );
  near(shell.look, [0.5 + 100 * drag, 0], 'locked, by its motion');
  hear(shell, [{ kind: 'move', x: 0, y: 0, dx: 600, dy: 20 }], VIEW);
  near(shell.look, [0.5 + 100 * drag, 0], 'a jump past 610 pixels is the browser’s, not the mouse’s');
  near(shell.take().look ?? null, [0.5 + 100 * drag, 0]);
  assert.equal(shell.look, null, 'taken once');
});

test('a stick past its dead zone, on its curve', () => {
  assert.equal(stick(0.14), 0);
  assert.equal(stick(1), 1);
  assert.equal(stick(-0.575), -stick(0.575));
  near([stick(0.575)], [0.5 ** 1.42]);
});

test('the pad: its sticks and triggers held, each button pressed once, and its keys at the title', () => {
  const { shell } = shellAt('search');
  const held = controls(shell, padOf([6, 7, 10], [0.575, -1, 1, 0]));
  assert.deepEqual(held, { x: stick(0.575), z: 1, turn: 0.52, tilt: 0, sprint: true, aim: true, fire: true });
  assert.equal(shell.padMode, true);
  assert.equal(shell.take().fire, true, 'the trigger press reaches the first step');
  controls(shell, padOf([0]));
  controls(shell, padOf([0]));
  controls(shell, padOf([12]));
  assert.deepEqual(shell.take(), { acts: ['use'] });
  assert.equal(shell.wrist.active || shell.orbitalsOpen, false, 'no support in search');
  controls(shell, padOf([9]));
  assert.equal(shell.route, 'paused', 'Start pauses');
  const title = shellAt('title');
  controls(title.shell, padOf([2]));
  controls(title.shell, padOf([3]));
  assert.deepEqual([title.shell.take(), title.shell.route], [{}, ''], 'X and Y do nothing there');
  controls(title.shell, padOf([0]));
  assert.equal(title.shell.route, 'commanders');
});

test('the movement stick preserves diagonal run speed and small heading corrections on foot', () => {
  const { shell } = shellAt('survivors');
  controls(shell, padOf([], [0.1, -0.1]));
  assert.equal(shell.padMode, false);
  const light = controls(shell, padOf([], [0.14, -0.14]));
  assert.equal(shell.padMode, true);
  near([Math.hypot(light.x, light.z)], [stick(Math.hypot(0.14, 0.14))]);
  const diagonal = Math.SQRT1_2;
  const full = controls(shell, padOf([10], [diagonal, -diagonal]));
  near([full.x, full.z], [diagonal, diagonal]);
  assert.equal(full.sprint, true);
  const correction = controls(shell, padOf([4], [0.1, -1]));
  near([correction.x / correction.z, Math.hypot(correction.x, correction.z)], [0.1, 1]);
  assert.deepEqual(shell.take().acts, ['jump']);
});

test('the trigger held through the Bulwark’s wake does not fire until it is let go', () => {
  const { shell } = shellAt('boss');
  shell.stepped(runAt('awaken'), [scene('awaken', 'vault')]);
  shell.stepped(runAt('boss'), [scene('boss', 'awaken')]);
  assert.equal(controls(shell, padOf([7])).fire, false);
  controls(shell, padOf([]));
  assert.equal(controls(shell, padOf([7])).fire, true);
});

test('a finger: the left steers, the right turns, a button presses its key, the pause button pauses', () => {
  const { shell } = shellAt('search');
  painted(shell);
  hear(shell, [pointer('down', 'touch', 80, 287, 0, 1), pointer('move', 'touch', 80 + 34, 287 - 52, 0, 1)], VIEW);
  const held = controls(shell, null);
  assert.equal(shell.touchMode, true);
  assert.equal(held.sprint, true, 'pushed up past 51 pixels, it sprints');
  near([held.x / held.z, Math.hypot(held.x, held.z)], [34 / 52, 1], 'a long drag keeps its heading');
  hear(shell, [pointer('down', 'touch', 689, 302, 0, 2)], VIEW);
  assert.equal(controls(shell, null).fire, true, 'FIRE held');
  hear(shell, [pointer('move', 'touch', 694, 302, 0, 2)], VIEW);
  near(shell.look, [0.5 + 5 * 0.0055, 0], 'and the finger on it turns');
  hear(shell, [pointer('up', 'touch', 694, 302, 0, 2)], VIEW);
  assert.equal(controls(shell, null).fire, false);
  hear(shell, [pointer('down', 'touch', 639, 353, 0, 3)], VIEW);
  assert.deepEqual(shell.take().acts, ['reload'], 'R');
  hear(shell, [pointer('down', 'touch', ...spot(touchButtons().find((b) => b[4] === 'pause')!), 0, 4)], VIEW);
  assert.equal(shell.paused, true, 'II');
});

test('touch steering keeps aimed movement independent of which finger went down first', () => {
  for (const aimFirst of [true, false]) {
    const { shell } = shellAt('breach');
    painted(shell);
    const aim = pointer('down', 'touch', 713, 231, 0, 2);
    const move = pointer('down', 'touch', 80, 287, 0, 1);
    hear(shell, aimFirst ? [aim, move] : [move, aim], VIEW);
    hear(shell, [pointer('move', 'touch', 114, 235, 0, 1)], VIEW);
    const aimed = controls(shell, null);
    assert.deepEqual([aimed.aim, aimed.x, aimed.z], [true, 1, 1]);
    hear(shell, [pointer('up', 'touch', 713, 231, 0, 2)], VIEW);
    const running = controls(shell, null);
    assert.equal(running.aim, false);
    near([running.x / running.z], [34 / 52]);
  }
});

test('a canvas with no size yet places no finger, so none turns the look by NaN', () => {
  const { shell } = shellAt('search');
  painted(shell);
  const unsized = { width: 0, height: 0, ratio: 2 };
  hear(shell, [pointer('down', 'touch', 600, 200, 0, 1), pointer('move', 'touch', 640, 180, 0, 1)], unsized);
  assert.equal(shell.touches.size, 0);
  assert.equal(shell.look, null);
  assert.deepEqual(shell.take(), {});
});

test('on every screen a finger where a control is drawn takes that control', () => {
  const shapes: View[] = [
    { width: 1280, height: 720, ratio: 1 },
    { width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] },
    { width: 2048, height: 1536, ratio: 2, safe: [24, 0, 20, 0] },
    { width: 2560, height: 1080, ratio: 1 },
  ];
  for (const view of shapes) {
    const shape = `${view.width}×${view.height}`;
    const { shell } = shellAt('search');
    const screen = screenOf(view);
    painted(shell, screen);
    const moved = edges(screen);
    // A place on the layer where the page hears it, in CSS pixels.
    const css = ([x, y]: readonly [number, number]): [number, number] => [
      (x * view.width) / view.ratio / screen.width,
      (y * view.height) / view.ratio / screen.height,
    ];
    const spotOf = (k: string) => css(spot(touchButtons().find((b) => b[4] === k)!));
    const [x, y] = spotOf('fire');
    hear(shell, [pointer('down', 'touch', x, y, 0, 2)], view);
    assert.equal(controls(shell, null).fire, true, `FIRE on ${shape}`);
    hear(shell, [pointer('down', 'touch', ...spotOf('r'), 0, 3)], view);
    assert.deepEqual(shell.take().acts, ['reload'], `R on ${shape}`);
    const stick = css([80 + moved.l, 287 + moved.b]);
    hear(shell, [pointer('down', 'touch', ...stick, 0, 1)], view);
    assert.equal(shell.touches.get(1)?.k, 'move', `the stick on ${shape}`);
    hear(shell, [pointer('down', 'touch', ...css([screen.width * 0.6, screen.height * 0.4]), 0, 5)], view);
    assert.equal(shell.touches.get(5)?.k, 'turn', `right of the middle turns on ${shape}`);
    hear(shell, [pointer('down', 'touch', ...spotOf('pause'), 0, 4)], view);
    assert.equal(shell.paused, true, `II on ${shape}`);
  }
});

test('jump and crouch act once from a key, gamepad or touch while sprint remains held', () => {
  const { shell } = shellAt('breach');
  hear(shell, [key('w'), key('Shift'), key(' '), key(' ', true, true), key('C')], VIEW);
  assert.deepEqual(shell.take().acts, ['jump', 'crouch']);
  const held = controls(shell, null);
  assert.equal(held.sprint, true);
  assert.equal(held.aim || held.fire, false);
  const buttons = padOf([4, 10, 11], [0, -1, 0, 0]);
  assert.equal(controls(shell, buttons).sprint, true);
  controls(shell, buttons);
  assert.deepEqual(shell.take().acts, ['jump', 'crouch']);
  const touch = shellAt('breach').shell;
  painted(touch);
  hear(touch, [pointer('down', 'touch', 80, 287, 0, 1), pointer('move', 'touch', 80, 220, 0, 1)], VIEW);
  for (const [i, k] of [' ', 'c', 'e'].entries()) {
    const button = touchButtons().find((b) => b[4] === k)!;
    hear(touch, [pointer('down', 'touch', ...spot(button), 0, i + 2)], VIEW);
  }
  assert.equal(controls(touch, null).sprint, true);
  assert.deepEqual(touch.take().acts, ['jump', 'crouch', 'use']);
});

test('a second trigger can fire through held sights on desktop, touch and gamepad', () => {
  const { shell } = shellAt('breach');
  painted(shell);
  for (const type of ['mouse', 'touch'] as const) {
    const aim = type === 'touch' ? 0 : 2;
    const id = type === 'touch' ? 2 : 1;
    hear(shell, [pointer('down', type, 713, 231, aim, 1)], VIEW);
    assert.equal(controls(shell, null).aim, true);
    hear(shell, [pointer('down', type, 689, 302, 0, id)], VIEW);
    const input = { ...controls(shell, null), ...shell.take() };
    assert.equal(input.aim && input.fire, true);
    hear(shell, [pointer('up', type, 689, 302, 0, id)], VIEW);
    const after = { ...controls(shell, null), ...shell.take() };
    assert.equal(after.aim && !after.fire, true);
    hear(shell, [pointer('up', type, 713, 231, aim, 1)], VIEW);
    assert.equal(controls(shell, null).aim, false);
  }
  const pressed = controls(shell, padOf([6, 7]));
  shell.take();
  const off = controls(shell, padOf([6]));
  assert.ok(pressed.aim && pressed.fire && off.aim && !off.fire);
});

test('with the issued Medpatches used up, the spares in the pack still answer the key, the pad and the slot', () => {
  const field = { credits: 2, alloy: 0, plate: [], medkit: [0, 0, 0, 0, 0] };
  const item = { kind: 'medkit', grade: 1, phase: 'idle', ms: 0 } as const;
  const left = (stock: number) => {
    const { shell } = shellAt('pad', {
      utility: { held: false, stock, item },
      profile: fileOf({ haul: { bank: field, field } }),
    });
    painted(shell);
    hear(shell, [key('f')], VIEW);
    controls(shell, padOf([14]));
    hear(shell, [pointer('down', 'touch', 195, 352), pointer('up', 'touch', 195, 352)], VIEW);
    return shell.take();
  };
  assert.deepEqual(left(2), { acts: ['utility', 'utility', 'utility'] });
  assert.deepEqual(left(0), {});
});

test('a click shorter than a worker frame is taken for just one tick and blur cancels it', () => {
  const { shell } = shellAt('breach');
  painted(shell);
  const tap = [pointer('down', 'mouse', 80, 80), pointer('up', 'mouse', 80, 80)];
  const input = () => ({ ...controls(shell, null), ...shell.take() });
  hear(shell, [pointer('down', 'mouse', 80, 80, 2), ...tap], VIEW);
  const shot = input();
  assert.ok(shot.aim && shot.fire);
  assert.equal(input().fire, false);
  hear(shell, [...tap, { kind: 'blur' }], VIEW);
  const clear = input();
  assert.ok(!clear.aim && !clear.fire);
});

test('wrist takes both mouse buttons off the weapon, mutes only on U and hands Starfarer to the pause menu', () => {
  const { shell, asked } = shellAt('breach', { context: 'deployment' });
  shell.touchMode = true; // Paint the CODEX button before the finger lands.
  painted(shell);
  const run = shell.run!,
    wrist = shell.wrist;
  hear(
    shell,
    [{ kind: 'lock', held: true }, pointer('down', 'mouse', 310, 240, 2), pointer('down', 'mouse', 310, 240), key('M')],
    VIEW,
  );
  assert.equal(wrist.raised, true);
  assert.equal(shell.prefs.volume, PREFS.volume);
  assert.ok(asked.includes('lock false'));
  assert.deepEqual(shell.take(), {});
  assert.equal(controls(shell, null).fire, false);
  assert.equal(controls(shell, null).aim, false);
  hear(shell, [key('u'), key('Enter')], VIEW);
  assert.equal(shell.prefs.volume, 0);
  assert.equal(wrist.zoom, true);
  for (let i = 0; i < 5; i++) wrist.advance(0.1, run, true, false);
  assert.equal(wrist.progress, 1);

  hear(shell, [key('i')], VIEW);
  assert.equal(shell.route, 'paused');
  assert.equal(wrist.active, false);
  assert.deepEqual(shell.take(), { acts: ['pause'] });
  shell.stepped(runAt('breach', { context: 'deployment', paused: true }), []);
  shell.choose({ kind: 'turnCommander', direction: 1 });
  assert.equal(asked.at(-1), 'actor');
  shell.choose({ kind: 'packAction', action: 'reload' });
  assert.deepEqual(shell.take(), { acts: ['pause', 'reload'] });
  assert.equal(shell.route, '');
  assert.equal(controls(shell, null).fire, false);
});
test('ordinary movement has no dodge command for keyboard, pad or touch', () => {
  const { shell } = shellAt('boss');
  painted(shell);
  hear(shell, [key('f')], VIEW);
  controls(shell, padOf([1]));
  assert.deepEqual(shell.take(), {});
  assert.equal(
    touchButtons().some((b) => b[4] === 'f'),
    false,
  );
});
test('tapping either gun or the stacked controls sends one action and leaves no held movement or firing', () => {
  const field = { credits: 0, alloy: 0, plate: [], medkit: [1, 0, 0, 0, 0] };
  for (const [x, y, command] of [
    [43, 351, 'switch'],
    [135, 406, 'reload'],
    [195, 352, 'utility'],
    [212, 399, 'frag'],
  ] as const) {
    const { shell } = shellAt('pad', {
      context: 'deployment',
      ammo: { Crimson: 20, Gatling: 72 },
      profile: fileOf({ haul: { bank: field, field } }),
    });
    painted(shell);
    hear(shell, [pointer('down', 'touch', x, y), pointer('up', 'touch', x, y)], VIEW);
    assert.deepEqual(shell.take(), { acts: [command] });
    assert.equal(shell.touches.size, 0);
    assert.equal(controls(shell, null).fire, false);
  }
});
test('selecting objectives on the glass persists on its own deck without leaking fire', () => {
  const { shell } = shellAt('breach', {
    sites: [-26, 26].map((x) => ({ x, z: -24, linked: false, progress: 0, radius: 2.8, alerted: false })),
  });
  shell.touchMode = true; // Paint the CODEX button before the finger lands.
  painted(shell);
  const run = shell.run!,
    wrist = shell.wrist;
  const touch = (x: number, y: number) =>
    hear(shell, [pointer('down', 'touch', x, y), pointer('up', 'touch', x, y)], VIEW);
  touch(710, 404);
  wrist.advance(0.1, run, true, true);
  assert.equal(wrist.progress, 1);
  touch(585, 135);
  assert.equal(wrist.tracked(run), 0);
  touch(585, 199);
  assert.equal(wrist.tracked(run), 1);
  touch(220, 132);
  assert.equal(wrist.zoom, true);

  touch(580, 313);
  assert.equal(wrist.raised, true);
  assert.equal(wrist.tracked(run), 1);
  touch(689, 49);
  wrist.advance(0.01, run, true, true);
  assert.equal(wrist.active, false);
  assert.equal(wrist.tracked(run), 1);
  assert.equal(wrist.tracked(runAt('survivors')), -1);
  assert.deepEqual(shell.take(), {});
  assert.equal(shell.touches.size, 0);
});

test('watch diamonds select the nearest visible pin before map zoom and cannot leak a shot', () => {
  const { shell } = shellAt('pad', {
    sites: [-36, 34].map((x) => ({ x, z: -114, linked: false, progress: 0, radius: 3.15, alerted: false })),
  });
  painted(shell);
  const wrist = shell.wrist,
    run = shell.run!;
  const tap = (x: number, y: number, type = 'touch') =>
    hear(shell, [pointer('down', type, x, y), pointer('up', type, x, y)], VIEW);
  shell.wristKey('m');
  wrist.advance(0.1, run, true, true);
  wrist.pins.push({ x: 113, y: 180, key: 'focusA' }, { x: 140, y: 180, key: 'focusB' });
  tap(129, 181);
  assert.equal(wrist.tracked(run), 1);
  assert.equal(wrist.zoom, false);
  tap(140, 180);
  assert.equal(wrist.tracked(run), -1);
  tap(113, 180);
  assert.equal(wrist.tracked(run), 0);
  tap(430, 43);
  assert.equal(wrist.zoom, true);
  assert.equal(wrist.pins.length, 0);
  tap(113, 180);
  assert.equal(wrist.zoom, false);
  assert.equal(wrist.tracked(run), 0);
  tap(434, 39, 'mouse');
  assert.equal(wrist.zoom, true);
  tap(434, 39, 'mouse');
  assert.equal(wrist.zoom, false);
  assert.equal(controls(shell, null).fire, false);
  assert.deepEqual(shell.take(), {});
  wrist.pins.push({ x: 113, y: 180, key: 'focusA' });
  wrist.advance(0.1, { ...run, hurt: 1 }, true, true);
  assert.equal(wrist.pins.length, 0);
});

test('touch and unlocked mouse toggle the orbital tab and call the first row without firing or locking', () => {
  const available = [false, true, true, false];
  for (const type of ['touch', 'mouse']) {
    const { shell, asked } = shellAt('pad', { support: orbitalState(available) });
    painted(shell);
    const tap = (y: number) => hear(shell, [pointer('down', type, 700, y), pointer('up', type, 700, y)], VIEW);
    tap(23);
    assert.equal(shell.orbitalsOpen, true);
    tap(23);
    assert.equal(shell.orbitalsOpen, false);
    assert.deepEqual(shell.take(), {});
    tap(23);
    tap(type === 'touch' ? 58 : 48);
    assert.equal(shell.orbitalsOpen || shell.wrist.active, false);
    assert.equal(shell.touches.size, 0);
    assert.equal(controls(shell, null).fire, false);
    assert.equal(asked.includes('lock true'), false);
    assert.deepEqual(shell.take(), { acts: ['selectSupply'] });
    shell.stepped(runAt('pad', { t: 4, ordnance: 'ready', support: orbitalState(available, 2) }), []);
    assert.deepEqual(shell.take(), { acts: ['ordnance'] });
    assert.deepEqual(shell.take(), {});
  }
});

test('the map consumes gameplay input while damage and checkpoint changes clear it', () => {
  const { shell } = shellAt('pad', {
    support: orbitalState([false, true, true, false]),
    sites: [-36, 34].map((x) => ({ x, z: -114, linked: false, progress: 0, radius: 3.15, alerted: false })),
  });
  const run = shell.run!,
    wrist = shell.wrist;
  painted(shell);
  controls(shell, padOf([8]));
  wrist.advance(0.1, run, true, true);
  controls(shell, padOf([4, 5, 14, 15]));
  controls(shell, padOf([13]));
  assert.equal(wrist.tracked(run), 1);
  controls(shell, padOf([12]));
  assert.equal(wrist.tracked(run), 0);
  assert.equal(shell.orbitalsOpen, false);
  controls(shell, padOf([0]));
  assert.equal(wrist.raised, true);
  assert.equal(wrist.zoom, true);
  assert.deepEqual(shell.take(), {});
  wrist.advance(0.1, { ...run, hurt: 1 }, true, false);
  assert.equal(wrist.active, false);
  assert.equal(wrist.zoom, false);
  assert.equal(wrist.tracked(run), -1);
  assert.equal(wrist.input('m', { ...run, hurt: 1 }), false);
  wrist.input('m', run);
  wrist.advance(0.01, { ...run, step: 'siege' }, true, true);
  assert.equal(wrist.active, false);
  assert.equal(wrist.input('m', runAt('orbit')), false);
  assert.equal(wrist.input('m', runAt('breach', { action: 'frag' })), false);
});

function orbitalState(available: boolean[], selected: 0 | 1 | 2 | 3 | 4 = 0) {
  return {
    available,
    selected,
    cooldown: [0, 0, 0, 0],
    strikes: 2,
    flight: null,
    crate: null,
    impact: null,
    target: null,
  };
}

test('Q and D-pad up use the equipped row order, with one selection and one later throw per hold', () => {
  for (const [step, index, slot, command] of [
    ['throw', 1, 1, 'selectGatling'],
    ['pad', 1, 2, 'selectSupply'],
    ['siege', 2, 3, 'selectStrike'],
    ['pad', 3, 4, 'selectBoost'],
    ['breach', 1, 4, 'selectBoost'],
  ] as const) {
    for (const pad of [false, true]) {
      const available = [1, 2, 3, 4].map((i) => i === slot);
      const { shell } = shellAt(step, { support: orbitalState(available) });
      if (!pad) shell.prefs = { ...shell.prefs, ordnanceMode: 'hold' };
      const hold = () => controls(shell, padOf([12, index - 1, 7], [1, -1, 1, 0]));
      if (pad) controls(shell, padOf([12]));
      else hear(shell, [key('Q'), key('w'), key('ArrowRight')], VIEW);
      assert.equal(shell.orbitalsOpen, true);
      assert.equal(shell.wrist.active, false);
      if (!pad) hear(shell, [key(String(index)), key(String(index), true, true), key('j'), key('2')], VIEW);
      const input = pad ? hold() : controls(shell, null);
      assert.deepEqual([input.z, input.turn, input.fire], [1, 1, false]);
      assert.equal(shell.orbitalsOpen, false);
      assert.deepEqual(shell.take(), { acts: [command] });
      assert.deepEqual(shell.take(), {}, 'not on the selection tick');
      const armed = { ordnance: 'ready', support: orbitalState(available, slot) } as const;
      shell.stepped(runAt(step, armed), []);
      assert.deepEqual(shell.take(), {}, 'the mission clock must advance');
      shell.stepped(runAt(step, { ...armed, t: 3 + 1 / 60 }), []);
      assert.deepEqual(shell.take(), { acts: ['ordnance'] });
      if (pad) {
        hold();
        controls(shell, padOf([12, 3, 7]));
        assert.equal(controls(shell, padOf([7])).fire, false);
      } else hear(shell, [key('1'), key('2'), key('q', false)], VIEW);
      assert.deepEqual(shell.take(), {}, 'a held modifier cannot cast again or change weapons');
    }
  }
});

test('Conquest supports all eight payloads on pad, keyboard and touch without throwing a grenade', () => {
  const slots = [1, 2, 5, 4, 19, 12, 6, 9];
  const brought = slots.map((slot) => ({ slot, id: pieceOf(slot)!.id, ready: true, wait: 0 }));
  const support = orbitalState([true, true, true, true]);
  const bounds = edges(REF_SCREEN);
  const { right, top, height, stride } = orbitalLayout(bounds, true, slots);
  const run = runAt('operation', { support, brought });
  const hit = (y: number) => orbitalHit(run, bounds, right - 40, top + height + y, true, true);
  assert.equal(hit(4 * stride + 7), 0);
  for (const [i, { slot, id }] of brought.entries()) {
    assert.equal(hit(i * stride + stride / 2 + (i >= 4 ? 15 : 0)), slot);
    for (const pad of [true, false]) {
      const { shell } = shellAt('operation', { support, brought });
      const n = String(i + 1);
      if (pad) controls(shell, padOf(i >= 4 ? [12, 5, i % 4] : [12, i]));
      else hear(shell, [key('Q'), key(n)], VIEW);
      assert.deepEqual(shell.take(), { acts: [{ call: id }] });
      shell.stepped(
        runAt('operation', { t: 4, ordnance: 'ready', support: { ...support, selected: slot }, brought }),
        [],
      );
      if (pad) controls(shell, padOf([12, i % 4]));
      assert.deepEqual(shell.take(), {});
      if (pad) controls(shell, padOf([12]));
      else hear(shell, [key(n, false)], VIEW);
      assert.deepEqual(shell.take(), { acts: ['ordnance'] });
      assert.deepEqual(shell.take(), {});
    }
  }
});

test('the open list of eight calls hides the touch buttons it covers, and gives them back as it shuts', () => {
  const slots = [1, 2, 5, 4, 19, 12, 6, 9];
  const brought = slots.map((slot) => ({ slot, id: pieceOf(slot)!.id, ready: true, wait: 0 }));
  const support = orbitalState([true, true, true, true]);
  for (const screen of [REF_SCREEN, screenOf({ width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] })]) {
    const { shell } = shellAt('operation', { support, brought });
    shell.touchMode = true;
    painted(shell, screen);
    const names = (open: boolean) => touchButtons(open).map(([name]) => name);
    assert.ok(names(false).includes('FIRE') && names(false).includes('JUMP'));
    for (const button of touchButtons(true))
      assert.equal(orbitalHit(shell.run!, edges(screen), ...spot(button), true, true), null, button[0]);
    assert.ok(names(true).includes('II') && !names(true).includes('FIRE') && !names(true).includes('JUMP'));
    // Four calls or fewer end above the buttons, which all stay.
    painted(shellAt('operation', { support, brought: brought.slice(0, 4) }).shell, screen);
    assert.deepEqual(names(true), names(false));
  }
});

test('disconnect while aiming after releasing D-pad up puts the beacon away instead of throwing on reconnect', () => {
  const support = orbitalState([false, true, false, false]);
  const brought = [{ slot: 2, id: 'supply', ready: true, wait: 0 }];
  const { shell } = shellAt('operation', { support, brought });
  controls(shell, padOf([12, 0]));
  assert.deepEqual(shell.take(), { acts: [{ call: 'supply' }] });
  shell.stepped(runAt('operation', { t: 4, ordnance: 'ready', support: { ...support, selected: 2 }, brought }), []);
  controls(shell, padOf([0]));
  assert.deepEqual(shell.take(), {});
  controls(shell, null);
  assert.deepEqual(shell.take(), { acts: ['cancelOrbital'] });
  controls(shell, padOf());
  assert.deepEqual(shell.take(), {});
});

test('a shifted number still chooses the row while sprinting, and Escape can cancel before the cast', () => {
  const support = orbitalState([false, true, true, true]);
  const { shell } = shellAt('pad', { support });
  const shifted: InputEvent = { kind: 'key', key: '@', code: 'Digit2', down: true, repeat: false };
  hear(shell, [key('w'), key('Shift'), key('Q'), shifted, key('Q', false)], VIEW);
  assert.equal(controls(shell, null).sprint, true);
  assert.deepEqual(shell.take(), { acts: ['selectStrike'] });
  shell.stepped(runAt('pad', { t: 4, ordnance: 'ready', support: { ...support, selected: 3 } }), []);
  hear(shell, [key('Escape')], VIEW);
  assert.deepEqual(shell.take(), {});
  assert.equal(shell.paused || shell.orbitalsOpen, false);
});

test('only a ready, matching, available selection on the same live stage can complete a call', () => {
  const available = [false, true, true, true];
  const armed = { ordnance: 'ready', t: 4, support: orbitalState(available, 3) } as const;
  for (const invalid of [
    runAt('pad', { ...armed, support: orbitalState(available, 2) }),
    runAt('pad', { ...armed, support: orbitalState([false, true, false, false], 3) }),
    runAt('pad', { ...armed, ordnance: 'locked' }),
    runAt('pad', { ...armed, dead: true }),
    runAt('pad', { ...armed, paused: true }),
    runAt('siege', armed),
  ]) {
    const { shell } = shellAt('pad', { support: orbitalState(available) });
    hear(shell, [key('q'), key('2'), key('q', false)], VIEW);
    assert.deepEqual(shell.take(), { acts: ['selectStrike'] });
    shell.stepped(invalid, []);
    assert.deepEqual(shell.take(), {});
    shell.stepped(runAt('pad', armed), []);
    assert.deepEqual(shell.take(), {}, 'an unsuccessful call never fires later');
  }
});

test('a tap opens Orbitals until a second tap, cancel or an interruption, without firing', () => {
  const support = orbitalState([false, true, true, false]);
  for (const cancel of [
    key('q'),
    key('Escape'),
    pointer('down', 'mouse', 200, 100, 2),
    { kind: 'blur' },
    { kind: 'lock', held: false },
    key('Meta', false),
  ] as const) {
    const { shell } = shellAt('pad', { support });
    hear(shell, [key('q'), key('q', true, true), key('q', false), key('w'), key('j')], VIEW);
    assert.deepEqual(shell.take(), { orbitals: true });
    const input = controls(shell, null);
    assert.deepEqual([input.z, input.fire], [1, false]);
    hear(shell, [cancel], VIEW);
    assert.equal(shell.quick.active || shell.paused, false);
    assert.deepEqual(shell.take(), {});
    hear(shell, [key('q', false), key('1')], VIEW);
    assert.deepEqual(shell.take(), { acts: ['primary'] });
  }
});

test('Q closes a list that the Orbitals tab opened, and puts away a beacon chosen from it', () => {
  const support = orbitalState([false, true, false, false]);
  const brought = [{ slot: 2, id: 'supply', ready: true, wait: 0 }];
  const { shell } = shellAt('operation', { support, brought });
  painted(shell);
  const tab = [pointer('down', 'mouse', 700, 23), pointer('up', 'mouse', 700, 23)];
  hear(shell, tab, VIEW);
  assert.equal(shell.orbitalsOpen, true);
  hear(shell, [key('q'), key('q', false)], VIEW);
  assert.equal(shell.quick.active, false);
  assert.deepEqual(shell.take(), {});
  hear(shell, [...tab, key('1')], VIEW);
  assert.deepEqual(shell.take(), { acts: [{ call: 'supply' }] });
  shell.stepped(runAt('operation', { t: 4, ordnance: 'ready', support: { ...support, selected: 2 }, brought }), []);
  assert.deepEqual(shell.take(), {});
  hear(shell, [key('q'), key('q', false)], VIEW);
  assert.deepEqual(shell.take(), { acts: ['cancelOrbital'] });
  assert.equal(shell.quick.active, false);
});

test('a toggled field list hands aim to the number alone, even after an invalid row', () => {
  const support = orbitalState([false, true, false, false]);
  const brought = [{ slot: 2, id: 'supply', ready: true, wait: 0 }];
  for (const cancel of [false, true]) {
    const { shell } = shellAt('operation', { support, brought });
    hear(shell, [key('q'), key('q', false), key('2'), key('2', false)], VIEW);
    assert.deepEqual(shell.take(), { orbitals: true });
    hear(shell, [key('1')], VIEW);
    assert.deepEqual(shell.take(), { acts: [{ call: 'supply' }] });
    shell.stepped(runAt('operation', { t: 4, ordnance: 'ready', support: { ...support, selected: 2 }, brought }), []);
    assert.deepEqual(shell.take(), {});
    if (cancel) hear(shell, [key('q'), key('q', false)], VIEW);
    hear(shell, [key('1', false)], VIEW);
    assert.deepEqual(shell.take(), { acts: [cancel ? 'cancelOrbital' : 'ordnance'] });
    assert.equal(shell.quick.active, false);
    assert.deepEqual(shell.take(), {});
  }
});

test('releasing the toggle cannot throw a previous field selection', () => {
  const support = orbitalState([false, true, false, false], 2);
  const brought = [{ slot: 2, id: 'supply', ready: true, wait: 0 }];
  const { shell } = shellAt('operation', { support, brought, ordnance: 'ready' });
  hear(shell, [key('q'), key('q', false)], VIEW);
  assert.deepEqual(shell.take(), { orbitals: true });
  hear(shell, [key('q'), key('q', false)], VIEW);
  assert.deepEqual(shell.take(), {});
});

test('in Hold mode, releasing Q, cancelling, changing stage or losing focus clears the quick selector without weapon input', () => {
  const support = orbitalState([false, true, false, true]);
  for (const cancel of [key('q', false), key('Escape'), { kind: 'blur' }, { kind: 'lock', held: false }] as const) {
    const { shell } = shellAt('pad', { support });
    shell.prefs = { ...shell.prefs, ordnanceMode: 'hold' };
    hear(shell, [key('q'), key('2'), key('4'), key('r'), { kind: 'wheel', dx: 0, dy: 1 }], VIEW);
    assert.equal(shell.orbitalsOpen, true, 'unavailable and absent slots leave the selector up');
    hear(shell, [cancel], VIEW);
    assert.equal(shell.orbitalsOpen || shell.paused || shell.wrist.active, false);
    assert.deepEqual(shell.take(), {});
    hear(shell, [key('q'), key('1'), { kind: 'blur' }], VIEW);
    assert.deepEqual(shell.take(), {});
    hear(shell, [key('q')], VIEW);
    shell.stepped(runAt('siege', { support }), []);
    assert.equal(shell.orbitalsOpen, false);
  }
});

test('out-of-range orbital chords do not fall through to a gun or interaction', () => {
  const { shell } = shellAt('search');
  hear(shell, [key('q'), key('1'), key('2'), key('q', false)], VIEW);
  controls(shell, padOf([12, 0, 2, 3]));
  assert.equal(shell.orbitalsOpen, false);
  assert.deepEqual(shell.take(), {});
  hear(shell, [key('1')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['primary'] });
});

test('a watch cannot select, arm or cast support through old keys, old hit regions or the quick-call chord', () => {
  const available = [false, true, true, true];
  for (const selected of [0, 3] as const) {
    const { shell } = shellAt('pad', {
      support: orbitalState(available, selected),
      ordnance: selected ? 'ready' : 'locked',
    });
    const run = shell.run!,
      wrist = shell.wrist;
    painted(shell);
    hear(shell, [key('o')], VIEW);
    assert.equal(wrist.active || shell.orbitalsOpen, false);
    hear(shell, [key('m')], VIEW);
    wrist.advance(0.1, run, true, true);
    hear(shell, [key('o'), key('ArrowRight'), key('q'), key('2'), key('q', false)], VIEW);
    for (const [x, y] of [
      [625, 221],
      [580, 300],
    ] as const)
      hear(shell, [pointer('down', 'touch', x, y), pointer('up', 'touch', x, y)], VIEW);
    assert.equal(wrist.raised, true);
    assert.equal(shell.quick.active, false);
    hear(shell, [key('Enter')], VIEW);
    assert.equal(wrist.zoom, true);
    hear(shell, [key('Escape')], VIEW);
    wrist.advance(0.1, run, true, true);
    assert.equal(wrist.active, false);
    assert.equal(controls(shell, null).fire, false);
    assert.deepEqual(shell.take(), {});
  }
});

test('a ready support selection can still be cast on release outside the map', () => {
  for (const usePad of [false, true]) {
    const { shell } = shellAt('siege', { ordnance: 'ready', support: orbitalState([false, true, true, false], 2) });
    painted(shell);
    if (usePad) {
      controls(shell, padOf([12]));
      controls(shell, padOf([12]));
    } else hear(shell, [key('q'), key('q', true, true)], VIEW);
    assert.deepEqual(shell.take(), { orbitals: true }, 'even a preset occupies the hand while browsing');
    if (usePad) controls(shell, padOf());
    else hear(shell, [key('q', false)], VIEW);
    assert.deepEqual(shell.take(), { acts: ['ordnance'] });
    assert.equal(shell.wrist.active, false);
  }
});

test('touch quick calls select the boost pack in the only relay row or the third surface row', () => {
  for (const step of ['breach', 'pad'] as const) {
    const available = [false, step === 'pad', step === 'pad', true];
    const { shell } = shellAt(step, { support: orbitalState(available) });
    painted(shell);
    const tap = (y: number) => hear(shell, [pointer('down', 'touch', 700, y), pointer('up', 'touch', 700, y)], VIEW);
    tap(23);
    tap(step === 'pad' ? 122 : 58);
    assert.equal(shell.wrist.active || shell.orbitalsOpen, false);
    assert.deepEqual(shell.take(), { acts: ['selectBoost'] });
    shell.stepped(runAt(step, { t: 4, ordnance: 'ready', support: orbitalState(available, 4) }), []);
    assert.deepEqual(shell.take(), { acts: ['ordnance'] });
    assert.deepEqual(shell.take(), {});
  }
});

test('aim and look settings affect the camera, never movement or the accelerated field fire action', () => {
  const { shell } = shellAt('search', { aim: 1 });
  shell.heardPrefs({ ...PREFS, invertY: true, adsSens: 0.5, padSens: 1.25, sens: 1.5 });
  hear(
    shell,
    [
      { kind: 'lock', held: true },
      { kind: 'move', x: 0, y: 0, dx: 10, dy: 15 },
    ],
    VIEW,
  );
  const gain = 0.0023 * 1.5 * 0.58 * 0.5;
  near(shell.look, [0.5 + gain * 10, gain * 15]);
  shell.take();
  const pad = controls(shell, padOf([6], [1, -1, 1, 1]));
  assert.deepEqual([pad.x, pad.z, pad.aim], [1, 1, true]);
  near([pad.turn, pad.tilt], [0.325, 0.325]);
  painted(shell);
  hear(shell, [pointer('down', 'touch', 470, 180, 0, 3), pointer('move', 'touch', 480, 185, 0, 3)], VIEW);
  const touch = 0.0055 * 1.5 * 0.6 * 0.5;
  near(shell.look, [0.5 + touch * 10, touch * 5]);
});

test('the mute shortcut preserves custom master and the individual buses on the actual shell', () => {
  const { shell, score, clear } = shellAt('search');
  clear();
  const channels = { speech: 0.25, effects: 0, music: 0.7, ambience: 1 };
  shell.heardPrefs({ ...PREFS, ...channels, volume: 0.34 });
  shell.action('u');
  shell.action('u');
  assert.deepEqual(
    score,
    [0.34, 0, 0.34].map((level) => ({ kind: 'volume', level, ...channels })),
  );
  assert.equal(shell.prefs.volume, 0.34);
  assert.deepEqual(shell.take(), {});
});
