import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MISSION_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import type { Camera } from '../mission/render/g.ts';
import type { Run } from '../mission/run.ts';
import { outsideView, setFrame, type Frame } from '../mission/scene/frame.ts';
import { missionView } from '../mission/scene/perspective.ts';
import { rescueCamera } from '../mission/scene/rescueCamera.ts';
import { REF_SCREEN } from '../mission/scene/screen.ts';
import { angle } from '../mission/scene/shared.ts';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import type { InputEvent, Pad } from '../platform/input.ts';
import { missionFrom } from '../rules/mission.ts';
import { controls, hear } from './controls.ts';
import { Shell } from './shell.ts';
import { noCommanders } from './shellForTests.ts';

const view = { width: 768, height: 432, ratio: 1 };
const key = (down: boolean, repeat = false): InputEvent => ({ kind: 'key', key: 'E', code: 'KeyE', down, repeat });
const pad = (held: boolean): Pad => ({ standard: true, pressed: [held], buttons: [Number(held)], axes: [] });

function start() {
  const mission = missionFrom(MISSION_WASM);
  const options = { assist: true, steady: false, story: false };
  mission.make({ version: 3, alias: 'Kestrel', save: 'search', starter: 'Crimson' }, options, 1847);
  mission.tick({ acts: ['begin'] });
  for (let i = 0; i < 180 && mission.state()?.step === 'crossing'; i++) mission.tick();
  const walk = (ticks: number, x = 0, z = 0) => {
    for (let i = 0; i < ticks; i++) mission.tick({ x, z });
    shell.stepped(mission.state()!, mission.events());
  };
  const gun = { name: 'Claret', icon: 5, mag: 24, feed: 'Fused rounds' };
  const shell = new Shell(
    {
      menus() {},
      score() {},
      lock() {},
      film() {},
      portrait() {},
      pauseActor() {},
      commanders: noCommanders,
      account: null,
      rejoin() {},
      settled: () => true,
      arms() {},
    },
    { ...options, volume: 0.78, sens: 1, saver: false },
    {
      guns: { Crimson: gun, Jovian: gun, Dorset: gun, Saturnian: gun, Gatling: gun, Flamethrower: gun, Lobber: gun },
      options: { outfit: [] },
    },
  );
  shell.made(mission.state()!, []);
  shell.initialized = true;
  const send = (...events: InputEvent[]) => hear(shell, events, view);
  const tick = (controller: Pad | null = null) => {
    const input = { ...controls(shell, controller), ...shell.take() };
    mission.tick(input);
    shell.stepped(mission.state()!, mission.events());
    return input;
  };
  return { shell, send, tick, walk, phase: () => shell.run?.rescue?.phase };
}

/** Walk to Hale, pick him up and carry him to the shelter using the actual mission. */
function bay() {
  const { shell, send, tick, walk, phase } = start();
  walk(35, 0, 1);
  send(key(true), key(false));
  assert.deepEqual(tick().acts, ['use']);
  walk(125);
  walk(130, -1, -1);
  send(key(true));
  assert.deepEqual(tick().acts, ['use']);
  walk(329);
  assert.equal(shell.run?.rescue?.phase, 'aid');
  assert.ok(!tick().interact, 'holding Use through the blast cannot begin a revive');
  send(key(false));
  setFrame({
    run: shell.run,
    profile: shell.profile,
    touches: shell.touches,
    frozen: false,
    screen: REF_SCREEN,
  } as unknown as Frame);
  return { shell, send, tick, phase };
}

const cameraKey = { kind: 'key', key: 'V', code: 'KeyV', down: true, repeat: false } as const;
const downPad = (held: boolean): Pad => {
  const pressed = Array.from({ length: 16 }, (_value, index) => index === 13 && held);
  return { standard: true, pressed, buttons: pressed.map(Number), axes: [] };
};

test('V strikes in the field by default and never changes the camera on foot', () => {
  const { shell, send } = start();
  const field = { ...shell.run!, step: 'breach' as const, rescue: null, gun: 'Crimson' as const };
  for (const run of [shell.run!, field, { ...field, step: 'orbit' as const, gun: null }]) {
    shell.run = run;
    for (const keyPreset of ['standard', 'close', 'classic'] as const) {
      shell.prefs = { ...shell.prefs, keyPreset };
      send(cameraKey, { ...cameraKey, down: false });
      assert.deepEqual(shell.take(), run === field && keyPreset === 'standard' ? { acts: ['quick'] } : {});
      assert.equal(shell.vehicleThirdPerson, false);
      assert.equal(shell.route, '');
    }
    controls(shell, downPad(true));
    controls(shell, downPad(false));
    assert.deepEqual(shell.take(), {});
    assert.equal(shell.vehicleThirdPerson, false);
    assert.equal(shell.route, '');
  }
});

test('the whole carry is seen from outside, and the lens never jumps from the lift to the blast', () => {
  const { shell, send, tick, walk, phase } = start();
  const world = {};
  let last: Camera | undefined;
  let outside = 0;
  function look() {
    const run = shell.run!;
    const frame = { run, prefs: { steady: false }, profile: {}, g: world, screen: REF_SCREEN } as unknown as Frame;
    setFrame(frame);
    const lens = missionView(rescueCamera(run as unknown as Run, false) ?? run.p, frame);
    const moved = last ? Math.hypot(lens.x - last.x, lens.y - last.y, lens.z - last.z) : 0;
    const turned = last ? Math.abs(angle(lens.yaw - last.yaw)) : 0;
    assert.ok(moved < 0.5 && turned < 0.2, `${phase()} at ${run.rescue?.age} moved ${moved}, turned ${turned}`);
    last = { ...lens };
    outside = outsideView ? outside + 1 : 0;
  }
  const play = (ticks: number, x = 0, z = 0) => {
    for (let i = 0; i < ticks; i++) {
      walk(1, x, z);
      look();
    }
  };
  const use = () => {
    send(key(true), key(false));
    tick();
    look();
  };
  play(35, 0, 1);
  assert.deepEqual([phase(), outsideView], ['find', false]);
  use();
  play(24);
  assert.deepEqual([phase(), outsideView], ['lift', true]);
  outside = 0;
  play(101);
  play(130, -1, -1);
  use();
  assert.equal(phase(), 'lower');
  play(112);
  assert.deepEqual([phase(), outside], ['lower', 101 + 130 + 1 + 112], 'outside for every frame of the carry');
  play(3);
  assert.deepEqual([phase(), outsideView], ['blast', false]);
});

test('E is a continuous hold. A quick tap, repeated keydown or blur cannot lock it on', () => {
  const { shell, send, tick, phase } = bay();
  send(key(true), key(false));
  assert.equal(tick().interact, false);
  assert.equal(phase(), 'aid');
  send(key(true));
  const first = tick();
  assert.equal(first.acts, undefined);
  assert.equal(first.interact, true);
  send(key(true, true));
  assert.equal(tick().interact, true);
  assert.equal(phase(), 'revive');
  shell.turn(0.04, -0.03);
  assert.ok(tick().look);
  send(key(false), key(true));
  assert.equal(tick().interact, false, 'an up/down pair between ticks breaks progress');
  assert.equal(phase(), 'aid');
  assert.equal(tick().interact, true);
  send({ kind: 'blur' }, key(true, true));
  tick();
  assert.equal(phase(), 'aid');
  send(key(true));
  for (let i = 0; i < 179; i++) tick();
  assert.equal(phase(), 'revive');
  tick();
  assert.equal(phase(), 'loss');
  assert.equal(shell.profile?.rescueDone, true);
  shell.turn(0.03, 0.01);
  assert.ok(tick().look, 'control remains with the player');
});

test('E let go under AltGr or Option still ends the hold, though its keyup names another character', () => {
  const { send, tick, phase } = bay();
  send(key(true));
  assert.equal(tick().interact, true);
  assert.equal(phase(), 'revive');
  send({ kind: 'key', key: '€', code: 'KeyE', down: false, repeat: false });
  assert.equal(tick().interact, false);
  assert.equal(phase(), 'aid');
});

test('a movement key let go under Option or AltGr no longer walks', () => {
  const { send, shell } = bay();
  send({ kind: 'key', key: 'w', code: 'KeyW', down: true, repeat: false });
  send({ kind: 'key', key: 'Alt', code: 'AltLeft', down: true, repeat: false });
  send({ kind: 'key', key: '∑', code: 'KeyW', down: true, repeat: true });
  assert.ok(shell.pressed.has('w'));
  send({ kind: 'key', key: '∑', code: 'KeyW', down: false, repeat: false });
  send({ kind: 'key', key: 'Alt', code: 'AltLeft', down: false, repeat: false });
  assert.deepEqual([...shell.pressed], []);
});

test('A releases on disconnect, pause and lift. Holding the resume button cannot restart the attempt', () => {
  const { shell, tick, phase } = bay();
  tick(pad(true));
  assert.equal(phase(), 'revive');
  tick(pad(false));
  assert.equal(phase(), 'aid');
  tick(pad(true));
  tick(null);
  assert.equal(phase(), 'aid');
  tick(pad(true));
  shell.togglePause();
  tick(pad(true));
  assert.equal(shell.run?.paused, true);
  shell.togglePause();
  tick(pad(true));
  assert.equal(phase(), 'aid');
  assert.ok(!tick(pad(true)).interact);
  tick(pad(false));
  assert.equal(tick(pad(true)).interact, true);
});

test('lifting, cancelling or losing the Use finger ends the hold independently of another finger', () => {
  const { shell, send, tick, phase } = bay();
  const [x, y] = spot(touchButtons().find((button) => button[4] === 'e')!);
  const finger = (kind: 'down' | 'up' | 'cancel' | 'lost', id = 1): InputEvent => ({
    kind: 'pointer',
    phase: kind,
    id,
    type: 'touch',
    button: 0,
    x,
    y,
  });
  send(finger('down'), finger('down', 2));
  assert.equal(tick().interact, true);
  send(finger('up', 2));
  assert.equal(tick().interact, true);
  send(finger('up'));
  tick();
  assert.equal(phase(), 'aid');
  for (const end of ['lost', 'cancel'] as const) {
    send(finger('down'));
    tick();
    assert.equal(phase(), 'revive');
    send(finger(end));
    tick();
    assert.equal(phase(), 'aid');
  }
  shell.wristKey('m');
  assert.ok(shell.wrist.active);
  send(key(true));
  assert.ok(!tick().interact);
});
