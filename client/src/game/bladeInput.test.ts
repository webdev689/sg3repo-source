import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MISSION_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { fieldStrip, stripTarget } from '../mission/scene/gear.ts';
import { edges, REF_SCREEN, screenOf } from '../mission/scene/screen.ts';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import type { View } from '../platform/messages.ts';
import { missionFrom } from '../rules/mission.ts';
import { controls, hear } from './controls.ts';
import { fileOf, key, padOf, painted, pointer, runAt, shellAt, VIEW } from './shellForTests.ts';

const blade = {
  drawn: true,
  action: 'idle',
  p: 0,
  linkIn: false,
  linkOut: false,
  connected: false,
  ready: true,
} as const;
const edge = edges(REF_SCREEN);

test('the lower-right strip switches from quick/draw to blade bindings and back', () => {
  const run = runAt('breach', { context: 'deployment' });
  const bindings = (drawn: boolean, pad = false) =>
    fieldStrip(drawn ? { ...run, blade } : run, run.profile, edge, pad ? 'pad' : 'keys').cells.map((cell) => [
      cell.key,
      cell.label,
    ]);
  assert.deepEqual(bindings(false), [
    ['B', 'QUICK CUT'],
    ['Z', 'DRAW BLADE'],
    ['M', 'CODEX'],
    ['I', 'STARFARER'],
  ]);
  assert.deepEqual(bindings(true), [
    ['B', 'STRIKE'],
    ['Z', 'SHEATHE'],
    ['M', 'CODEX'],
    ['I', 'STARFARER'],
  ]);
  assert.deepEqual(bindings(false, true).slice(0, 2), [
    ['B', 'QUICK CUT'],
    ['HOLD B', 'DRAW BLADE'],
  ]);
  assert.deepEqual(bindings(true, true).slice(0, 2), [
    ['B', 'STRIKE'],
    ['HOLD B', 'SHEATHE'],
  ]);
  assert.deepEqual(
    fieldStrip(run, run.profile, edge, 'keys', true).cells.map((cell) => cell.key),
    ['M', 'I'],
  );
});

test('B is the one melee attack: single presses, view and utility left alone, no other attack key', () => {
  const { shell } = shellAt('breach');
  hear(shell, [key('B'), key('B', true, true), key('z'), key('l'), key('n'), key('v'), key('f')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['quick', 'blade'] });
  shell.run = runAt('breach', { blade });
  hear(shell, [key('b'), key('l'), key('n'), key('z')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['quick', 'blade'] });
  hear(shell, [key('j')], VIEW);
  assert.equal(controls(shell, null).fire, true);
  assert.deepEqual(shell.take(), { fire: true });
  hear(shell, [key('j', false), key('k'), key('k', false)], VIEW);
  assert.equal(controls(shell, null).aim, false);
  assert.deepEqual(shell.take(), {}, 'aiming is no attack of its own');
  hear(shell, [pointer('down', 'mouse', 400, 100, 2), pointer('up', 'mouse', 400, 100, 2)], VIEW);
  assert.deepEqual(shell.take(), {});
});

test('unarmed players, reloads, climbing, menus and rescue never dispatch blade moves', () => {
  const run = runAt('breach');
  const motion = {
    kind: 'climb',
    tick: 1,
    height: 2,
    low: false,
    crouch: 0,
    ledge: 0,
    impact: 0,
    armed: false,
    charge: 0,
  } as const;
  const lit = fieldStrip(run, run.profile, edge, 'keys');
  for (const [state, stays] of [
    [runAt('breach', { gun: null }), false],
    [runAt('breach', { action: 'reload' }), true],
    [runAt('breach', { action: 'equip' }), true],
    [runAt('breach', { action: 'throw' }), true],
    [runAt('breach', { p: { ...run.p, motion } }), true],
    [runAt('search', { rescue: { phase: 'revive', age: 1, progress: 0 } as NonNullable<typeof run.rescue> }), false],
    [runAt('orbit'), false],
    [runAt('breach', { blade: { ...blade, action: 'sheathe' } }), true],
  ] as const) {
    const { shell } = shellAt(state.step, state);
    const strip = fieldStrip(state, state.profile, edge, 'keys');
    const keys = strip.cells.filter((cell) => cell.target === 'b' || cell.target === 'z');
    // A press that must wait dims its key in place. Only a soldier with no blade to draw loses it.
    assert.equal(keys.length, stays ? 2 : 0, state.action);
    for (const cell of keys) assert.notEqual(cell.tint, lit.cells[0]!.tint);
    if (stays && !state.blade) assert.deepEqual([strip.x, strip.width], [lit.x, lit.width], state.action);
    hear(shell, [key('b'), key('z'), key('n'), key('l')], VIEW);
    assert.equal(shell.take().acts, undefined);
  }
  const { shell } = shellAt('breach');
  shell.route = 'paused';
  hear(shell, [key('b'), key('z')], VIEW);
  assert.deepEqual(shell.take(), {});
});

test('controller B resolves once, on early release or after a hold. Cancellation cannot enqueue a delayed strike', () => {
  const { shell } = shellAt('breach');
  controls(shell, padOf([1]));
  assert.deepEqual(shell.take(), {});
  controls(shell, padOf());
  assert.deepEqual(shell.take(), { acts: ['quick'] });
  controls(shell, padOf([1]));
  shell.run = runAt('breach', { t: 3.3 });
  controls(shell, padOf([1]));
  assert.deepEqual(shell.take(), { acts: ['blade'] });
  shell.run = runAt('breach', { t: 4, blade });
  controls(shell, padOf([1]));
  controls(shell, padOf());
  assert.deepEqual(shell.take(), {});
  controls(shell, padOf([1]));
  controls(shell, null);
  controls(shell, padOf());
  controls(shell, padOf([1]));
  controls(shell, padOf([12, 1]));
  controls(shell, padOf());
  assert.deepEqual(shell.take(), {});
  const held = controls(shell, padOf([6, 7], [0, 0, 1, 0]));
  assert.deepEqual([held.fire, held.aim, held.turn], [true, true, 1], 'blade strikes never slow the stick like ADS');
  assert.deepEqual(shell.take(), { fire: true });
});

test('a boost pack takes nothing from the blade: the same keys, and Z or a held B draws it', () => {
  const profile = fileOf({ boostPack: true });
  const { shell } = shellAt('breach', { profile });
  assert.deepEqual(
    fieldStrip(shell.run!, profile, edge, 'pad').cells.map((cell) => cell.key),
    ['B', 'HOLD B', 'VIEW', 'START'],
  );
  hear(shell, [key('z')], VIEW);
  assert.deepEqual(shell.take(), { acts: ['blade'] });
  controls(shell, padOf([1]));
  shell.run = { ...shell.run!, t: shell.run!.t + 0.3 };
  controls(shell, padOf([1]));
  assert.deepEqual(shell.take(), { acts: ['blade'] });
});

test('touch hits match the painted strip and strike buttons on phone, tablet and wide displays', () => {
  const commands: Record<string, string> = { z: 'blade', b: 'quick' };
  const views: View[] = [
    VIEW,
    { width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] },
    { width: 2048, height: 1536, ratio: 2, safe: [24, 20, 20, 20] },
    { width: 2560, height: 1080, ratio: 1 },
  ];
  for (const view of views) {
    const screen = screenOf(view),
      safe = edges(screen);
    const css = ([x, y]: readonly [number, number]): [number, number] => [
      (x * view.width) / view.ratio / screen.width,
      (y * view.height) / view.ratio / screen.height,
    ];
    for (const drawn of [false, true]) {
      const { shell } = shellAt('breach', drawn ? { blade } : {});
      const run = shell.run!;
      for (const mode of ['keys', 'pad', 'touch'] as const) {
        shell.padMode = mode === 'pad';
        shell.touchMode = mode === 'touch';
        painted(shell, screen);
        const strip = fieldStrip(run, run.profile, safe, mode);
        assert.ok(strip.x >= 233 + safe.l);
        assert.ok(Math.abs(strip.x + strip.width * strip.scale - (755 + safe.r)) <= 0.5);
        assert.equal(strip.y + strip.height, 419 + safe.b);
        let left = 3;
        for (const cell of strip.cells) {
          const x = strip.x + (left + cell.width / 2) * strip.scale,
            y = strip.y + 12;
          assert.equal(stripTarget(strip, x, y), cell.target);
          left += cell.width;
          if (!cell.target || !commands[cell.target]) continue;
          hear(shell, [pointer('down', 'touch', ...css([x, y]))], view);
          assert.deepEqual(shell.take(), { acts: [commands[cell.target]] });
        }
      }
      if (drawn) {
        const buttons = touchButtons();
        const pos = css(spot(buttons.find((b) => b[0] === 'STRIKE')!));
        hear(shell, [pointer('down', 'touch', ...pos), pointer('up', 'touch', ...pos)], view);
        assert.deepEqual(shell.take(), { fire: true });
        assert.ok(!buttons.some((b) => b[4] === 'r' || b[4] === 'aim'));
      }
    }
  }
});

test('drawn blade reserves gun, frag and orbital actions while keeping movement', () => {
  const { shell } = shellAt('pad', {
    blade,
    ammo: { Crimson: 20, Gatling: 41 },
    support: {
      available: [false, true, true, true],
      selected: 2,
      cooldown: [0, 0, 0, 0],
      strikes: 1,
      flight: null,
      crate: null,
      impact: null,
      target: null,
    },
  });
  painted(shell);
  assert.ok(!touchButtons().some((b) => ['x', 'g', 'q', 'r'].includes(b[4])));
  hear(
    shell,
    [key('q'), key('r'), key('g'), key('x'), key('1'), { kind: 'wheel', dx: 0, dy: 42 }, key(' '), key('c')],
    VIEW,
  );
  assert.equal(shell.orbitalsOpen, false);
  assert.deepEqual(shell.take(), { acts: ['jump', 'crouch'] });
  controls(shell, padOf([5, 2, 3]));
  assert.deepEqual(shell.take(), {});
});

test('the attack key advertises lunge and plunge on the same movement states that the room uses', () => {
  const run = runAt('pad', { blade, sprint: true });
  const motion = { tick: 1, height: 0, low: false, crouch: 0, ledge: 0, impact: 0, armed: false, charge: 0 };
  for (const [kind, label] of [
    ['ground', 'LUNGE'],
    ['jump', 'PLUNGE'],
    ['fall', 'PLUNGE'],
    ['slide', 'STRIKE'],
  ] as const) {
    const player = { ...run.p, motion: { ...motion, kind } };
    const strip = fieldStrip({ ...run, p: player }, run.profile, edge, 'pad');
    assert.equal(strip.cells[0]?.label, label);
  }
});

test('the displayed shortcuts reach the live mission and return to the same loaded gun', () => {
  const mission = missionFrom(MISSION_WASM);
  mission.make(
    { version: 3, alias: 'Mercer', planet: 'Raum', starter: 'Dorset', save: 'pad' },
    { steady: false, assist: false, story: false },
    1847,
  );
  mission.tick({ acts: ['begin'] });
  for (let i = 0; i < 300 && mission.state()?.step !== 'pad'; i++) mission.tick();
  const start = mission.state()!;
  assert.equal(start.step, 'pad');
  mission.events();
  const { shell } = shellAt('pad', start, false);
  function tick() {
    mission.tick({ ...controls(shell, null), ...shell.take() });
    const run = mission.state()!;
    shell.stepped(run, mission.events());
    return run;
  }
  // Pressed again as each strike ends, the one attack chains on to the heavy.
  for (const [button, action] of [
    ['B', 'quick'],
    ['Z', 'draw'],
    ['B', 'light1'],
    ['B', 'light2'],
    ['B', 'light3'],
    ['B', 'heavy'],
    ['Z', 'sheathe'],
  ] as const) {
    const run = shell.run!;
    assert.ok(fieldStrip(run, run.profile, edge, 'keys').cells.some((cell) => cell.key === button));
    hear(shell, [key(button), key(button, false)], VIEW);
    let state = tick();
    assert.equal(state.blade?.action, action);
    for (let i = 0; i < 90 && state.blade && state.blade.action !== 'idle'; i++) state = tick();
    assert.equal(state.gun, start.gun);
    assert.deepEqual(state.ammo, start.ammo);
  }
  assert.equal(shell.run?.blade, undefined);
});
