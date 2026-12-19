import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Platform } from '../platform/platform.ts';
import type { ScoreCommand } from '../platform/messages.ts';
import type { HomeFrame } from './homeInput.ts';
import type { Shell } from './shell.ts';
import { HomeRoute } from './homeRoute.ts';

const look = { face: 3, skin: 1, hair: 5, color: 4, beard: 0, headset: 2, outfit: 2 };

function fixture(step: 'orbit' | 'meeting') {
  const asked: ScoreCommand[] = [];
  const frames: HomeFrame[] = [];
  let landed = 0;
  let debriefs = 0;
  const platform = {
    view: { width: 960, height: 540, ratio: 1 },
    pad: null,
    menus(message: { kind: string; text?: string }) {
      if (message.kind === 'announce' && message.text?.startsWith('Sol Court.')) landed++;
    },
    sound: {
      score(command: ScoreCommand) {
        asked.push(command);
      },
    },
  } as unknown as Platform;
  const shell = {
    run: { step, profile: { cleared: true } },
    profile: { alias: 'Kestrel', look },
    prefs: { sens: 1, steady: false },
    release() {},
    debrief() {
      debriefs++;
    },
  } as unknown as Shell;
  let ready = () => {};
  const home = new HomeRoute(
    platform,
    () =>
      new Promise((resolve) => {
        ready = () =>
          resolve({
            draw(_target, _ctx, frame) {
              frames.push(frame);
            },
          });
      }),
  );
  home.enter(shell);
  const advance = (dt: number, leave = false, skip = false) =>
    home.step(shell, dt, leave ? [{ kind: 'key', key: 'p', code: 'KeyP', down: true, repeat: false }] : [], skip);
  const draw = () => {
    assert.equal(home.showsHome, true);
    const ctx = { save() {}, restore() {}, clearRect() {} } as unknown as OffscreenCanvasRenderingContext2D;
    home.draw({ width: 960, height: 540 } as GPUTexture, ctx);
    return frames.at(-1)!;
  };
  return {
    home,
    asked,
    advance,
    ready,
    draw,
    landed: () => landed,
    completed: () => debriefs,
    drawn: () => frames.length,
    revisit: () => home.enter(shell),
  };
}
test('a hidden court cannot advance dialogue, departure and disconnect clear each visit once', async () => {
  const { home, asked, advance, ready, draw, drawn, revisit } = fixture('meeting');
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
  advance(0.1, true);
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
  const { home, asked, advance, ready, draw, landed, completed } = fixture('orbit');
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
  advance(0.1, true);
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
    { kind: 'home', action: 'prepare' },
    { kind: 'home', action: 'transmit' },
    { kind: 'home', action: 57 },
    { kind: 'home', action: 'transmit' },
    { kind: 'home', action: 'stop' },
    { kind: 'cue', name: 'arrival' },
  ]);
});
test('Venn hands off once, a skip seeks into the embedded transfer and leaving restores the original debrief', async () => {
  const { home, asked, advance, ready, draw, landed, completed } = fixture('meeting');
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
  assert.equal(draw().departure, 0);
  advance(2);
  assert.equal(completed(), 0);
  advance(2);
  assert.equal(completed(), 1);
  assert.deepEqual(asked, [
    { kind: 'home', action: 'prepare' },
    { kind: 'home', action: 0 },
    { kind: 'home', action: 51 },
    { kind: 'home', action: 'transmit' },
    { kind: 'home', action: 'stop' },
    { kind: 'cue', name: 'aftermath' },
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
