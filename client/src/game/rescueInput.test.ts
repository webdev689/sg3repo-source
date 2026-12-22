import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MISSION_WASM } from '../../../shared/rooms/roomWasmForTests.ts';
import { setFrame, type Frame } from '../mission/scene/frame.ts';
import { edges, REF_SCREEN, screenOf } from '../mission/scene/screen.ts';
import { spot, touchButtons } from '../mission/scene/touch.ts';
import { viewControl } from '../mission/scene/viewControl.ts';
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
      arms() {},
    },
    { ...options, volume: 0.78, sens: 1, saver: false },
    { guns: { Crimson: gun, Jovian: gun, Dorset: gun, Saturnian: gun, Gatling: gun }, options: { outfit: [] } },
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

test('V and D-pad down switch once per press through lift, carry and set-down, never during the blast', () => {
  const { shell, send, tick, walk, phase } = start();
  assert.equal(shell.thirdPerson, false);
  walk(35, 0, 1);
  send(key(true), key(false));
  tick();
  assert.equal(phase(), 'lift');
  send(cameraKey, { ...cameraKey, repeat: true }, { ...cameraKey, down: false });
  assert.equal(shell.thirdPerson, true);
  assert.deepEqual(shell.take(), {});
  walk(130);
  assert.equal(phase(), 'carry');
  assert.equal(tick(downPad(true)).acts, undefined);
  tick(downPad(true));
  assert.equal(shell.thirdPerson, false);
  tick(downPad(false));
  walk(130, -1, -1);
  send(key(true), key(false));
  tick();
  assert.equal(phase(), 'lower');
  tick(downPad(true));
  assert.equal(shell.thirdPerson, true);
  walk(135);
  assert.equal(phase(), 'blast');
  send(cameraKey);
  assert.equal(shell.thirdPerson, true);
});

test('camera switches preserve held sights and input focus stays with the wrist, pause and cutaways', () => {
  const { shell, send } = start();
  const playing = { ...shell.run!, step: 'breach' as const, rescue: null, gun: 'Crimson' as const };
  shell.run = playing;
  const toggle = () => send(cameraKey, { ...cameraKey, down: false });
  send({ ...cameraKey, key: 'k', code: 'KeyK' });
  toggle();
  assert.equal(controls(shell, null).aim, true);
  assert.equal(shell.thirdPerson, true);
  assert.deepEqual(shell.take(), {});
  shell.wristKey('m');
  assert.equal(shell.wrist.active, true);
  toggle();
  controls(shell, downPad(true));
  assert.equal(shell.thirdPerson, true);
  shell.wrist.reset();
  shell.togglePause();
  toggle();
  controls(shell, downPad(false));
  controls(shell, downPad(true));
  assert.equal(shell.thirdPerson, true);
  shell.togglePause();
  controls(shell, downPad(true));
  assert.equal(shell.thirdPerson, true);
  shell.run = { ...playing, step: 'meeting' };
  toggle();
  assert.equal(shell.thirdPerson, true);
  shell.run = { ...playing, step: 'orbit' };
  toggle();
  assert.equal(shell.thirdPerson, false);
});

test('an unlocked camera click never fires and a locked shot never changes the view', () => {
  const { shell, send } = start();
  shell.run = { ...shell.run!, step: 'breach', rescue: null, gun: 'Crimson' };
  setFrame({ run: shell.run, screen: REF_SCREEN, touchMode: false, padMode: false } as unknown as Frame);
  const click = { kind: 'pointer', phase: 'down', id: 1, type: 'mouse', button: 0, x: 727, y: 69 } as const;
  send(click, { ...click, phase: 'up' });
  assert.equal(shell.thirdPerson, true);
  assert.deepEqual(shell.take(), {});
  send({ kind: 'lock', held: true }, click, { ...click, phase: 'up' });
  assert.equal(shell.thirdPerson, true);
  assert.deepEqual(shell.take(), { fire: true });
});

test('the camera tap stays inside the safe area and leaves an independent Use hold intact', () => {
  const { shell, send, tick, phase } = bay();
  const [x, y] = spot(touchButtons().find((button) => button[4] === 'e')!);
  const use = { kind: 'pointer', phase: 'down', id: 1, type: 'touch', button: 0, x, y } as const;
  send(use);
  assert.equal(tick().interact, true);
  for (const size of [
    { width: 1280, height: 720, ratio: 2 },
    { width: 1024, height: 768, ratio: 1 },
    { width: 2532, height: 1170, ratio: 3, safe: [0, 47, 21, 47] as const },
    { width: 3440, height: 1440, ratio: 1 },
  ]) {
    const screen = screenOf(size);
    const edge = edges(screen);
    const labels: string[] = [];
    let centerX = 0,
      centerY = 0;
    const ctx = {
      save() {},
      restore() {},
      strokeRect() {},
      fillRect() {},
      beginPath() {},
      arc() {},
      fill() {},
      translate(x: number, y: number) {
        centerX = x;
        centerY = y;
      },
      fillText(text: string) {
        labels.push(text);
      },
    };
    setFrame({ run: shell.run, screen, touchMode: true, ctx } as unknown as Frame);
    const previous: boolean = shell.thirdPerson;
    viewControl(previous);
    assert.deepEqual(labels, [previous ? '3P' : '1P']);
    assert.ok(centerX + 29 <= 711 + edge.r && centerY - 26 >= 56 + edge.t);
    const tap = {
      ...use,
      id: 2,
      x: (centerX * size.width) / screen.width / size.ratio,
      y: (centerY * size.height) / screen.height / size.ratio,
    };
    hear(shell, [tap, { ...tap, phase: 'up' }], size);
    assert.equal(shell.thirdPerson, !previous);
    assert.equal(shell.touches.size, 1);
    assert.equal(tick().interact, true);
    assert.equal(phase(), 'revive');
  }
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
